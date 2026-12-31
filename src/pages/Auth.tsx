import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { Mail, Phone, ArrowLeft, Loader2, Eye, EyeOff } from "lucide-react";
import geleriLogo from "@/assets/geleri-logo.jpeg";

type AuthMode = "choice" | "email-login" | "email-signup" | "phone-login" | "otp-verify" | "forgot-password";

const Auth = () => {
  const navigate = useNavigate();
  const [mode, setMode] = useState<AuthMode>("choice");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);

  const handleEmailLogin = async (e: React.FormEvent) => {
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
      if (!isAdmin && (isDriverRole || driverRow)) {
        await supabase.auth.signOut();
        toast.error("Esta conta é de mototaxista. Entre pela área do mototaxista.");
        setLoading(false);
        return;
      }
    }
    toast.success("Login realizado!");
    setLoading(false);
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/auth`,
    });
    if (error) toast.error(error.message);
    else {
      toast.success("Email de recuperação enviado!");
      setMode("email-login");
    }
    setLoading(false);
  };

  const handleEmailSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName },
        emailRedirectTo: window.location.origin
      }
    });
    if (error) toast.error(error.message);else
    toast.success("Conta criada! Verifique seu email.");
    setLoading(false);
  };

  const handlePhoneLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const { error } = await supabase.auth.signInWithOtp({ phone });
    if (error) toast.error(error.message);else
    {
      toast.success("Código enviado!");
      setMode("otp-verify");
    }
    setLoading(false);
  };

  const handleOtpVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const { error } = await supabase.auth.verifyOtp({ phone, token: otp, type: "sms" });
    if (error) toast.error(error.message);else
    toast.success("Login realizado!");
    setLoading(false);
  };

  const goBack = () => {
    setMode("choice");
    setEmail("");
    setPassword("");
    setFullName("");
    setPhone("");
    setOtp("");
  };

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-background bg-gradient-glow px-6 py-10 pt-safe pb-safe">
      {/* Logo */}
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="mb-10 flex flex-col items-center">
        
        <img src={geleriLogo} alt="Celeri" className="h-20 w-20 rounded-2xl shadow-glow" />
        <h1 className="mt-3 font-display text-3xl font-bold uppercase tracking-widest text-foreground">
          CELERI
        </h1>
        <p className="mt-1 text-center text-sm text-muted-foreground">Seu destino, sem demora.</p>
      </motion.div>

      <AnimatePresence mode="wait">
        {mode === "choice" &&
        <motion.div
          key="choice"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -20 }}
          className="w-full max-w-sm space-y-4">
          
            <Button
            className="w-full gap-3 h-14 text-base"
            onClick={() => setMode("email-login")}>
            
              <Mail className="h-5 w-5" />
              Entrar com Email
            </Button>
            <Button
            variant="secondary"
            className="w-full gap-3 h-14 text-base"
            onClick={() => setMode("phone-login")}>
            
              <Phone className="h-5 w-5" />
              Entrar com Telefone
            </Button>
            <p className="pt-4 text-center text-xs text-muted-foreground">
              É mototaxista?{" "}
              <button type="button" onClick={() => navigate("/driver/auth")} className="text-primary hover:underline">
                Entrar como mototaxista
              </button>
            </p>
            <p className="pt-2 text-center text-[11px] text-muted-foreground">
              Ao continuar, você concorda com nossos{" "}
              <Link to="/termos" className="text-primary hover:underline">Termos</Link>{" "}
              e{" "}
              <Link to="/privacidade" className="text-primary hover:underline">Política de Privacidade</Link>.
            </p>
          </motion.div>
        }

        {mode === "email-login" &&
        <motion.form
          key="email-login"
          initial={{ opacity: 0, x: 40 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -40 }}
          onSubmit={handleEmailLogin}
          className="w-full max-w-sm space-y-4">
          
            <button type="button" onClick={goBack} className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors">
              <ArrowLeft className="h-4 w-4" /> Voltar
            </button>
            <h2 className="font-display text-xl font-semibold text-foreground">Login com Email</h2>
            <Input
            type="email"
            autoComplete="email"
            placeholder="seu@email.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="h-12" />
          
            <div className="relative">
              <Input
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder="Senha"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              className="h-12 pr-11" />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors">
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          
            <Button type="submit" className="w-full h-12" disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Entrar"}
            </Button>
            <button
              type="button"
              onClick={() => setMode("forgot-password")}
              className="w-full text-center text-xs text-muted-foreground hover:text-primary transition-colors">
              Esqueci minha senha
            </button>
            <p className="text-center text-sm text-muted-foreground">
              Não tem conta?{" "}
              <button
              type="button"
              onClick={() => setMode("email-signup")}
              className="text-primary hover:underline">
              
                Cadastre-se
              </button>
            </p>
          </motion.form>
        }

        {mode === "email-signup" &&
        <motion.form
          key="email-signup"
          initial={{ opacity: 0, x: 40 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -40 }}
          onSubmit={handleEmailSignup}
          className="w-full max-w-sm space-y-4">
          
            <button type="button" onClick={goBack} className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors">
              <ArrowLeft className="h-4 w-4" /> Voltar
            </button>
            <h2 className="font-display text-xl font-semibold text-foreground">Criar Conta</h2>
            <Input
            type="text"
            autoComplete="name"
            placeholder="Nome completo"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required
            className="h-12" />
          
            <Input
            type="email"
            autoComplete="email"
            placeholder="seu@email.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="h-12" />
          
            <div className="relative">
              <Input
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder="Senha (mín. 6 caracteres)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              className="h-12 pr-11" />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors">
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          
            <Button type="submit" className="w-full h-12" disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Criar Conta"}
            </Button>
            <p className="text-center text-sm text-muted-foreground">
              Já tem conta?{" "}
              <button
              type="button"
              onClick={() => setMode("email-login")}
              className="text-primary hover:underline">
              
                Entrar
              </button>
            </p>
          </motion.form>
        }

        {mode === "phone-login" &&
        <motion.form
          key="phone-login"
          initial={{ opacity: 0, x: 40 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -40 }}
          onSubmit={handlePhoneLogin}
          className="w-full max-w-sm space-y-4">
          
            <button type="button" onClick={goBack} className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors">
              <ArrowLeft className="h-4 w-4" /> Voltar
            </button>
            <h2 className="font-display text-xl font-semibold text-foreground">Login com Telefone</h2>
            <Input
            type="tel"
            autoComplete="tel"
            inputMode="tel"
            placeholder="+55 38 99999-9999"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            required
            className="h-12" />
          
            <Button type="submit" className="w-full h-12" disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Enviar Código"}
            </Button>
          </motion.form>
        }

        {mode === "otp-verify" &&
        <motion.form
          key="otp-verify"
          initial={{ opacity: 0, x: 40 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -40 }}
          onSubmit={handleOtpVerify}
          className="w-full max-w-sm space-y-4">
          
            <button type="button" onClick={() => setMode("phone-login")} className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors">
              <ArrowLeft className="h-4 w-4" /> Voltar
            </button>
            <h2 className="font-display text-xl font-semibold text-foreground">Verificar Código</h2>
            <p className="text-sm text-muted-foreground">
              Insira o código enviado para {phone}
            </p>
            <Input
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="000000"
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
            required
            maxLength={6}
            className="h-12 text-center text-2xl tracking-[0.5em]" />
          
            <Button type="submit" className="w-full h-12" disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Verificar"}
            </Button>
          </motion.form>
        }

        {mode === "forgot-password" &&
        <motion.form
          key="forgot-password"
          initial={{ opacity: 0, x: 40 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -40 }}
          onSubmit={handleForgotPassword}
          className="w-full max-w-sm space-y-4">
            <button type="button" onClick={() => setMode("email-login")} className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors">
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
              className="h-12" />
            <Button type="submit" className="w-full h-12" disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Enviar Link"}
            </Button>
          </motion.form>
        }
      </AnimatePresence>
    </div>);

};

export default Auth;