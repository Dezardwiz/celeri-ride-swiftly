import { motion, AnimatePresence } from "framer-motion";
import appIcon from "/app-icon.png";

interface SplashScreenProps {
  visible: boolean;
}

const SplashScreen = ({ visible }: SplashScreenProps) => (
  <AnimatePresence>
    {visible && (
      <motion.div
        key="splash"
        initial={{ opacity: 1 }}
        exit={{ opacity: 0, scale: 1.04 }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        className="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-background bg-gradient-glow"
      >
        <motion.img
          src={appIcon}
          alt="Celeri"
          initial={{ scale: 0.88, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1], delay: 0.1 }}
          className="h-24 w-24 rounded-3xl shadow-glow ring-1 ring-primary/30"
        />
        <motion.h1
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.25 }}
          className="mt-5 font-display text-4xl font-bold uppercase tracking-[0.28em] text-foreground"
        >
          CELERI
        </motion.h1>
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 0.8 }}
          transition={{ duration: 0.4, delay: 0.4 }}
          className="mt-1.5 text-sm tracking-wide text-primary"
        >
          Seu destino, sem demora.
        </motion.p>
      </motion.div>
    )}
  </AnimatePresence>
);

export default SplashScreen;
