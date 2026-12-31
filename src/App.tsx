import { useState, useEffect, lazy, Suspense } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes, Navigate } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import SplashScreen from "@/components/SplashScreen";

const Index = lazy(() => import("./pages/Index.tsx"));
const Auth = lazy(() => import("./pages/Auth.tsx"));
const DriverAuth = lazy(() => import("./pages/DriverAuth.tsx"));
const Driver = lazy(() => import("./pages/Driver.tsx"));
const DriverOnboarding = lazy(() => import("./pages/DriverOnboarding.tsx"));
const NotFound = lazy(() => import("./pages/NotFound.tsx"));
const Admin = lazy(() => import("./pages/Admin.tsx"));
const SharedRide = lazy(() => import("./pages/SharedRide.tsx"));
const Terms = lazy(() => import("./pages/Terms.tsx"));
const Privacy = lazy(() => import("./pages/Privacy.tsx"));

const RouteLoader = () => (
  <div className="flex h-dvh items-center justify-center bg-background">
    <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
  </div>
);

const queryClient = new QueryClient();

const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const { user, role, loading } = useAuth();
  if (loading) return <RouteLoader />;
  if (!user) return <Navigate to="/auth" replace />;
  if (role === "driver") return <Navigate to="/driver" replace />;
  return <>{children}</>;
};

const DriverProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const { user, role, loading } = useAuth();
  if (loading) return <RouteLoader />;
  if (!user) return <Navigate to="/driver/auth" replace />;
  if (role === "passenger") return <Navigate to="/" replace />;
  return <>{children}</>;
};

const AuthRoute = ({ children }: { children: React.ReactNode }) => {
  const { user, role, loading } = useAuth();
  if (loading) return <RouteLoader />;
  if (user) return <Navigate to={role === "driver" ? "/driver" : "/"} replace />;
  return <>{children}</>;
};

const DriverAuthRoute = ({ children }: { children: React.ReactNode }) => {
  const { user, role, loading } = useAuth();
  if (loading) return <RouteLoader />;
  if (user) return <Navigate to={role === "passenger" ? "/" : "/driver"} replace />;
  return <>{children}</>;
};

const AppContent = () => {
  const [showSplash, setShowSplash] = useState(() => {
    try {
      return !sessionStorage.getItem("celeri_splash_shown");
    } catch {
      return true;
    }
  });

  useEffect(() => {
    if (!showSplash) return;
    const timer = setTimeout(() => {
      setShowSplash(false);
      try {
        sessionStorage.setItem("celeri_splash_shown", "1");
      } catch {
        // ignore storage errors
      }
    }, 1100);
    return () => clearTimeout(timer);
  }, [showSplash]);

  return (
    <>
      <SplashScreen visible={showSplash} />
      <BrowserRouter>
        <Suspense fallback={<RouteLoader />}>
          <Routes>
            {/* Passenger routes */}
            <Route path="/auth" element={<AuthRoute><Auth /></AuthRoute>} />
            <Route path="/" element={<ProtectedRoute><Index /></ProtectedRoute>} />

            {/* Driver routes */}
            <Route path="/driver/auth" element={<DriverAuthRoute><DriverAuth /></DriverAuthRoute>} />
            <Route path="/driver/onboarding" element={<DriverProtectedRoute><DriverOnboarding /></DriverProtectedRoute>} />
            <Route path="/driver" element={<DriverProtectedRoute><Driver /></DriverProtectedRoute>} />

            {/* Admin route */}
            <Route path="/admin" element={<Admin />} />

            {/* Public share route (no auth required) */}
            <Route path="/share/:rideId" element={<SharedRide />} />

            {/* Legal pages (public) */}
            <Route path="/termos" element={<Terms />} />
            <Route path="/privacidade" element={<Privacy />} />

            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </>
  );
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
