import { Navigation, DollarSign, User, BarChart3 } from "lucide-react";
import { motion } from "framer-motion";

interface DriverNavProps {
  activeTab: "home" | "earnings" | "stats" | "profile";
  onTabChange: (tab: "home" | "earnings" | "stats" | "profile") => void;
}

const DriverNav = ({ activeTab, onTabChange }: DriverNavProps) => {
  const tabs = [
    { id: "home" as const, icon: Navigation, label: "CORRIDAS" },
    { id: "earnings" as const, icon: DollarSign, label: "GANHOS" },
    { id: "stats" as const, icon: BarChart3, label: "MÉTRICAS" },
    { id: "profile" as const, icon: User, label: "PERFIL" },
  ];

  return (
    <nav
      aria-label="Navegação do mototaxista"
      className="fixed bottom-0 left-0 right-0 z-50 border-t border-border bg-background/95 pb-safe backdrop-blur-xl"
    >
      <div className="mx-auto flex max-w-md items-center justify-around py-1.5">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              aria-current={isActive ? "page" : undefined}
              className="press relative flex min-w-[68px] flex-col items-center gap-1 rounded-xl px-4 py-2 transition-colors hover:bg-surface/60"
            >
              {isActive && (
                <motion.div
                  layoutId="driver-nav-indicator"
                  className="absolute -top-[7px] left-1/2 h-[2px] w-8 -translate-x-1/2 rounded-full bg-primary shadow-glow"
                  transition={{ type: "spring", stiffness: 500, damping: 32 }}
                />
              )}
              <tab.icon
                size={20}
                className={isActive ? "text-primary transition-colors" : "text-muted-foreground transition-colors"}
              />
              <span
                className={`font-display text-[10px] tracking-wider transition-colors ${
                  isActive ? "text-primary" : "text-muted-foreground"
                }`}
              >
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};

export default DriverNav;
