-- ============================================================================
-- PIX CHARGES TABLE, REALTIME & IDEMPOTENT CONFIRMATION RPC
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.pix_charges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  ride_id uuid REFERENCES public.rides(id) ON DELETE SET NULL,
  purpose text NOT NULL CHECK (purpose IN ('wallet_topup', 'ride_payment')),
  amount numeric(10,2) NOT NULL CHECK (amount > 0),
  provider text NOT NULL DEFAULT 'mercadopago',
  provider_payment_id text UNIQUE,
  qr_code text,
  qr_code_base64 text,
  ticket_url text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'expired', 'canceled')),
  expires_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pix_charges_user_created ON public.pix_charges(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pix_charges_provider_id ON public.pix_charges(provider_payment_id);

ALTER TABLE public.pix_charges ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users view own pix charges" ON public.pix_charges;
CREATE POLICY "Users view own pix charges"
  ON public.pix_charges
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Admins view all pix charges" ON public.pix_charges;
CREATE POLICY "Admins view all pix charges"
  ON public.pix_charges
  FOR SELECT
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

GRANT SELECT ON public.pix_charges TO authenticated;
GRANT ALL ON public.pix_charges TO service_role;

DROP TRIGGER IF EXISTS trg_pix_charges_updated ON public.pix_charges;
CREATE TRIGGER trg_pix_charges_updated
  BEFORE UPDATE ON public.pix_charges
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.pix_charges;
EXCEPTION WHEN duplicate_object THEN
  NULL;
END $$;

-- Idempotent server-side confirmation called by pix-webhook (service_role)
CREATE OR REPLACE FUNCTION public.confirm_pix_charge(_provider_payment_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_charge public.pix_charges;
  v_wallet_id uuid;
  v_ride public.rides;
  v_driver_user_id uuid;
  v_driver_wallet_id uuid;
  v_commission_pct numeric;
  v_commission_amt numeric;
  v_driver_amt numeric;
BEGIN
  SELECT * INTO v_charge
  FROM public.pix_charges
  WHERE provider_payment_id = _provider_payment_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'charge_not_found');
  END IF;

  -- Idempotency: already confirmed
  IF v_charge.status = 'paid' THEN
    RETURN jsonb_build_object('ok', true, 'already_paid', true, 'charge_id', v_charge.id);
  END IF;

  UPDATE public.pix_charges
    SET status = 'paid', paid_at = now()
    WHERE id = v_charge.id;

  IF v_charge.purpose = 'wallet_topup' THEN
    SELECT id INTO v_wallet_id FROM public.wallets WHERE user_id = v_charge.user_id FOR UPDATE;
    IF v_wallet_id IS NULL THEN
      INSERT INTO public.wallets (user_id, balance) VALUES (v_charge.user_id, 0)
      RETURNING id INTO v_wallet_id;
    END IF;

    UPDATE public.wallets SET balance = balance + v_charge.amount WHERE id = v_wallet_id;
    INSERT INTO public.wallet_transactions (wallet_id, amount, type, description, reference_id)
    VALUES (
      v_wallet_id,
      v_charge.amount,
      'credit',
      'Recarga via PIX',
      v_charge.id
    );
  ELSIF v_charge.purpose = 'ride_payment' AND v_charge.ride_id IS NOT NULL THEN
    SELECT * INTO v_ride FROM public.rides WHERE id = v_charge.ride_id FOR UPDATE;
    IF FOUND THEN
      INSERT INTO public.payments (ride_id, user_id, amount, method, status)
      VALUES (v_ride.id, v_charge.user_id, v_charge.amount, 'pix', 'completed');

      IF v_ride.driver_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM public.driver_payouts WHERE ride_id = v_ride.id
      ) THEN
        SELECT user_id INTO v_driver_user_id FROM public.drivers WHERE id = v_ride.driver_id;
        SELECT percentage INTO v_commission_pct FROM public.commission_settings WHERE is_active = true LIMIT 1;
        IF v_commission_pct IS NULL THEN v_commission_pct := 15; END IF;

        v_commission_amt := ROUND(v_charge.amount * v_commission_pct / 100, 2);
        v_driver_amt := v_charge.amount - v_commission_amt;

        IF v_driver_user_id IS NOT NULL THEN
          SELECT id INTO v_driver_wallet_id FROM public.wallets WHERE user_id = v_driver_user_id FOR UPDATE;
          IF v_driver_wallet_id IS NULL THEN
            INSERT INTO public.wallets (user_id, balance) VALUES (v_driver_user_id, 0)
            RETURNING id INTO v_driver_wallet_id;
          END IF;

          UPDATE public.wallets SET balance = balance + v_driver_amt WHERE id = v_driver_wallet_id;
          INSERT INTO public.wallet_transactions (wallet_id, amount, type, description, reference_id)
          VALUES (v_driver_wallet_id, v_driver_amt, 'credit', 'Recebimento de corrida PIX (líquido)', v_ride.id);
        END IF;

        INSERT INTO public.driver_payouts (driver_id, gross_amount, commission_amount, amount, status, ride_id)
        VALUES (v_ride.driver_id, v_charge.amount, v_commission_amt, v_driver_amt, 'pending', v_ride.id);
      END IF;
    END IF;
  END IF;

  RETURN jsonb_build_object('ok', true, 'charge_id', v_charge.id);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.confirm_pix_charge(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_pix_charge(text) TO service_role;
