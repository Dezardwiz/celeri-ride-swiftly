-- ============================================================================
-- SECURITY, RLS & OPERATIONAL HARDENING MIGRATION
-- ============================================================================

-- 1. Save phone metadata automatically on user creation
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (user_id, full_name, phone)
  VALUES (
    NEW.id,
    NEW.raw_user_meta_data ->> 'full_name',
    NULLIF(TRIM(COALESCE(NEW.raw_user_meta_data ->> 'phone', '')), '')
  )
  ON CONFLICT (user_id) DO UPDATE
    SET full_name = COALESCE(EXCLUDED.full_name, public.profiles.full_name),
        phone = COALESCE(EXCLUDED.phone, public.profiles.phone);
  RETURN NEW;
END;
$$;

-- 2. Lock down assign_driver_role against privilege escalation
CREATE OR REPLACE FUNCTION public.assign_driver_role(_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  IF auth.uid() <> _user_id AND NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Unauthorized role assignment';
  END IF;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (_user_id, 'driver')
  ON CONFLICT (user_id, role) DO NOTHING;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.assign_driver_role(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.assign_driver_role(uuid) TO authenticated;

-- 3. Prevent drivers from self-approving or forging ratings/stats
CREATE OR REPLACE FUNCTION public.protect_driver_privileged_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  -- Allow service_role / postgres /SECURITY DEFINER triggers (where auth.uid() is null or admin)
  IF auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(), 'admin') THEN
    IF NEW.is_approved IS DISTINCT FROM OLD.is_approved THEN
      RAISE EXCEPTION 'Only administrators can change approval status';
    END IF;
    IF NEW.onboarding_status = 'approved' AND OLD.onboarding_status IS DISTINCT FROM 'approved' THEN
      RAISE EXCEPTION 'Only administrators can approve onboarding';
    END IF;
    IF NEW.rating_avg IS DISTINCT FROM OLD.rating_avg
       OR NEW.total_rides IS DISTINCT FROM OLD.total_rides THEN
      RAISE EXCEPTION 'Cannot directly modify driver statistics';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_driver_privileged_fields ON public.drivers;
CREATE TRIGGER trg_protect_driver_privileged_fields
  BEFORE UPDATE ON public.drivers
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_driver_privileged_fields();

-- Also guard INSERT on drivers so a user cannot insert is_approved = true
DROP POLICY IF EXISTS "Users can register as driver" ON public.drivers;
CREATE POLICY "Users can register as driver"
  ON public.drivers
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND is_approved = false
    AND onboarding_status IN ('pending_documents', 'in_review')
  );

-- 4. Prevent drivers from self-approving their own uploaded documents
CREATE OR REPLACE FUNCTION public.protect_driver_document_review()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(), 'admin') THEN
    IF TG_OP = 'INSERT' AND NEW.status <> 'pending' THEN
      NEW.status := 'pending';
      NEW.reviewed_at := NULL;
      NEW.reviewed_by := NULL;
    ELSIF TG_OP = 'UPDATE' THEN
      -- Drivers re-uploading a document must always reset it to pending
      NEW.status := 'pending';
      NEW.reviewed_at := NULL;
      NEW.reviewed_by := NULL;
      NEW.rejection_reason := NULL;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_driver_document_review ON public.driver_documents;
CREATE TRIGGER trg_protect_driver_document_review
  BEFORE INSERT OR UPDATE ON public.driver_documents
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_driver_document_review();

-- 5. Allow active ride counterparties to read each other's basic profile (name, phone, avatar)
DROP POLICY IF EXISTS "Ride counterparties can view each other profile" ON public.profiles;
CREATE POLICY "Ride counterparties can view each other profile"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (
    -- Passenger viewing their assigned driver's profile
    EXISTS (
      SELECT 1
      FROM public.rides r
      JOIN public.drivers d ON d.id = r.driver_id
      WHERE r.passenger_id = auth.uid()
        AND d.user_id = profiles.user_id
        AND r.status IN ('ACCEPTED', 'ARRIVING', 'ARRIVED', 'IN_PROGRESS', 'COMPLETED')
    )
    OR
    -- Driver viewing their assigned/offered passenger's profile
    EXISTS (
      SELECT 1
      FROM public.rides r
      JOIN public.drivers d ON (d.id = r.driver_id OR d.id = r.matching_driver_id)
      WHERE d.user_id = auth.uid()
        AND r.passenger_id = profiles.user_id
        AND r.status IN ('REQUESTED', 'ACCEPTED', 'ARRIVING', 'ARRIVED', 'IN_PROGRESS', 'COMPLETED')
    )
  );

-- Allow drivers to view rides assigned or offered to them (not just REQUESTED rides)
DROP POLICY IF EXISTS "Drivers can view assigned or offered rides" ON public.rides;
CREATE POLICY "Drivers can view assigned or offered rides"
  ON public.rides
  FOR SELECT
  TO authenticated
  USING (
    driver_id IN (SELECT id FROM public.drivers WHERE user_id = auth.uid())
    OR matching_driver_id IN (SELECT id FROM public.drivers WHERE user_id = auth.uid())
  );

-- Restrict driver UPDATE on rides strictly to rides assigned to them
DROP POLICY IF EXISTS "Drivers can update rides" ON public.rides;
CREATE POLICY "Drivers can update rides"
  ON public.rides
  FOR UPDATE
  TO authenticated
  USING (
    public.has_role(auth.uid(), 'driver')
    AND driver_id IN (SELECT id FROM public.drivers WHERE user_id = auth.uid())
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'driver')
    AND driver_id IN (SELECT id FROM public.drivers WHERE user_id = auth.uid())
  );

-- Allow passengers to update their own active ride (for cancel/complete transition)
DROP POLICY IF EXISTS "Passengers can update own rides" ON public.rides;
CREATE POLICY "Passengers can update own rides"
  ON public.rides
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = passenger_id)
  WITH CHECK (auth.uid() = passenger_id);

-- 6. Harden wallet transactions & idempotent ride payment processing
DROP POLICY IF EXISTS "Users can insert own transactions" ON public.wallet_transactions;

CREATE OR REPLACE FUNCTION public.process_ride_payment(
  _ride_id uuid,
  _passenger_id uuid,
  _driver_id uuid,
  _amount numeric
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _caller uuid := auth.uid();
  _ride public.rides;
  _passenger_wallet_id uuid;
  _driver_wallet_id uuid;
  _driver_user_id uuid;
  _commission_pct numeric;
  _commission_amt numeric;
  _driver_amt numeric;
  _passenger_balance numeric;
BEGIN
  IF _caller IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  IF _amount IS NULL OR _amount <= 0 THEN
    RAISE EXCEPTION 'Invalid payment amount';
  END IF;

  SELECT * INTO _ride FROM public.rides WHERE id = _ride_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ride not found';
  END IF;

  SELECT user_id INTO _driver_user_id FROM public.drivers WHERE id = _driver_id;
  IF _driver_user_id IS NULL THEN
    RAISE EXCEPTION 'Driver not found';
  END IF;

  -- Verify caller is participant or admin, and IDs match the ride record
  IF _ride.passenger_id <> _passenger_id OR _ride.driver_id IS DISTINCT FROM _driver_id THEN
    RAISE EXCEPTION 'Ride participant mismatch';
  END IF;
  IF _caller <> _ride.passenger_id AND _caller <> _driver_user_id AND NOT public.has_role(_caller, 'admin') THEN
    RAISE EXCEPTION 'Unauthorized payment caller';
  END IF;

  -- Idempotency check: never double-process a ride payout
  IF EXISTS (SELECT 1 FROM public.driver_payouts WHERE ride_id = _ride_id) THEN
    RETURN true;
  END IF;

  SELECT id, balance INTO _passenger_wallet_id, _passenger_balance
  FROM public.wallets WHERE user_id = _passenger_id FOR UPDATE;

  IF _passenger_wallet_id IS NULL THEN
    INSERT INTO public.wallets (user_id, balance) VALUES (_passenger_id, 0)
    RETURNING id, balance INTO _passenger_wallet_id, _passenger_balance;
  END IF;

  SELECT id INTO _driver_wallet_id FROM public.wallets WHERE user_id = _driver_user_id FOR UPDATE;
  IF _driver_wallet_id IS NULL THEN
    INSERT INTO public.wallets (user_id, balance) VALUES (_driver_user_id, 0)
    RETURNING id INTO _driver_wallet_id;
  END IF;

  SELECT percentage INTO _commission_pct
  FROM public.commission_settings WHERE is_active = true LIMIT 1;
  IF _commission_pct IS NULL THEN
    _commission_pct := 15;
  END IF;

  _commission_amt := ROUND(_amount * _commission_pct / 100, 2);
  _driver_amt := _amount - _commission_amt;

  -- Only debit passenger wallet if they actually have sufficient wallet balance
  IF _passenger_balance >= _amount THEN
    UPDATE public.wallets SET balance = balance - _amount WHERE id = _passenger_wallet_id;

    INSERT INTO public.wallet_transactions (wallet_id, amount, type, description, reference_id)
    VALUES (_passenger_wallet_id, -_amount, 'debit', 'Pagamento de corrida', _ride_id);

    UPDATE public.wallets SET balance = balance + _driver_amt WHERE id = _driver_wallet_id;

    INSERT INTO public.wallet_transactions (wallet_id, amount, type, description, reference_id)
    VALUES (_driver_wallet_id, _driver_amt, 'credit', 'Recebimento de corrida (líquido)', _ride_id);
  END IF;

  INSERT INTO public.driver_payouts (driver_id, gross_amount, commission_amount, amount, status, ride_id)
  VALUES (_driver_id, _amount, _commission_amt, _driver_amt, 'pending', _ride_id);

  RETURN true;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.process_ride_payment(uuid, uuid, uuid, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.process_ride_payment(uuid, uuid, uuid, numeric) TO authenticated;

-- 7. Harden redeem_coupon so discount is validated server-side and tied to ride owner
CREATE OR REPLACE FUNCTION public.redeem_coupon(_code text, _ride_id uuid, _discount numeric)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  c public.coupons;
  r public.rides;
  caller uuid := auth.uid();
  v_check jsonb;
  v_valid_discount numeric(10,2);
BEGIN
  IF caller IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_authenticated');
  END IF;

  SELECT * INTO r FROM public.rides WHERE id = _ride_id FOR UPDATE;
  IF NOT FOUND OR r.passenger_id <> caller THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'unauthorized_ride');
  END IF;

  SELECT * INTO c FROM public.coupons WHERE upper(code) = upper(_code) AND is_active = true FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid');
  END IF;

  v_check := public.validate_coupon(_code, COALESCE(r.estimated_price, 0) + COALESCE(_discount, 0));
  IF COALESCE((v_check ->> 'ok')::boolean, false) IS NOT TRUE THEN
    RETURN v_check;
  END IF;

  v_valid_discount := COALESCE((v_check ->> 'discount')::numeric, 0);

  INSERT INTO public.coupon_redemptions (coupon_id, user_id, ride_id, discount_applied)
    VALUES (c.id, caller, _ride_id, v_valid_discount)
    ON CONFLICT (coupon_id, user_id) DO NOTHING;

  IF FOUND THEN
    UPDATE public.coupons SET usage_count = usage_count + 1 WHERE id = c.id;
    UPDATE public.rides SET coupon_code = c.code, discount_amount = v_valid_discount WHERE id = _ride_id;
  END IF;

  RETURN jsonb_build_object('ok', true, 'discount', v_valid_discount);
END;
$$;

-- 8. Ensure sos_alerts table, RLS policies, indexes, and Realtime publication exist
CREATE TABLE IF NOT EXISTS public.sos_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  ride_id uuid REFERENCES public.rides(id) ON DELETE SET NULL,
  role text NOT NULL DEFAULT 'passenger' CHECK (role IN ('passenger', 'driver')),
  lat numeric(10,7),
  lng numeric(10,7),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sos_alerts_status_created ON public.sos_alerts(status, created_at DESC);

ALTER TABLE public.sos_alerts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users create own SOS alerts" ON public.sos_alerts;
CREATE POLICY "Users create own SOS alerts"
  ON public.sos_alerts
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users view own SOS alerts" ON public.sos_alerts;
CREATE POLICY "Users view own SOS alerts"
  ON public.sos_alerts
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Admins manage all SOS alerts" ON public.sos_alerts;
CREATE POLICY "Admins manage all SOS alerts"
  ON public.sos_alerts
  FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

GRANT SELECT, INSERT ON public.sos_alerts TO authenticated;
GRANT UPDATE ON public.sos_alerts TO authenticated;
GRANT ALL ON public.sos_alerts TO service_role;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.sos_alerts;
EXCEPTION WHEN duplicate_object THEN
  NULL;
END $$;
