import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type AppView = "map" | "dashboard" | "browse" | "global" | "queue";

interface HexHeaderProps {
  view: AppView;
  isZoomedMap?: boolean;
  zoomLabel?: string;
  onChangeView: (view: AppView) => void;
  onResetZoom?: () => void;
  onOpenSearch: () => void;
  onOpenAdd: () => void;
  onOpenBackup: () => void;
}

const NAV_TABS: Array<{ id: AppView; label: string }> = [
  { id: "map", label: "Map" },
  { id: "dashboard", label: "Dashboard" },
  { id: "browse", label: "Browse" },
  { id: "global", label: "Global" },
  { id: "queue", label: "Queue" },
];

export function HexLogoMark({ size = 22 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <g stroke="#8f8874" strokeWidth="1.25" strokeLinecap="round">
        <line x1="12" y1="2" x2="12" y2="5.5" />
        <line x1="12" y1="18.5" x2="12" y2="22" />
        <line x1="2" y1="12" x2="5.5" y2="12" />
        <line x1="18.5" y1="12" x2="22" y2="12" />
        <line x1="4.9" y1="4.9" x2="7.4" y2="7.4" />
        <line x1="16.6" y1="16.6" x2="19.1" y2="19.1" />
        <line x1="19.1" y1="4.9" x2="16.6" y2="7.4" />
        <line x1="7.4" y1="16.6" x2="4.9" y2="19.1" />
      </g>
      <circle cx="12" cy="12" r="4.5" stroke="#efe6d0" strokeWidth="1.25" />
      <circle cx="12" cy="12" r="1.9" fill="#ff6a3d" />
    </svg>
  );
}

export function CornerCrosshairs() {
  const pos = [
    "top-2 left-2 sm:top-3 sm:left-3",
    "top-2 right-2 sm:top-3 sm:right-3",
    "bottom-2 left-2 sm:bottom-3 sm:left-3",
    "bottom-2 right-2 sm:bottom-3 sm:right-3",
  ];
  return (
    <>
      {pos.map((cls) => (
        <span
          key={cls}
          aria-hidden="true"
          className={cn("pointer-events-none fixed z-40 h-[9px] w-[9px] opacity-50", cls)}
        >
          <span className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-hb-dim" />
          <span className="absolute left-0 top-1/2 h-px w-full -translate-y-1/2 bg-hb-dim" />
        </span>
      ))}
    </>
  );
}

export function RotatingDial() {
  const ticks = Array.from({ length: 72 }, (_, i) => i * 5);
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed -top-[390px] -right-[330px] z-0 h-[860px] w-[860px] opacity-80"
    >
      <svg viewBox="0 0 860 860" className="h-full w-full fill-none">
        <circle cx="430" cy="430" r="395" stroke="#2a271f" strokeWidth="1" />
        <circle cx="430" cy="430" r="332" stroke="#322f25" strokeWidth="1" />
        <circle cx="430" cy="430" r="248" stroke="#262319" strokeWidth="1" />
        <line x1="430" y1="35" x2="430" y2="75" stroke="#322f25" strokeWidth="1" />
        <line x1="430" y1="785" x2="430" y2="825" stroke="#322f25" strokeWidth="1" />
        <line x1="35" y1="430" x2="75" y2="430" stroke="#322f25" strokeWidth="1" />
        <line x1="785" y1="430" x2="825" y2="430" stroke="#322f25" strokeWidth="1" />
        <g className="hb-spin-slow">
          {ticks.map((deg) => {
            const major = deg % 30 === 0;
            return (
              <line
                key={deg}
                x1="430"
                y1={major ? "20" : "28"}
                x2="430"
                y2="40"
                stroke="#4a4536"
                strokeWidth="1"
                transform={`rotate(${deg} 430 430)`}
              />
            );
          })}
        </g>
      </svg>
    </div>
  );
}

export function HexHeader({
  view,
  isZoomedMap,
  zoomLabel,
  onChangeView,
  onResetZoom,
  onOpenSearch,
  onOpenAdd,
  onOpenBackup,
}: HexHeaderProps) {
  const isMap = view === "map";

  return (
    <header
      className={cn(
        "z-30 grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-center gap-2.5 md:gap-3 px-4 sm:px-9 py-3.5 sm:py-5",
        isMap ? "absolute inset-x-0 top-0 pointer-events-none" : "relative"
      )}
    >
      {/* LEFT: Segmented Nav Pill Switcher (or Map Breadcrumb when zoomed) */}
      <div className="flex items-center justify-center md:justify-start pointer-events-auto">
        {isMap && isZoomedMap && zoomLabel ? (
          <div className="flex items-center gap-2 text-[12px] hb-mono-half">
            <button
              type="button"
              onClick={onResetZoom}
              className="text-hb-ink underline decoration-hb-dim underline-offset-[3px] hover:text-hb-hot hover:decoration-hb-hot"
            >
              Map
            </button>
            <span className="text-hb-dim">/</span>
            <span className="text-hb-hot truncate max-w-[240px] sm:max-w-[300px]">{zoomLabel}</span>
          </div>
        ) : (
          <nav
            aria-label="Primary workspace navigation"
            className="inline-flex max-w-full overflow-x-auto items-center gap-0.5 rounded-[7px] bg-hb-raise p-[2px]"
          >
            {NAV_TABS.map((tab) => {
              const active = view === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onChangeView(tab.id)}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "h-[26px] rounded-[5px] px-2.5 sm:px-[11px] text-[12px] font-normal transition-colors whitespace-nowrap",
                    active ? "bg-hb-ink text-hb-bg" : "text-hb-dim hover:text-hb-ink"
                  )}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>
        )}
      </div>

      {/* CENTER: Brand Mark + Wide-Tracked Wordmark */}
      <div className="flex items-center justify-center pointer-events-auto order-first md:order-none">
        <button
          type="button"
          onClick={() => {
            if (isMap && isZoomedMap && onResetZoom) onResetZoom();
            else onChangeView("map");
          }}
          className="inline-flex items-center gap-2.5 text-hb-ink hover:text-hb-hot transition-colors"
        >
          <HexLogoMark size={20} />
          <span className="text-[16px] sm:text-[22px] font-normal uppercase tracking-[0.22em] sm:tracking-[0.28em] pl-[0.12em] whitespace-nowrap">
            PHYSICAL AI
          </span>
        </button>
      </div>

      {/* RIGHT: Compact Action Pills */}
      <div className="flex flex-wrap items-center justify-center md:justify-end gap-1.5 sm:gap-2 pointer-events-auto">
        {isMap && isZoomedMap && onResetZoom && (
          <Button variant="secondary" size="sm" onClick={onResetZoom} className="h-[30px] px-3 text-[12px]">
            Back <span className="text-hb-dim hb-mono-half">[Esc]</span>
          </Button>
        )}
        <Button variant="secondary" size="sm" onClick={onOpenSearch} className="h-[30px] px-3 text-[12px]">
          Find <span className="text-hb-dim hb-mono-half">[F]</span>
        </Button>
        <Button variant="secondary" size="sm" onClick={onOpenAdd} className="h-[30px] px-3 text-[12px]">
          + Add
        </Button>
        <Button variant="secondary" size="sm" onClick={onOpenBackup} className="h-[30px] px-3 text-[12px]">
          Backup
        </Button>
      </div>
    </header>
  );
}

export function HexFooter({
  totalItems,
  generatedAt,
  onChangeView,
  onExportJson,
  onExportMd,
}: {
  totalItems: number;
  generatedAt?: string;
  onChangeView: (view: AppView) => void;
  onExportJson: () => void;
  onExportMd: () => void;
}) {
  return (
    <footer className="mt-auto border-t border-hb-line px-5 sm:px-9 pt-5 pb-6 grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-center gap-3 text-[12px] text-hb-dim hb-mono-half">
      <div>
        {totalItems.toLocaleString()} English items · arXiv, HF Daily, OpenAlex &amp; GitHub
        {generatedAt ? ` · ${generatedAt}` : ""}.
      </div>
      <div className="text-hb-ink/80 text-center">
        Physical AI Research Intelligence · Research library · Global coverage
      </div>
      <div className="flex flex-wrap items-center md:justify-end gap-4">
        <button type="button" onClick={() => onChangeView("map")} className="hover:text-hb-ink transition-colors">
          Map
        </button>
        <button type="button" onClick={() => onChangeView("dashboard")} className="hover:text-hb-ink transition-colors">
          Dashboard
        </button>
        <button type="button" onClick={() => onChangeView("browse")} className="hover:text-hb-ink transition-colors">
          Browse
        </button>
        <button type="button" onClick={onExportJson} className="hover:text-hb-ink transition-colors">
          JSON
        </button>
        <button type="button" onClick={onExportMd} className="hover:text-hb-ink transition-colors">
          Digest
        </button>
      </div>
    </footer>
  );
}
