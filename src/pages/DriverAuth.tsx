import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { ArrowLeft, Loader2, Bike, Mail, Eye, EyeOff } from "lucide-react";
import geleriLogo from "@/assets/geleri-logo.jpeg";

type AuthMode = "choice" | "login" | "signup" | "forgot-password";

const formatCpf = (val: string) => {
  const digits = val.replace(/\D/g, "").slice(0, 11);
  return digits
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d{1,2})$/, "$1-$2");
};

const formatPhone = (val: string) => {
  const digits = val.replace(/\D/g, "").slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 7) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
};

const formatPlate = (val: string) => val.replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 7);

const DriverAuth = () => {
  const navigate = useNavigate();
  const [mode, setMode] = useState<AuthMode>("choice");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [motoModel, setMotoModel] = useState("");
  const [plate, setPlate] = useState("");
  const [document, setDocument] = useState("");
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      toast.error(error.message);
      setLoading(false);
      return;
    }
    if (data.user) {
      const [{ data: isAdmin }, { data: isDriverRole }, { data: driverRow }] = await Promise.all([
        supabase.rpc("has_role", { _user_id: data.user.id, _role: "admin" }),
        supabase.rpc("has_role", { _user_id: data.user.id, _role: "driver" }),
        supabase.from("drivers").select("id").eq("user_id", data.user.id).maybeSingle(),
      ]);
      if (!isAdmin && !isDriverRole && !driverRow) {
        await supabase.auth.signOut();
        toast.error("Esta conta é de passageiro. Entre pela área do passageiro.");
        setLoading(false);
        return;
      }
    }
    toast.success("Login realizado!");
    navigate("/driver");
    setLoading(false);
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!motoModel || !plate || !document) {
      toast.error("Preencha todos os campos do veículo");
      return;
    }
    setLoading(true);

    // 1. Create account
    const { data: authData, error: authError } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName, phone: phone.trim() || null },
        emailRedirectTo: window.location.origin + "/driver",
      },
    });

    if (authError || !authData.user) {
      toast.error(authError?.message ?? "Erro ao criar conta");
      setLoading(false);
      return;
    }

    if (phone.trim()) {
      await supabase
        .from("profiles")
        .update({ full_name: fullName, phone: phone.trim() })
        .eq("user_id", authData.user.id);
    }

    // 2. Assign driver role
    await supabase.rpc("assign_driver_role", { _user_id: authData.user.id });

    // 3. Create driver record
    const { error: driverError } = await supabase.from("drivers").insert({
      user_id: authData.user.id,
      moto_model: motoModel,
      plate: plate.toUpperCase(),
      document,
      is_approved: false,
    });

    if (driverError) {
      toast.error("Erro ao registrar mototaxista: " + driverError.message);
    } else {
      toast.success("Cadastro criado! Envie seus documentos para análise.");
      navigate("/driver/onboarding");
    }
    setLoading(false);
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/driver/auth`,
    });
    if (error) toast.error(error.message);
    else {
      toast.success("Email de recuperação enviado!");
      setMode("login");
    }
    setLoading(false);
  };

  const goBack = () => {
    setMode("choice");
    setEmail("");
    setPassword("");
    setShowPassword(false);
    setFullName("");
    setPhone("");
    setMotoModel("");
    setPlate("");
    setDocument("");
  };

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-background bg-gradient-glow px-6 py-10 pt-safe pb-safe">
      {/* Logo */}
      <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} className="mb-8 flex flex-col items-center">
        <img src={geleriLogo} alt="Celeri" className="h-20 w-20 rounded-2xl shadow-glow" />
        <h1 className="mt-3 font-display text-3xl font-bold uppercase tracking-widest text-foreground">CELERI</h1>
        <div className="mt-2 flex items-center justify-center gap-2">
          <Bike className="h-5 w-5 text-primary" />
          <p className="text-sm font-medium text-primary">Área do Mototaxista</p>
        </div>
      </motion.div>

      <AnimatePresence mode="wait">
        {mode === "choice" && (
          <motion.div
            key="choice"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="w-full max-w-sm space-y-4"
          >
            <Button className="w-full gap-3 h-14 text-base" onClick={() => setMode("login")}>
              <Mail className="h-5 w-5" />
              Entrar como Mototaxista
            </Button>
            <Button
              variant="secondary"
              className="w-full gap-3 h-14 text-base"
              onClick={() => setMode("signup")}
            >
              <Bike className="h-5 w-5" />
              Cadastrar como Mototaxista
            </Button>
            <p className="pt-4 text-center text-xs text-muted-foreground">
              É passageiro?{" "}
              <button type="button" onClick={() => navigate("/auth")} className="text-primary hover:underline">
                Entrar como passageiro
              </button>
            </p>
            <p className="pt-2 text-center text-[11px] text-muted-foreground">
              Ao continuar, você concorda com nossos{" "}
              <Link to="/termos" className="text-primary hover:underline">Termos</Link>{" "}
              e{" "}
              <Link to="/privacidade" className="text-primary hover:underline">Política de Privacidade</Link>.
            </p>
          </motion.div>
        )}

        {mode === "login" && (
          <motion.form
            key="login"
            initial={{ opacity: 0, x: 40 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -40 }}
            onSubmit={handleLogin}
            className="w-full max-w-sm space-y-4"
          >
            <button type="button" onClick={goBack} className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors">
              <ArrowLeft className="h-4 w-4" /> Voltar
            </button>
            <h2 className="font-display text-xl font-semibold text-foreground">Login Mototaxista</h2>
            <Input type="email" autoComplete="email" placeholder="seu@email.com" value={email} onChange={(e) => setEmail(e.target.value)} required className="h-12" />
            <div className="relative">
              <Input
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="Senha"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
                className="h-12 pr-11"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <Button type="submit" className="w-full h-12" disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Entrar"}
            </Button>
            <button
              type="button"
              onClick={() => setMode("forgot-password")}
              className="w-full text-center text-xs text-muted-foreground hover:text-primary transition-colors"
            >
              Esqueci minha senha
            </button>
            <p className="text-center text-sm text-muted-foreground">
              Não tem conta?{" "}
              <button type="button" onClick={() => setMode("signup")} className="text-primary hover:underline">
                Cadastre-se
              </button>
            </p>
          </motion.form>
        )}

        {mode === "forgot-password" && (
          <motion.form
            key="forgot-password"
            initial={{ opacity: 0, x: 40 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -40 }}
            onSubmit={handleForgotPassword}
            className="w-full max-w-sm space-y-4"
          >
            <button type="button" onClick={() => setMode("login")} className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors">
              <ArrowLeft className="h-4 w-4" /> Voltar
            </button>
            <h2 className="font-display text-xl font-semibold text-foreground">Recuperar Senha</h2>
            <p className="text-sm text-muted-foreground">
              Informe seu email para receber o link de redefinição.
            </p>
            <Input
              type="email"
              autoComplete="email"
              placeholder="seu@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="h-12"
            />
            <Button type="submit" className="w-full h-12" disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Enviar Link"}
            </Button>
          </motion.form>
        )}

        {mode === "signup" && (
          <motion.form
            key="signup"
            initial={{ opacity: 0, x: 40 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -40 }}
            onSubmit={handleSignup}
            className="w-full max-w-sm space-y-4 max-h-[78dvh] overflow-y-auto pb-4 pr-1"
          >
            <button type="button" onClick={goBack} className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors">
              <ArrowLeft className="h-4 w-4" /> Voltar
            </button>
            <h2 className="font-display text-xl font-semibold text-foreground">Cadastro Mototaxista</h2>

            <p className="text-xs uppercase tracking-wider text-muted-foreground font-display">Dados pessoais</p>
            <Input type="text" autoComplete="name" placeholder="Nome completo" value={fullName} onChange={(e) => setFullName(e.target.value)} required className="h-12" />
            <Input type="email" autoComplete="email" placeholder="seu@email.com" value={email} onChange={(e) => setEmail(e.target.value)} required className="h-12" />
            <div className="relative">
              <Input
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                placeholder="Senha (mín. 6 caracteres)"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
                className="h-12 pr-11"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <Input
              type="tel"
              autoComplete="tel"
              inputMode="tel"
              placeholder="Telefone (ex: (38) 99999-9999)"
              value={phone}
              onChange={(e) => setPhone(formatPhone(e.target.value))}
              maxLength={15}
              className="h-12"
            />

            <p className="text-xs uppercase tracking-wider text-muted-foreground font-display pt-2">Dados do veículo</p>
            <Input
              type="text"
              inputMode="numeric"
              placeholder="CPF (000.000.000-00)"
              value={document}
              onChange={(e) => setDocument(formatCpf(e.target.value))}
              required
              maxLength={14}
              className="h-12"
            />
            <Input type="text" placeholder="Modelo da moto (ex: Honda CG 160)" value={motoModel} onChange={(e) => setMotoModel(e.target.value)} required className="h-12" />
            <Input
              type="text"
              placeholder="Placa (ex: ABC1D23)"
              value={plate}
              onChange={(e) => setPlate(formatPlate(e.target.value))}
              required
              maxLength={7}
              className="h-12 uppercase tracking-wider"
            />

            <div className="rounded-xl border border-border bg-card p-3">
              <p className="text-xs text-muted-foreground">
                Após o cadastro, seu perfil será analisado e aprovado por um administrador antes de receber corridas.
              </p>
            </div>

            <Button type="submit" className="w-full h-12" disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Cadastrar"}
            </Button>
            <p className="text-center text-sm text-muted-foreground">
              Já tem conta?{" "}
              <button type="button" onClick={() => setMode("login")} className="text-primary hover:underline">
                Entrar
              </button>
            </p>
          </motion.form>
        )}
      </AnimatePresence>
    </div>
  );
};

export default DriverAuth;
