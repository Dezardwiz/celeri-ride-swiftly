import { ArrowLeft, Plus, Wallet, ArrowUpRight, ArrowDownLeft, RefreshCw, Receipt, QrCode } from "lucide-react";
import { motion } from "framer-motion";
import { useState } from "react";
import { useWallet } from "@/hooks/useWallet";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";
import ListSkeleton from "@/components/ui/ListSkeleton";
import EmptyState from "@/components/ui/EmptyState";
import PixPaymentSheet from "@/components/PixPaymentSheet";

interface WalletScreenProps {
  onBack: () => void;
}

const typeLabels: Record<string, string> = {
  credit: "Crédito",
  debit: "Débito",
  commission: "Comissão",
  payout: "Repasse",
  refund: "Reembolso",
};

const typeColors: Record<string, string> = {
  credit: "text-success",
  debit: "text-destructive",
  commission: "text-warning",
  payout: "text-primary",
  refund: "text-blue-400",
};

const WalletScreen = ({ onBack }: WalletScreenProps) => {
  const { wallet, transactions, loading, refetch } = useWallet();
  const [addAmount, setAddAmount] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [pixAmount, setPixAmount] = useState<number | null>(null);

  const quickAmounts = [10, 20, 50, 100];

  const handleStartPix = (amount: number) => {
    if (!Number.isFinite(amount) || amount < 1) {
      toast.error("Informe um valor a partir de R$ 1,00");
      return;
    }
    setPixAmount(amount);
  };

  const balance = wallet?.balance ?? 0;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-40 flex flex-col bg-background"
    >
      <div className="flex items-center gap-3 border-b border-border px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <button type="button" onClick={onBack} aria-label="Voltar" className="press rounded-full p-1.5 text-foreground hover:bg-surface-hover">
          <ArrowLeft size={20} />
        </button>
        <h2 className="font-display text-lg uppercase tracking-wider">Carteira</h2>
        <button type="button" onClick={refetch} aria-label="Atualizar saldo" className="press ml-auto rounded-full p-1.5 text-muted-foreground hover:bg-surface-hover hover:text-foreground">
          <RefreshCw size={16} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto no-scrollbar pb-24">
        {/* Balance card */}
        <div className="p-6">
          <div className="rounded-2xl bg-gradient-to-br from-primary to-primary/70 p-6 text-primary-foreground shadow-glow">
            <div className="flex items-center gap-2 mb-2">
              <Wallet size={20} />
              <span className="font-display text-xs uppercase tracking-wider opacity-80">Saldo disponível</span>
            </div>
            <p className="font-display text-3xl font-bold tracking-tight">
              R$ {balance.toFixed(2).replace(".", ",")}
            </p>
          </div>
        </div>

        {/* Add credits via PIX */}
        <div className="px-6 mb-6">
          {!showAdd ? (
            <button
              type="button"
              onClick={() => setShowAdd(true)}
              className="press flex w-full items-center justify-center gap-2 rounded-xl border border-primary/40 bg-primary/10 py-3.5 font-display text-sm uppercase tracking-wider text-primary transition-colors hover:bg-primary/20"
            >
              <QrCode size={16} />
              Recarregar via PIX
            </button>
          ) : (
            <div className="space-y-3 rounded-2xl border border-border bg-card p-4">
              <span className="font-display text-xs uppercase tracking-wider text-muted-foreground">
                Recarga rápida via PIX
              </span>
              <div className="flex gap-2">
                {quickAmounts.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => handleStartPix(amt)}
                    className="press flex-1 rounded-xl border border-border py-2.5 font-display text-sm text-foreground transition-colors hover:border-primary/50 hover:bg-surface-hover"
                  >
                    R$ {amt}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="number"
                  inputMode="decimal"
                  min={1}
                  placeholder="Outro valor (R$)"
                  value={addAmount}
                  onChange={(e) => setAddAmount(e.target.value)}
                  className="flex-1 rounded-xl border border-border bg-input px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground"
                />
                <button
                  type="button"
                  onClick={() => handleStartPix(parseFloat(addAmount) || 0)}
                  disabled={!addAmount}
                  className="press rounded-xl bg-primary px-4 py-2.5 font-display text-sm font-bold uppercase text-primary-foreground disabled:opacity-40"
                >
                  Gerar PIX
                </button>
              </div>
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="w-full py-1 text-xs text-muted-foreground hover:text-foreground"
              >
                Cancelar
              </button>
            </div>
          )}
        </div>

        {/* Transactions */}
        <div className="px-6">
          <h3 className="font-display text-xs uppercase tracking-wider text-muted-foreground mb-3">
            Histórico de Transações
          </h3>
          {loading ? (
            <ListSkeleton rows={4} className="p-0" />
          ) : transactions.length === 0 ? (
            <EmptyState
              icon={Receipt}
              title="Sem transações ainda"
              description="Recarregue via PIX para pagar suas corridas mais rápido."
              actionLabel="Recarregar via PIX"
              onAction={() => setShowAdd(true)}
            />
          ) : (
            <div className="space-y-2">
              {transactions.map((tx, i) => (
                <motion.div
                  key={tx.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.28, delay: Math.min(i * 0.03, 0.24), ease: [0.16, 1, 0.3, 1] }}
                  className="flex items-center gap-3 rounded-xl border border-border bg-card/60 p-3"
                >
                  <div className={`p-2 rounded-full bg-input ${typeColors[tx.type] || "text-foreground"}`}>
                    {tx.amount > 0 ? <ArrowDownLeft size={14} /> : <ArrowUpRight size={14} />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-foreground truncate">{tx.description || typeLabels[tx.type]}</p>
                    <p className="text-xs text-muted-foreground">
                      {format(new Date(tx.created_at), "dd/MM HH:mm", { locale: ptBR })}
                    </p>
                  </div>
                  <span className={`font-display text-sm ${tx.amount > 0 ? "text-success" : "text-destructive"}`}>
                    {tx.amount > 0 ? "+" : ""}R$ {Math.abs(tx.amount).toFixed(2).replace(".", ",")}
                  </span>
                </motion.div>
              ))}
            </div>
          )}
        </div>
      </div>

      <PixPaymentSheet
        open={pixAmount !== null}
        amount={pixAmount ?? 0}
        purpose="wallet_topup"
        onClose={() => setPixAmount(null)}
        onPaid={() => {
          setPixAmount(null);
          setAddAmount("");
          setShowAdd(false);
          refetch();
        }}
      />
    </motion.div>
  );
};

export default WalletScreen;
