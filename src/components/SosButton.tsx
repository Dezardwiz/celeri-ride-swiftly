import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ShieldAlert, Phone, Share2, X, Ambulance, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { playSound, vibrate } from "@/lib/notifications";

interface Props {
  rideId?: string | null;
  role: "passenger" | "driver";
  className?: string;
}

const getPos = () =>
  new Promise<{ lat: number; lng: number } | null>((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    const timer = setTimeout(() => resolve(null), 2500);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        clearTimeout(timer);
        resolve({ lat: p.coords.latitude, lng: p.coords.longitude });
      },
      () => {
        clearTimeout(timer);
        resolve(null);
      },
      { enableHighAccuracy: true, timeout: 2400 }
    );
  });

const SosButton = ({ rideId, role, className = "" }: Props) => {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);

  const trigger = async () => {
    if (sent) return getPos();
    setSending(true);
    playSound("sos");
    vibrate([400, 100, 400, 100, 400]);
    const pos = await getPos();
    if (user) {
      const { error } = await supabase.from("sos_alerts").insert({
        user_id: user.id,
        ride_id: rideId ?? null,
        role,
        lat: pos?.lat ?? null,
        lng: pos?.lng ?? null,
      });
      if (error) {
        console.error("SOS error", error);
        toast.error("Não foi possível avisar a central. Ligue 190 se estiver em perigo.");
        setSending(false);
        return pos;
      }
    }
    setSent(true);
    setSending(false);
    toast.success("Alerta SOS enviado à central CELERI");
    return pos;
  };

  const shareLocation = async () => {
    const pos = await trigger();
    const link = rideId
      ? `${window.location.origin}/share/${rideId}`
      : pos
      ? `https://maps.google.com/?q=${pos.lat},${pos.lng}`
      : "";
    const text = `🚨 Preciso de ajuda! Estou em uma corrida CELERI.${link ? ` Minha localização: ${link}` : ""}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
  };

  const callEmergency = async (num: "190" | "192") => {
    await trigger();
    window.location.href = `tel:${num}`;
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="SOS emergência"
        className={`press flex items-center gap-1.5 rounded-full bg-destructive px-3.5 py-2 font-display text-xs uppercase tracking-wider text-destructive-foreground shadow-lg ${className}`}
      >
        <ShieldAlert size={14} /> SOS
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] flex items-end justify-center bg-background/80 backdrop-blur-sm"
            onClick={() => setOpen(false)}
          >
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 26, stiffness: 320 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md space-y-3 rounded-t-3xl border-t border-destructive/40 bg-card p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl"
            >
              <div className="mx-auto -mt-2 h-1 w-10 rounded-full bg-muted-foreground/30" />
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 font-display text-lg uppercase tracking-wider text-destructive">
                  <ShieldAlert size={20} /> Central de Emergência
                </h3>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Fechar"
                  className="press rounded-full p-1.5 text-muted-foreground hover:bg-surface-hover hover:text-foreground"
                >
                  <X size={18} />
                </button>
              </div>
              <p className="text-sm text-muted-foreground">
                {sent
                  ? "A central CELERI já recebeu seu alerta e sua localização em tempo real."
                  : "Ao escolher qualquer opção abaixo, a central CELERI recebe imediatamente sua localização."}
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => callEmergency("190")}
                  className="press flex items-center justify-center gap-2 rounded-xl bg-destructive py-3.5 font-display text-sm uppercase tracking-wider text-destructive-foreground disabled:opacity-60"
                >
                  <Phone size={16} /> 190 Polícia
                </button>
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => callEmergency("192")}
                  className="press flex items-center justify-center gap-2 rounded-xl border border-destructive/50 bg-destructive/15 py-3.5 font-display text-sm uppercase tracking-wider text-destructive disabled:opacity-60"
                >
                  <Ambulance size={16} /> 192 SAMU
                </button>
              </div>
              <button
                type="button"
                disabled={sending}
                onClick={shareLocation}
                className="press flex w-full items-center justify-center gap-2 rounded-xl border border-border bg-secondary py-3.5 font-display text-sm uppercase tracking-wider text-foreground hover:bg-surface-hover disabled:opacity-60"
              >
                <Share2 size={16} /> Compartilhar no WhatsApp
              </button>
              {!sent && (
                <button
                  type="button"
                  disabled={sending}
                  onClick={trigger}
                  className="press flex w-full items-center justify-center gap-2 rounded-xl border border-destructive/40 py-3 font-display text-xs uppercase tracking-wider text-destructive hover:bg-destructive/10 disabled:opacity-60"
                >
                  {sending ? <Loader2 size={14} className="animate-spin" /> : null}
                  {sending ? "Enviando alerta..." : "Só avisar a central CELERI"}
                </button>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};

export default SosButton;
