import DragSheet from "@/components/ui/DragSheet";
import {
  LocateFixed,
  Plus,
  Home as HomeIcon,
  Briefcase,
  Star,
  ShoppingBag,
  GraduationCap,
  Cross,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { SavedPlace, SearchHistoryItem } from "@/hooks/useSavedPlaces";

interface Suggestion {
  id: string;
  title: string;
  subtitle: string;
  minutes?: number;
  distanceKm?: number;
  icon: LucideIcon;
  coords?: { lat: number; lng: number };
}

interface HomeSheetProps {
  userName?: string | null;
  originAddress?: string;
  places: SavedPlace[];
  history: SearchHistoryItem[];
  onOpenSearch: () => void;
  onSelectDestination: (address: string, coords?: { lat: number; lng: number }) => void;
  onUseCurrentLocation?: () => void;
  onOpenFavorites?: () => void;
  onViewMore?: () => void;
}

const DEFAULT_SUGGESTIONS: Suggestion[] = [
  {
    id: "shopping-mc",
    title: "Shopping Montes Claros",
    subtitle: "Av. Donato Quintino, 90",
    minutes: 4,
    distanceKm: 2.1,
    icon: ShoppingBag,
    coords: { lat: -16.7279, lng: -43.8736 },
  },
  {
    id: "faculdade",
    title: "Unimontes",
    subtitle: "Av. Dr. Ruy Braga, s/n - Vila Mauricéia",
    minutes: 6,
    distanceKm: 3.5,
    icon: GraduationCap,
    coords: { lat: -16.7165, lng: -43.8788 },
  },
  {
    id: "hospital",
    title: "Hospital Aroldo Tourinho",
    subtitle: "Av. João XXIII, 1207 - Edgar Pereira",
    minutes: 7,
    distanceKm: 3.8,
    icon: Cross,
    coords: { lat: -16.7187, lng: -43.8548 },
  },
];

const HomeSheet = ({
  userName,
  originAddress = "Sua localização atual",
  places,
  history,
  onOpenSearch,
  onSelectDestination,
  onUseCurrentLocation,
  onOpenFavorites,
  onViewMore,
}: HomeSheetProps) => {
  const firstName = (userName ?? "").trim().split(" ")[0];

  const home = places.find((p) => p.category === "home");
  const work = places.find((p) => p.category === "work");

  // Build suggestions: prefer recent history, fallback to defaults
  const suggestions: Suggestion[] =
    history.length > 0
      ? history.slice(0, 3).map((h, i) => ({
          id: h.id,
          title: h.address.split(",")[0] ?? h.address,
          subtitle: h.address,
          icon: [ShoppingBag, GraduationCap, Cross][i % 3],
          coords: h.lat != null && h.lng != null ? { lat: h.lat, lng: h.lng } : undefined,
        }))
      : DEFAULT_SUGGESTIONS;

  return (
    <DragSheet initial="half" bottomOffset={72}>
      <div className="px-5 pb-8 pt-1 space-y-5">
        {/* Greeting */}
        <div>
          {firstName && (
            <p className="text-base text-muted-foreground">Olá, {firstName}</p>
          )}
          <h2 className="font-display text-2xl font-bold text-foreground">Para onde vamos?</h2>
        </div>

        {/* Origin + Destination card */}
        <div className="space-y-2">
          <div className="flex items-center gap-3 rounded-2xl bg-card/80 px-4 py-3">
            <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center">
              <span className="h-3 w-3 rounded-full bg-primary" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-foreground">Meu local</p>
              <p className="truncate text-xs text-muted-foreground">{originAddress}</p>
            </div>
            <button
              onClick={onUseCurrentLocation}
              aria-label="Usar localização atual"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-surface text-foreground/80 transition-colors hover:bg-surface-hover"
            >
              <LocateFixed size={16} />
            </button>
          </div>

          <button
            onClick={onOpenSearch}
            className="flex w-full items-center gap-3 rounded-2xl bg-card/80 px-4 py-3 text-left transition-colors hover:bg-surface-hover"
          >
            <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center">
              <span className="h-3 w-3 rounded-sm bg-success" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-foreground">Para onde?</p>
              <p className="truncate text-xs text-muted-foreground">Digite o destino</p>
            </div>
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-surface text-foreground/80">
              <Plus size={16} />
            </span>
          </button>
        </div>

        {/* Quick chips */}
        <div className="grid grid-cols-3 gap-2">
          <QuickChip
            icon={HomeIcon}
            label="Casa"
            value={home?.address ?? "Adicionar"}
            onClick={() =>
              home
                ? onSelectDestination(home.address, { lat: home.lat, lng: home.lng })
                : onOpenSearch()
            }
          />
          <QuickChip
            icon={Briefcase}
            label="Trabalho"
            value={work?.address ?? "Adicionar"}
            onClick={() =>
              work
                ? onSelectDestination(work.address, { lat: work.lat, lng: work.lng })
                : onOpenSearch()
            }
          />
          <QuickChip
            icon={Star}
            label="Favoritos"
            value="Meus lugares"
            onClick={onOpenFavorites ?? onOpenSearch}
          />
        </div>

        {/* Suggestions */}
        <div className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Sugestões
            </span>
            <button
              onClick={onViewMore ?? onOpenSearch}
              className="text-xs font-medium text-primary transition-opacity hover:opacity-80"
            >
              Ver mais
            </button>
          </div>

          <div className="space-y-2">
            {suggestions.map((s) => (
              <button
                key={s.id}
                onClick={() => onSelectDestination(s.subtitle, s.coords)}
                className="flex w-full items-center gap-3 rounded-2xl bg-card/70 px-4 py-3 text-left transition-colors hover:bg-surface-hover"
              >
                <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <s.icon size={18} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-foreground">{s.title}</p>
                  <p className="truncate text-xs text-muted-foreground">{s.subtitle}</p>
                </div>
                {(s.minutes != null || s.distanceKm != null) && (
                  <div className="flex flex-col items-end text-xs text-muted-foreground">
                    {s.minutes != null && <span>{s.minutes} min</span>}
                    {s.distanceKm != null && (
                      <span>{s.distanceKm.toFixed(1).replace(".", ",")} km</span>
                    )}
                  </div>
                )}
              </button>
            ))}
          </div>
        </div>
      </div>
    </DragSheet>
  );
};

const QuickChip = ({
  icon: Icon,
  label,
  value,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  onClick: () => void;
}) => (
  <button
    type="button"
    onClick={onClick}
    className="press flex flex-col items-start gap-2 rounded-2xl border border-border/50 bg-card/70 p-3 text-left transition-colors hover:border-primary/30 hover:bg-surface-hover"
  >
    <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-primary/12 text-primary">
      <Icon size={15} />
    </span>
    <div className="w-full min-w-0">
      <p className="truncate text-xs font-semibold text-foreground">{label}</p>
      <p className="truncate text-[11px] text-muted-foreground">{value}</p>
    </div>
  </button>
);

export default HomeSheet;