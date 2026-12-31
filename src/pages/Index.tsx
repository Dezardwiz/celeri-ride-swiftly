import { useState, useCallback, useEffect } from "react";
import { AnimatePresence } from "framer-motion";
import BottomNav from "@/components/BottomNav";
import MapView from "@/components/MapView";
import HomeHeader from "@/components/HomeHeader";
import HomeSheet from "@/components/HomeSheet";
import MapHomeOverlay from "@/components/MapHomeOverlay";
import DestinationSearch from "@/components/DestinationSearch";
import RideConfirmCard from "@/components/RideConfirmCard";
import SearchingDriver from "@/components/SearchingDriver";
import RideStatusCard from "@/components/RideStatusCard";
import RideComplete from "@/components/RideComplete";
import HistoryScreen from "@/components/HistoryScreen";
import ProfileScreen from "@/components/ProfileScreen";
import WalletScreen from "@/components/WalletScreen";
import { useRide, useActiveTariff, useActiveSurge, calculatePrice } from "@/hooks/useRide";
import { MONTES_CLAROS } from "@/lib/geo";
import { toast } from "sonner";
import geleriLogo from "@/assets/geleri-logo.jpeg";
import CancellationDialog from "@/components/CancellationDialog";
import { useCancellationSettings, estimateCancellationFee, cancelRideRpc } from "@/hooks/useCancellation";
import { useDriverInfo, estimateEtaMin } from "@/hooks/useDriverInfo";
import { useSavedPlaces } from "@/hooks/useSavedPlaces";
import { useAuth } from "@/contexts/AuthContext";

type AppScreen =
  | "home"
  | "search"
  | "confirm"
  | "searching"
  | "accepted"
  | "arriving"
  | "arrived"
  | "in_progress"
  | "complete";

const rideStatusFlow: AppScreen[] = ["accepted", "arriving", "arrived", "in_progress"];

// Haversine distance in km
function haversine(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

const Index = () => {
  const [screen, setScreen] = useState<AppScreen>("home");
  const [activeTab, setActiveTab] = useState<"home" | "history" | "wallet" | "profile">("home");
  const [destination, setDestination] = useState("");
  const [dropoffCoords, setDropoffCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsFailed, setGpsFailed] = useState(false);
  const [manualOrigin, setManualOrigin] = useState<{ address: string; lat: number; lng: number } | null>(null);
  const userLocation = manualOrigin ? { lat: manualOrigin.lat, lng: manualOrigin.lng } : gpsLocation;

  const tariff = useActiveTariff();
  const surge = useActiveSurge();
  const ride = useRide();
  const settings = useCancellationSettings();
  const savedPlaces = useSavedPlaces();
  const { user } = useAuth();
  const userName =
    (user?.user_metadata?.full_name as string | undefined) ?? user?.email?.split("@")[0] ?? null;
  const assignedDriver = useDriverInfo(ride.currentRide?.driver_id ?? null);
  const etaToPickup = estimateEtaMin(assignedDriver, userLocation);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [canceling, setCanceling] = useState(false);

  // Estimated values
  const distanceKm = userLocation && dropoffCoords ? haversine(userLocation, dropoffCoords) * 1.3 : 0; // 1.3 road factor
  const durationMin = Math.max(Math.round((distanceKm / 30) * 60), 1); // ~30km/h avg
  const price = calculatePrice(tariff, distanceKm, durationMin, surge.multiplier);

  // Live passenger position (real-time tracking)
  useEffect(() => {
    if (!navigator.geolocation) { setUserLocation(MONTES_CLAROS.center); return; }
    const id = navigator.geolocation.watchPosition(
      (pos) => setUserLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => {
        setGpsFailed(true);
        setUserLocation((prev) => prev ?? MONTES_CLAROS.center);
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
    );
    return () => navigator.geolocation.clearWatch(id);
  }, []);

  // Real-time driver position from backend
  const liveDriverLocation =
    assignedDriver?.location_lat != null && assignedDriver?.location_lng != null
      ? { lat: Number(assignedDriver.location_lat), lng: Number(assignedDriver.location_lng) }
      : undefined;

  const handleDestinationSelect = useCallback((dest: string, coords?: { lat: number; lng: number }) => {
    setDestination(dest);
    if (coords) setDropoffCoords(coords);
    setScreen("confirm");
    savedPlaces.recordSearch(dest, coords?.lat, coords?.lng);
  }, [savedPlaces]);

  const handleConfirmRide = useCallback(async (
    coupon?: { code: string; discount: number },
    opts?: { payment: "pix" | "cash" | "card"; changeFor: number; usePin: boolean }
  ) => {
    if (!userLocation || !dropoffCoords) return;
    const finalPrice = Math.max(0, price - (coupon?.discount ?? 0));
    const created = await ride.createRide({
      originAddress: manualOrigin?.address ?? "Sua localização (GPS)",
      originLat: userLocation.lat,
      originLng: userLocation.lng,
      destinationAddress: destination,
      destinationLat: dropoffCoords.lat,
      destinationLng: dropoffCoords.lng,
      estimatedDistanceKm: parseFloat(distanceKm.toFixed(2)),
      estimatedDurationMin: durationMin,
      estimatedPrice: parseFloat(finalPrice.toFixed(2)),
      paymentMethod: opts?.payment,
      changeFor: opts?.changeFor,
      usePin: opts?.usePin,
    });
    if (created) {
      if (coupon) {
        await (await import("@/integrations/supabase/client")).supabase.rpc("redeem_coupon", {
          _code: coupon.code,
          _ride_id: created.id,
          _discount: coupon.discount,
        });
      }
      setScreen("searching");
      toast.success("Corrida solicitada!");
    } else {
      toast.error("Erro ao solicitar corrida");
    }
  }, [userLocation, dropoffCoords, destination, distanceKm, durationMin, price, ride, manualOrigin]);

  useEffect(() => {
    if (gpsFailed && !manualOrigin && screen === "search") {
      toast.warning("Não conseguimos achar sua localização. Toque em \"Alterar\" e digite onde você está.");
    }
  }, [gpsFailed, manualOrigin, screen]);

  // Sync passenger UI screen with real-time ride status from Supabase
  useEffect(() => {
    const r = ride.currentRide;
    if (!r) return;
    if (r.destination_address && !destination) setDestination(r.destination_address);
    if (r.destination_lat != null && r.destination_lng != null && !dropoffCoords) {
      setDropoffCoords({ lat: Number(r.destination_lat), lng: Number(r.destination_lng) });
    }
    const statusMap: Record<string, AppScreen> = {
      REQUESTED: "searching",
      ACCEPTED: "accepted",
      ARRIVING: "arriving",
      ARRIVED: "arrived",
      IN_PROGRESS: "in_progress",
      COMPLETED: "complete",
    };
    if (r.status === "CANCELED") {
      toast.info("Corrida cancelada");
      setScreen("home");
      setDestination("");
      setDropoffCoords(null);
      ride.resetRide();
      return;
    }
    const mapped = statusMap[r.status];
    if (mapped && mapped !== screen) {
      setScreen(mapped);
    }
  }, [ride.currentRide?.status, ride.currentRide?.id]);

  const handleDriverFound = useCallback(() => setScreen("accepted"), []);

  const handleAdvanceStatus = useCallback(() => {
    setScreen((prev) => {
      const idx = rideStatusFlow.indexOf(prev);
      return idx >= 0 && idx < rideStatusFlow.length - 1 ? rideStatusFlow[idx + 1] : prev;
    });
  }, []);

  const handleCompleteRide = useCallback(() => setScreen("complete"), []);

  const handleRideSubmit = useCallback(
    async (payment: "pix" | "card" | "cash" | "wallet", rating: number, comment?: string, tags?: string[]) => {
      await ride.completeRide(parseFloat(price.toFixed(2)));
      await ride.savePayment(payment === "wallet" ? "pix" : payment, parseFloat(price.toFixed(2)));
      if (rating > 0) await ride.saveRating(rating, comment, tags);
    },
    [ride, price]
  );

  const handleReset = useCallback(() => {
    setScreen("home");
    setDestination("");
    setDropoffCoords(null);
    setActiveTab("home");
    ride.resetRide();
  }, [ride]);

  const requestCancel = useCallback(() => {
    if (ride.currentRide) setCancelOpen(true);
    else handleReset();
  }, [ride.currentRide, handleReset]);

  const confirmCancel = useCallback(
    async (reason: string) => {
      if (!ride.currentRide) return;
      setCanceling(true);
      try {
        const res = await cancelRideRpc(ride.currentRide.id, "passenger", reason);
        if (res?.fee && res.fee > 0) {
          toast.warning(`Corrida cancelada — taxa de R$ ${res.fee.toFixed(2)} aplicada`);
        } else {
          toast.info("Corrida cancelada");
        }
        setCancelOpen(false);
        handleReset();
      } catch (e: any) {
        toast.error(e.message ?? "Erro ao cancelar");
      } finally {
        setCanceling(false);
      }
    },
    [ride.currentRide, handleReset]
  );

  const handleTabChange = useCallback((tab: "home" | "history" | "wallet" | "profile") => {
    setActiveTab(tab);
    if (tab === "home") {
      setScreen("home");
      setDestination("");
    }
  }, []);

  const isRideActive = ["confirm", "searching", "accepted", "arriving", "arrived", "in_progress"].includes(screen);
  const showRoute = ["confirm", "accepted", "arriving", "arrived", "in_progress"].includes(screen);
  const isSearching = screen === "searching";
  const showDriver = ["accepted", "arriving", "arrived", "in_progress"].includes(screen);
  const isHome = screen === "home" && activeTab === "home";

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-background">
      <MapView
        showRoute={showRoute}
        searching={isSearching}
        driverLocation={showDriver ? liveDriverLocation : undefined}
        pickupLocation={userLocation ?? MONTES_CLAROS.center}
        dropoffLocation={dropoffCoords ?? { lat: (userLocation?.lat ?? MONTES_CLAROS.center.lat) + 0.015, lng: (userLocation?.lng ?? MONTES_CLAROS.center.lng) + 0.01 }}
        draggablePickup={screen === "confirm"}
        onPickupDrag={async ({ lat, lng }) => {
          setManualOrigin({ address: "Ponto ajustado no mapa", lat, lng });
          try {
            const r = await fetch(
              `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json&addressdetails=1&zoom=18`,
              { headers: { "Accept-Language": "pt-BR" } }
            );
            const d = await r.json();
            const a = d?.address ?? {};
            const street = a.road ? (a.house_number ? `${a.road}, ${a.house_number}` : a.road) : d?.display_name?.split(",")[0];
            const label = [street, a.suburb].filter(Boolean).join(" - ") || "Ponto ajustado no mapa";
            setManualOrigin({ address: `${label} (ajustado no mapa)`, lat, lng });
          } catch { /* keep generic label */ }
          toast.success("Ponto de embarque ajustado");
        }}
      />
      {screen === "confirm" && (
        <div className="pointer-events-none absolute left-1/2 top-16 z-30 -translate-x-1/2 rounded-full border border-primary/40 bg-card/90 px-3 py-1.5 text-xs text-foreground shadow-lg backdrop-blur">
          Arraste o ponto dourado para ajustar o embarque
        </div>
      )}

      {isHome ? (
        <>
          <HomeHeader
            onMenu={() => setActiveTab("profile")}
            onNotifications={() => toast.info("Sem notificações novas")}
          />
          {gpsFailed && !manualOrigin && (
            <button
              type="button"
              onClick={() => setScreen("search")}
              className="press absolute left-1/2 top-[calc(4.25rem+env(safe-area-inset-top))] z-30 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border border-primary/35 bg-card/90 px-3.5 py-1.5 text-xs font-medium text-foreground shadow-elegant backdrop-blur-md transition-colors hover:border-primary/60"
            >
              <span className="h-2 w-2 animate-pulse rounded-full bg-primary" />
              <span>Montes Claros · Toque para definir embarque</span>
            </button>
          )}
          <MapHomeOverlay
            onPromos={() => toast.info("Use o cupom BEMVINDO20 na sua primeira corrida!")}
            onRecenter={() => {
              if (!navigator.geolocation) return;
              navigator.geolocation.getCurrentPosition(
                (pos) => setUserLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
                () => {},
                { enableHighAccuracy: true, timeout: 8000 }
              );
            }}
          />
        </>
      ) : (
        <div className="absolute left-4 top-[max(1rem,env(safe-area-inset-top))] z-30 flex items-center gap-2">
          <img src={geleriLogo} alt="Celeri" className="h-9 w-9 rounded-lg" />
          <h1 className="font-display text-xl font-bold uppercase tracking-widest text-foreground">CELERI</h1>
        </div>
      )}

      <AnimatePresence mode="wait">
        {isHome && (
          <HomeSheet
            key="home-sheet"
            userName={userName}
            originAddress={manualOrigin?.address ?? (gpsFailed ? "Localização não encontrada" : "Sua localização atual")}
            places={savedPlaces.places}
            history={savedPlaces.history}
            onOpenSearch={() => setScreen("search")}
            onSelectDestination={(addr, coords) => handleDestinationSelect(addr, coords)}
            onOpenFavorites={() => setScreen("search")}
            onViewMore={() => setScreen("search")}
            onUseCurrentLocation={() => {
              if (!navigator.geolocation) return;
              navigator.geolocation.getCurrentPosition(
                (pos) => {
                  setUserLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
                  toast.success("Localização atualizada");
                },
                () => toast.error("Não foi possível obter sua localização"),
                { enableHighAccuracy: true, timeout: 8000 }
              );
            }}
          />
        )}
        {screen === "search" && (
          <DestinationSearch
            key="search"
            onBack={() => setScreen("home")}
            onSelect={handleDestinationSelect}
            userLocation={userLocation}
            savedPlaces={savedPlaces.places}
            history={savedPlaces.history}
            onSaveCurrent={savedPlaces.addPlace}
            onDeletePlace={savedPlaces.deletePlace}
            originLabel={manualOrigin?.address ?? (gpsFailed ? "Localização não encontrada" : undefined)}
            onSelectOrigin={(address, coords) =>
              setManualOrigin(address && coords ? { address, ...coords } : null)
            }
          />
        )}
        {screen === "confirm" && (
          <RideConfirmCard
            key="confirm"
            destination={destination}
            origin={manualOrigin?.address}
            estimatedPrice={price}
            estimatedTime={durationMin}
            estimatedDistance={distanceKm}
            loading={ride.loading}
            onConfirm={handleConfirmRide}
            onCancel={handleReset}
            surgeMultiplier={surge.multiplier}
            surgeLabel={surge.label}
            availableDrivers={surge.available}
            availabilityLoaded={surge.loaded}
          />
        )}
        {screen === "searching" && (
          <SearchingDriver
            key="searching"
            onCancel={requestCancel}
            availableDrivers={surge.available}
            availabilityLoaded={surge.loaded}
            createdAt={ride.currentRide?.created_at}
            onRetry={async () => {
              await ride.retryMatching();
              toast.info("Chamando mototaxistas próximos novamente...");
            }}
            onTimeoutCancel={async () => {
              await ride.cancelRide();
              toast.info("Busca encerrada sem taxa.");
              handleReset();
            }}
          />
        )}
        {(screen === "accepted" || screen === "arriving" || screen === "arrived" || screen === "in_progress") && (
          <RideStatusCard
            key="ride-status"
            status={screen}
            onAdvance={handleAdvanceStatus}
            onComplete={handleCompleteRide}
            onCancel={requestCancel}
            driver={assignedDriver}
            etaMin={etaToPickup}
            rideId={ride.currentRide?.id}
            pinCode={ride.currentRide?.pin_code}
          />
        )}
        {screen === "complete" && (
          <RideComplete
            key="complete"
            rideId={ride.currentRide?.id}
            price={price}
            distanceKm={distanceKm}
            durationMin={durationMin}
            onSubmit={handleRideSubmit}
            onClose={handleReset}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {activeTab === "history" && <HistoryScreen key="history" onBack={() => setActiveTab("home")} />}
        {activeTab === "wallet" && <WalletScreen key="wallet" onBack={() => setActiveTab("home")} />}
        {activeTab === "profile" && <ProfileScreen key="profile" onBack={() => setActiveTab("home")} />}
      </AnimatePresence>

      {(screen === "home" || activeTab !== "home") && (
        <BottomNav activeTab={activeTab} onTabChange={handleTabChange} />
      )}

      <CancellationDialog
        open={cancelOpen}
        actor="passenger"
        estimatedFee={estimateCancellationFee(ride.currentRide as any, "passenger", settings)}
        loading={canceling}
        onConfirm={confirmCancel}
        onClose={() => setCancelOpen(false)}
      />
    </div>
  );
};

export default Index;
