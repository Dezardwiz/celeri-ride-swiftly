import { Link, useLocation } from "react-router-dom";
import { useEffect } from "react";
import { ArrowLeft, MapPinOff } from "lucide-react";
import { Button } from "@/components/ui/button";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-background bg-gradient-glow px-6 text-center">
      <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-primary/30 bg-primary/10 text-primary">
        <MapPinOff className="h-8 w-8" />
      </div>
      <h1 className="font-display text-5xl font-bold tracking-wider text-foreground">404</h1>
      <p className="mt-2 max-w-xs text-sm text-muted-foreground">
        Ops! Não encontramos o destino que você tentou acessar.
      </p>
      <Button asChild className="mt-6 h-11 px-6">
        <Link to="/">
          <ArrowLeft className="h-4 w-4" />
          Voltar para o início
        </Link>
      </Button>
    </div>
  );
};

export default NotFound;
