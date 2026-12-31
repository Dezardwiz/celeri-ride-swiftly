import { Star, X, DollarSign, CreditCard, QrCode, Wallet } from "lucide-react";
import { motion } from "framer-motion";
import { useState } from "react";
import { playSound } from "@/lib/notifications";
import { useWallet } from "@/hooks/useWallet";
import PixPaymentSheet from "@/components/PixPaymentSheet";

interface RideCompleteProps {
  rideId?: string | null;
  price: number;
  distanceKm: number;
  durationMin: number;
  onSubmit: (payment: "pix" | "card" | "cash" | "wallet", rating: number, comment?: string, tags?: string[]) => void;
  onClose: () => void;
}

const RideComplete = ({ rideId, price, distanceKm, durationMin, onSubmit, onClose }: RideCompleteProps) => {
  const [rating, setRating] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<"pix" | "card" | "cash" | "wallet">("pix");
  const [submitted, setSubmitted] = useState(false);
  const [pixOpen, setPixOpen] = useState(false);
  const [tags, setTags] = useState<string[]>([]);
  const [comment, setComment] = useState("");
  const tagOptions = rating >= 4
    ? ["Pilotagem segura", "Pontual", "Educado", "Capacete limpo", "Rota ótima"]
    : ["Direção arriscada", "Atrasou", "Rota longa", "Sem capacete extra", "Falta de educação"];
  const toggleTag = (t: string) => setTags((p) => (p.includes(t) ? p.filter((x) => x !== t) : [...p, t]));
  const { wallet } = useWallet();

  const balance = wallet?.balance ?? 0;
  const insufficientBalance = paymentMethod === "wallet" && balance < price;

  const payments = [
    { id: "pix" as const, label: "PIX", icon: QrCode },
    { id: "wallet" as const, label: "CARTEIRA", icon: Wallet },
    { id: "card" as const, label: "CARTÃO", icon: CreditCard },
    { id: "cash" as const, label: "DINHEIRO", icon: DollarSign },
  ];

  const finalizeSubmit = () => {
    onSubmit(paymentMethod, rating, comment.trim() || undefined, tags);
    setSubmitted(true);
    playSound("complete");
    setTimeout(onClose, 1500);
  };

  const handleSubmit = () => {
    if (paymentMethod === "pix" && price >= 1) {
      setPixOpen(true);
      return;
    }
    finalizeSubmit();
  };

  const priceStr = `R$ ${price.toFixed(2).replace(".", ",")}`;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-background/80 backdrop-blur-sm"
    >
      <motion.div
        initial={{ y: "100%" }}
        animate={{ y: 0 }}
        exit={{ y: "100%" }}
        transition={{ type: "spring", damping: 25, stiffness: 300 }}
        className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-t-3xl border-t border-primary/20 bg-card p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-5 shadow-2xl"
      >
        {submitted ? (
          <motion.div
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="py-8 text-center space-y-2"
          >
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-primary/20">
              <Star size={24} className="text-primary fill-primary" />
            </div>
            <h3 className="font-display text-lg uppercase tracking-wider text-foreground">Obrigado!</h3>
            <p className="text-sm text-muted-foreground">Corrida finalizada com sucesso</p>
          </motion.div>
        ) : (
          <>
            <div className="mx-auto -mt-2 h-1 w-10 rounded-full bg-muted-foreground/30" />
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg uppercase tracking-wider text-foreground">Corrida Finalizada</h3>
              <button type="button" onClick={onClose} aria-label="Fechar" className="press rounded-full p-1.5 text-muted-foreground hover:bg-surface-hover hover:text-foreground">
                <X size={18} />
              </button>
            </div>

            <div className="rounded-2xl border border-border/60 bg-input p-4 space-y-2">
              <div className="flex justify-between">
                <span className="text-sm text-muted-foreground">Distância</span>
                <span className="text-sm text-foreground">{distanceKm.toFixed(1).replace(".", ",")} km</span>
              </div>
              <div className="flex justify-between">
                <span className="text-sm text-muted-foreground">Duração</span>
                <span className="text-sm text-foreground">{durationMin} min</span>
              </div>
              <div className="flex justify-between border-t border-border pt-2">
                <span className="text-sm font-medium text-foreground">Total</span>
                <span className="font-display text-xl tracking-tight text-primary">{priceStr}</span>
              </div>
            </div>

            <div className="space-y-2">
              <span className="font-display text-xs uppercase tracking-wider text-muted-foreground">Pagamento</span>
              <div className="flex gap-2">
                {payments.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPaymentMethod(p.id)}
                    className={`press flex flex-1 flex-col items-center gap-1 rounded-xl border py-3 transition-colors ${
                      paymentMethod === p.id
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border text-muted-foreground hover:bg-surface-hover hover:text-foreground"
                    }`}
                  >
                    <p.icon size={16} />
                    <span className="font-display text-[10px] tracking-wider">{p.label}</span>
                  </button>
                ))}
              </div>

              {/* Wallet balance indicator */}
              {paymentMethod === "wallet" && (
                <div className={`flex items-center justify-between rounded-xl px-3 py-2 text-xs ${
                  insufficientBalance ? "bg-destructive/10 text-destructive" : "bg-primary/10 text-primary"
                }`}>
                  <span className="flex items-center gap-1">
                    <Wallet size={12} />
                    Saldo: R$ {balance.toFixed(2).replace(".", ",")}
                  </span>
                  {insufficientBalance && (
                    <span className="font-medium">Saldo insuficiente</span>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <span className="font-display text-xs uppercase tracking-wider text-muted-foreground">Avalie o mototaxista</span>
              <div className="flex justify-center gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    aria-label={`Avaliar com ${star} ${star === 1 ? "estrela" : "estrelas"}`}
                    onClick={() => setRating(star)}
                    className="press p-1"
                  >
                    <Star
                      size={28}
                      className={`transition-colors ${star <= rating ? "text-warning fill-warning" : "text-muted-foreground"}`}
                    />
                  </button>
                ))}
              </div>
              {rating > 0 && (
                <div className="space-y-2 pt-1">
                  <div className="flex flex-wrap justify-center gap-2">
                    {tagOptions.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => toggleTag(t)}
                        className={`press rounded-full border px-3 py-1 text-xs transition-colors ${tags.includes(t) ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:text-foreground"}`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                  <textarea
                    value={comment}
                    onChange={(e) => setComment(e.target.value.slice(0, 300))}
                    placeholder="Comentário (opcional)"
                    rows={2}
                    className="w-full resize-none rounded-xl border border-border bg-input px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground"
                  />
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleSubmit}
              disabled={rating === 0 || insufficientBalance}
              className="press w-full rounded-xl bg-primary py-3.5 font-display text-sm font-bold uppercase tracking-wider text-primary-foreground transition-all hover:bg-primary/90 disabled:opacity-40"
            >
              {rating === 0
                ? "Selecione uma avaliação"
                : insufficientBalance
                ? "Saldo insuficiente na carteira"
                : paymentMethod === "pix"
                ? `Gerar PIX · ${priceStr}`
                : "Confirmar Pagamento"}
            </button>
          </>
        )}
      </motion.div>

      <PixPaymentSheet
        open={pixOpen}
        amount={price}
        purpose="ride_payment"
        rideId={rideId}
        onClose={() => setPixOpen(false)}
        onPaid={() => {
          setPixOpen(false);
          finalizeSubmit();
        }}
      />
    </motion.div>
  );
};

export default RideComplete;
