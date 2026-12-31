import { motion, AnimatePresence } from "framer-motion";
import { useEffect, useState } from "react";
import { ShieldCheck, X, RotateCcw, AlertCircle, Clock } from "lucide-react";

interface SearchingDriverProps {
  onCancel?: () => void;
  onRetry?: () => Promise<void> | void;
  onTimeoutCancel?: () => Promise<void> | void;
  availableDrivers?: number;
  availabilityLoaded?: boolean;
  createdAt?: string | null;
  timeoutSec?: number;
}

const TIPS = [
  "Todos os condutores têm CNH e documentos verificados.",
  "Confira a placa da moto antes de embarcar.",
  "Use sempre o capacete oferecido pelo mototaxista.",
  "Compartilhe sua viagem com alguém de confiança.",
];

const STEPS = [
  "Localizando mototaxistas próximos...",
  "Enviando seu pedido para os mais próximos...",
  "Aguardando confirmação do mototaxista...",
];

const DEFAULT_TIMEOUT_SEC = 90;

const SearchingDriver = ({
  onCancel,
  onRetry,
  onTimeoutCancel,
  availableDrivers = 0,
  availabilityLoaded = false,
  createdAt,
  timeoutSec = DEFAULT_TIMEOUT_SEC,
}: SearchingDriverProps) => {
  const [tip, setTip] = useState(0);
  const [step, setStep] = useState(0);
  const [cycleStart, setCycleStart] = useState<number>(() => {
    if (createdAt) {
      const parsed = new Date(createdAt).getTime();
      if (!Number.isNaN(parsed) && Date.now() - parsed < timeoutSec * 1000) {
        return parsed;
      }
    }
    return Date.now();
  });
  const [elapsedSec, setElapsedSec] = useState(0);
  const [retrying, setRetrying] = useState(false);

  const timedOut = elapsedSec >= timeoutSec;
  const remainingSec = Math.max(0, timeoutSec - elapsedSec);
  const mins = Math.floor(remainingSec / 60);
  const secs = remainingSec % 60;
  const timerLabel = `${mins}:${String(secs).padStart(2, "0")}`;

  useEffect(() => {
    const tick = () => {
      setElapsedSec(Math.floor((Date.now() - cycleStart) / 1000));
    };
    tick();
    const timer = setInterval(tick, 1000);
    const tipTimer = setInterval(() => setTip((i) => (i + 1) % TIPS.length), 3800);
    const stepTimer = setInterval(() => setStep((i) => Math.min(i + 1, STEPS.length - 1)), 4000);
    return () => {
      clearInterval(timer);
      clearInterval(tipTimer);
      clearInterval(stepTimer);
    };
  }, [cycleStart]);

  const handleRetry = async () => {
    setRetrying(true);
    try {
      await onRetry?.();
      setCycleStart(Date.now());
      setElapsedSec(0);
      setStep(0);
    } finally {
      setRetrying(false);
    }
  };

  return (
    <>
      {/* Radar over the map */}
      {!timedOut && (
        <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center pb-40">
          {[0, 1, 2].map((i) => (
            <motion.span
              key={i}
              className="absolute h-24 w-24 rounded-full border-2 border-primary bg-primary/10"
              initial={{ scale: 0.3, opacity: 0.8 }}
              animate={{ scale: 3.5, opacity: 0 }}
              transition={{ duration: 2.4, repeat: Infinity, delay: i * 0.8, ease: "easeOut" }}
            />
          ))}
          <span className="relative h-5 w-5 rounded-full border-4 border-background bg-primary shadow-lg" />
        </div>
      )}

      <motion.div
        initial={{ y: 100, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 100, opacity: 0 }}
        className="absolute bottom-4 left-0 right-0 z-40 px-4 pb-safe"
      >
        <div className="sheet-premium p-5 space-y-4">
          {timedOut ? (
            <>
              <div className="flex items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-warning/40 bg-warning/15 text-warning">
                  <AlertCircle size={22} />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="font-display text-lg font-bold uppercase tracking-wider text-foreground">
                    Nenhum mototaxista aceitou ainda
                  </h3>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {availabilityLoaded && availableDrivers === 0
                      ? "Não há mototaxistas online perto de você neste momento. Você pode tentar chamar novamente ou cancelar sem nenhuma taxa."
                      : "Os mototaxistas próximos estão ocupados no momento. Deseja buscar novamente ou cancelar sem taxa?"}
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={retrying}
                  onClick={handleRetry}
                  className="press flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-3.5 font-display text-sm font-bold uppercase tracking-wider text-primary-foreground transition-all hover:bg-primary/90 disabled:opacity-50"
                >
                  <RotateCcw size={15} className={retrying ? "animate-spin" : ""} />
                  {retrying ? "Buscando novamente..." : "Tentar Novamente"}
                </button>
                <button
                  type="button"
                  onClick={() => (onTimeoutCancel ? onTimeoutCancel() : onCancel?.())}
                  className="press flex w-full items-center justify-center gap-2 rounded-xl border border-border py-3 font-display text-xs uppercase tracking-wider text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground"
                >
                  <X size={14} /> Cancelar sem taxa
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <h3 className="font-display text-lg font-bold uppercase tracking-wider text-foreground">
                    Procurando mototaxista
                  </h3>
                  <AnimatePresence mode="wait">
                    <motion.p
                      key={step}
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      className="mt-1 text-sm text-muted-foreground"
                    >
                      {STEPS[step]}
                    </motion.p>
                  </AnimatePresence>
                </div>
                <span className="flex shrink-0 items-center gap-1 rounded-full border border-border bg-secondary px-2.5 py-1 font-display text-xs text-muted-foreground">
                  <Clock size={12} className="text-primary" />
                  {timerLabel}
                </span>
              </div>

              {availabilityLoaded && (
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      availableDrivers > 0 ? "animate-pulse bg-success" : "bg-warning"
                    }`}
                  />
                  <span>
                    {availableDrivers > 0
                      ? `${availableDrivers} ${availableDrivers === 1 ? "mototaxista online" : "mototaxistas online"} na região`
                      : "Aguardando mototaxistas ficarem online na região"}
                  </span>
                </div>
              )}

              <div className="h-1 w-full overflow-hidden rounded-full bg-input">
                <motion.div
                  className="h-full w-1/3 rounded-full bg-primary"
                  animate={{ x: ["-100%", "300%"] }}
                  transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }}
                />
              </div>

              <div className="flex items-start gap-2 rounded-xl bg-primary/10 p-3">
                <ShieldCheck size={16} className="mt-0.5 flex-shrink-0 text-primary" />
                <AnimatePresence mode="wait">
                  <motion.p
                    key={tip}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="text-xs text-foreground"
                  >
                    {TIPS[tip]}
                  </motion.p>
                </AnimatePresence>
              </div>

              {onCancel && (
                <button
                  type="button"
                  onClick={onCancel}
                  className="press flex w-full items-center justify-center gap-2 rounded-xl border border-border py-3 font-display text-sm uppercase tracking-wider text-muted-foreground transition-colors hover:bg-surface-hover"
                >
                  <X size={14} /> Cancelar busca
                </button>
              )}
            </>
          )}
        </div>
      </motion.div>
    </>
  );
};

export default SearchingDriver;
