import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Copy, Loader2, QrCode, X, Clock, AlertCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { playSound } from "@/lib/notifications";

interface PixCharge {
  id: string;
  amount: number;
  qr_code: string | null;
  qr_code_base64: string | null;
  ticket_url: string | null;
  expires_at: string | null;
  status: "pending" | "paid" | "expired" | "canceled";
}

interface PixPaymentSheetProps {
  open: boolean;
  amount: number;
  purpose: "wallet_topup" | "ride_payment";
  rideId?: string | null;
  onClose: () => void;
  onPaid: () => void;
}

const PixPaymentSheet = ({ open, amount, purpose, rideId, onClose, onPaid }: PixPaymentSheetProps) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [charge, setCharge] = useState<PixCharge | null>(null);
  const [copied, setCopied] = useState(false);
  const [paid, setPaid] = useState(false);
  const [remainingSec, setRemainingSec] = useState(900);

  useEffect(() => {
    if (!open || amount <= 0) {
      setCharge(null);
      setError(null);
      setPaid(false);
      return;
    }

    let cancelled = false;
    const createCharge = async () => {
      setLoading(true);
      setError(null);
      setPaid(false);
      const { data, error: fnErr } = await supabase.functions.invoke("create-pix-charge", {
        body: { amount, purpose, ride_id: rideId ?? null },
      });

      if (cancelled) return;
      setLoading(false);

      if (fnErr || !data?.charge) {
        const msg = data?.error ?? fnErr?.message ?? "Não foi possível gerar o QR Code PIX.";
        setError(msg);
        return;
      }

      setCharge(data.charge as PixCharge);
    };

    createCharge();
    return () => {
      cancelled = true;
    };
  }, [open, amount, purpose, rideId]);

  // Realtime listener for automatic PIX confirmation
  useEffect(() => {
    if (!charge?.id || paid) return;

    const channel = supabase
      .channel(`pix-charge-${charge.id}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "pix_charges", filter: `id=eq.${charge.id}` },
        (payload) => {
          const next = payload.new as PixCharge;
          if (next.status === "paid") {
            setPaid(true);
            playSound("complete");
            toast.success("Pagamento PIX confirmado!");
            setTimeout(() => {
              onPaid();
            }, 1300);
          } else if (next.status === "canceled" || next.status === "expired") {
            setError("Cobrança PIX expirada ou cancelada.");
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [charge?.id, paid, onPaid]);

  // Countdown timer
  useEffect(() => {
    if (!charge?.expires_at || paid) return;
    const exp = new Date(charge.expires_at).getTime();
    const tick = () => {
      setRemainingSec(Math.max(0, Math.floor((exp - Date.now()) / 1000)));
    };
    tick();
    const i = setInterval(tick, 1000);
    return () => clearInterval(i);
  }, [charge?.expires_at, paid]);

  const handleCopy = async () => {
    if (!charge?.qr_code) return;
    try {
      await navigator.clipboard.writeText(charge.qr_code);
      setCopied(true);
      toast.success("Código PIX copiado!");
      setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.error("Não foi possível copiar automaticamente");
    }
  };

  const mins = Math.floor(remainingSec / 60);
  const secs = remainingSec % 60;
  const priceStr = `R$ ${amount.toFixed(2).replace(".", ",")}`;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[70] flex items-end justify-center bg-background/85 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", damping: 26, stiffness: 320 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-t-3xl border-t border-primary/25 bg-card p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-5 shadow-2xl"
          >
            <div className="mx-auto -mt-2 h-1 w-10 rounded-full bg-muted-foreground/30" />

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <QrCode className="h-5 w-5 text-primary" />
                <h3 className="font-display text-lg font-bold uppercase tracking-wider text-foreground">
                  Pagamento PIX
                </h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar"
                className="press rounded-full p-1.5 text-muted-foreground hover:bg-surface-hover hover:text-foreground"
              >
                <X size={18} />
              </button>
            </div>

            {paid ? (
              <motion.div
                initial={{ scale: 0.85, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="py-8 text-center space-y-3"
              >
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-success/20 text-success">
                  <Check size={32} />
                </div>
                <h4 className="font-display text-xl font-bold uppercase tracking-wider text-foreground">
                  PIX Confirmado!
                </h4>
                <p className="text-sm text-muted-foreground">
                  Valor de <strong className="text-foreground">{priceStr}</strong> aprovado com sucesso.
                </p>
              </motion.div>
            ) : loading ? (
              <div className="flex flex-col items-center justify-center py-12 space-y-3">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
                <p className="text-sm text-muted-foreground">Gerando QR Code PIX...</p>
              </div>
            ) : error ? (
              <div className="space-y-4 py-4">
                <div className="flex items-start gap-3 rounded-2xl border border-destructive/40 bg-destructive/10 p-4">
                  <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
                  <div className="space-y-1">
                    <p className="text-sm font-medium text-foreground">Não foi possível gerar o PIX</p>
                    <p className="text-xs text-muted-foreground">{error}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="press w-full rounded-xl border border-border py-3 font-display text-sm uppercase tracking-wider text-foreground hover:bg-surface-hover"
                >
                  Fechar
                </button>
              </div>
            ) : charge ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between rounded-2xl border border-border bg-input px-4 py-3">
                  <span className="text-xs uppercase tracking-wider text-muted-foreground">Valor a pagar</span>
                  <span className="font-display text-xl font-bold text-primary">{priceStr}</span>
                </div>

                {charge.qr_code_base64 && (
                  <div className="flex justify-center">
                    <div className="rounded-2xl bg-white p-3 shadow-lg">
                      <img
                        src={`data:image/png;base64,${charge.qr_code_base64}`}
                        alt="QR Code PIX"
                        className="h-48 w-48 object-contain"
                      />
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
                  <Clock size={13} className="text-primary" />
                  <span>
                    Expira em{" "}
                    <strong className="text-foreground">
                      {mins}:{String(secs).padStart(2, "0")}
                    </strong>{" "}
                    · Aguardando confirmação automática...
                  </span>
                </div>

                {charge.qr_code && (
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="press flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-3.5 font-display text-sm font-bold uppercase tracking-wider text-primary-foreground transition-all hover:bg-primary/90"
                  >
                    {copied ? <Check size={16} /> : <Copy size={16} />}
                    {copied ? "Código PIX Copiado!" : "Copiar PIX (Copia e Cola)"}
                  </button>
                )}

                <p className="text-center text-[11px] text-muted-foreground">
                  Abra o app do seu banco, escolha <strong>PIX Copia e Cola</strong> e cole o código. A confirmação é instantânea.
                </p>
              </div>
            ) : null}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default PixPaymentSheet;
