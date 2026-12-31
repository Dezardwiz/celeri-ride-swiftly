import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { Link, Navigate } from "react-router-dom";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AdminDrivers } from "@/components/admin/AdminDrivers";
import { AdminRides } from "@/components/admin/AdminRides";
import { AdminTariffs } from "@/components/admin/AdminTariffs";
import { AdminReports } from "@/components/admin/AdminReports";
import { AdminPassengers } from "@/components/admin/AdminPassengers";
import { AdminFinance } from "@/components/admin/AdminFinance";
import { AdminMap } from "@/components/admin/AdminMap";
import { AdminCommission } from "@/components/admin/AdminCommission";
import { AdminCancellations } from "@/components/admin/AdminCancellations";
import { AdminDriverVerification } from "@/components/admin/AdminDriverVerification";
import { AdminSurge } from "@/components/admin/AdminSurge";
import { AdminSos } from "@/components/admin/AdminSos";
import { ShieldAlert, ArrowLeft } from "lucide-react";
import { Shield, Users, Car, DollarSign, BarChart3, LogOut, UserCheck, Wallet, MapPin, Percent, Ban, BadgeCheck, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { playSound } from "@/lib/notifications";
import geleriLogo from "@/assets/geleri-logo.jpeg";

const Admin = () => {
  const { user, loading, signOut } = useAuth();
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [openSosCount, setOpenSosCount] = useState(0);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      setIsAdmin(false);
      return;
    }
    supabase.rpc("has_role", { _user_id: user.id, _role: "admin" }).then(({ data, error }) => {
      setIsAdmin(!error && !!data);
    });
  }, [user, loading]);

  useEffect(() => {
    if (!isAdmin) return;
    const refreshSosCount = async () => {
      const { count } = await supabase
        .from("sos_alerts")
        .select("id", { count: "exact", head: true })
        .eq("status", "open");
      setOpenSosCount(count ?? 0);
    };
    refreshSosCount();
    const ch = supabase
      .channel("admin-global-sos")
      .on("postgres_changes", { event: "*", schema: "public", table: "sos_alerts" }, (p) => {
        if (p.eventType === "INSERT") {
          playSound("sos");
          toast.error("🚨 EMERGÊNCIA: Novo alerta SOS na Central de Segurança!");
        }
        refreshSosCount();
      })
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [isAdmin]);

  if (loading || isAdmin === null) {
    return (
      <div className="flex h-dvh items-center justify-center bg-background">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  if (!user) return <Navigate to="/auth" replace />;
  if (!isAdmin) return (
    <div className="flex h-dvh items-center justify-center bg-background bg-gradient-glow px-6 text-foreground">
      <div className="text-center space-y-3">
        <Shield className="h-12 w-12 mx-auto text-destructive" />
        <h1 className="font-display text-2xl font-bold uppercase tracking-wider">Acesso Negado</h1>
        <p className="text-sm text-muted-foreground">Você não tem permissão de administrador.</p>
        <Button asChild variant="secondary" className="mt-2">
          <Link to="/">
            <ArrowLeft className="h-4 w-4" />
            Voltar para o início
          </Link>
        </Button>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh bg-background text-foreground pb-safe">
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-border bg-background/95 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur-xl">
        <div className="flex items-center gap-2.5">
          <img src={geleriLogo} alt="Celeri" className="h-8 w-8 rounded-lg" />
          <h1 className="font-display text-lg font-bold uppercase tracking-wider">Painel Administrativo</h1>
        </div>
        <Button variant="ghost" size="sm" onClick={signOut}>
          <LogOut className="h-4 w-4 mr-1" /> Sair
        </Button>
      </header>

      <div className="p-4 max-w-6xl mx-auto">
        <Tabs defaultValue="drivers" className="space-y-4">
          <TabsList className="flex h-auto w-full justify-start gap-1 overflow-x-auto no-scrollbar rounded-xl border border-border bg-card p-1.5">
            <TabsTrigger value="drivers" className="shrink-0 gap-1.5 rounded-lg px-3 py-2 text-xs">
              <Users className="h-4 w-4" />
              <span>Motoristas</span>
            </TabsTrigger>
            <TabsTrigger value="verification" className="shrink-0 gap-1.5 rounded-lg px-3 py-2 text-xs">
              <BadgeCheck className="h-4 w-4" />
              <span>Verificação</span>
            </TabsTrigger>
            <TabsTrigger value="passengers" className="shrink-0 gap-1.5 rounded-lg px-3 py-2 text-xs">
              <UserCheck className="h-4 w-4" />
              <span>Passageiros</span>
            </TabsTrigger>
            <TabsTrigger value="rides" className="shrink-0 gap-1.5 rounded-lg px-3 py-2 text-xs">
              <Car className="h-4 w-4" />
              <span>Corridas</span>
            </TabsTrigger>
            <TabsTrigger value="map" className="shrink-0 gap-1.5 rounded-lg px-3 py-2 text-xs">
              <MapPin className="h-4 w-4" />
              <span>Mapa</span>
            </TabsTrigger>
            <TabsTrigger value="tariffs" className="shrink-0 gap-1.5 rounded-lg px-3 py-2 text-xs">
              <DollarSign className="h-4 w-4" />
              <span>Tarifas</span>
            </TabsTrigger>
            <TabsTrigger value="surge" className="shrink-0 gap-1.5 rounded-lg px-3 py-2 text-xs">
              <TrendingUp className="h-4 w-4" />
              <span>Dinâmica</span>
            </TabsTrigger>
            <TabsTrigger value="finance" className="shrink-0 gap-1.5 rounded-lg px-3 py-2 text-xs">
              <Wallet className="h-4 w-4" />
              <span>Financeiro</span>
            </TabsTrigger>
            <TabsTrigger value="commission" className="shrink-0 gap-1.5 rounded-lg px-3 py-2 text-xs">
              <Percent className="h-4 w-4" />
              <span>Comissão</span>
            </TabsTrigger>
            <TabsTrigger value="cancellations" className="shrink-0 gap-1.5 rounded-lg px-3 py-2 text-xs">
              <Ban className="h-4 w-4" />
              <span>Cancelamentos</span>
            </TabsTrigger>
            <TabsTrigger value="reports" className="shrink-0 gap-1.5 rounded-lg px-3 py-2 text-xs">
              <BarChart3 className="h-4 w-4" />
              <span>Relatórios</span>
            </TabsTrigger>
            <TabsTrigger value="sos" className="shrink-0 gap-1.5 rounded-lg px-3 py-2 text-xs">
              <ShieldAlert className={`h-4 w-4 text-destructive ${openSosCount > 0 ? "animate-pulse" : ""}`} />
              <span>SOS</span>
              {openSosCount > 0 && (
                <span className="ml-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground">
                  {openSosCount}
                </span>
              )}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="drivers"><AdminDrivers /></TabsContent>
          <TabsContent value="sos"><AdminSos /></TabsContent>
          <TabsContent value="verification"><AdminDriverVerification /></TabsContent>
          <TabsContent value="passengers"><AdminPassengers /></TabsContent>
          <TabsContent value="rides"><AdminRides /></TabsContent>
          <TabsContent value="map"><AdminMap /></TabsContent>
          <TabsContent value="tariffs"><AdminTariffs /></TabsContent>
          <TabsContent value="surge"><AdminSurge /></TabsContent>
          <TabsContent value="finance"><AdminFinance /></TabsContent>
          <TabsContent value="commission"><AdminCommission /></TabsContent>
          <TabsContent value="cancellations"><AdminCancellations /></TabsContent>
          <TabsContent value="reports"><AdminReports /></TabsContent>
        </Tabs>
      </div>
    </div>
  );
};

export default Admin;
