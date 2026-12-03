import { useMemo, useState, type CSSProperties } from "react";
import { ArrowUpRight } from "lucide-react";
import { RESEARCH_STREAMS, formatDisplayTitle, formatMetricBadge, matchesStream } from "@/lib/research";
import type { ResearchItem } from "@/lib/types";
import { cn } from "@/lib/utils";

interface ResearchSurfaceDialProps {
  allItems: ResearchItem[];
  onFilterLab?: (labQuery: string) => void;
  onSelectStream?: (streamId: string) => void;
  onSelectItem?: (item: ResearchItem) => void;
}

const FOCUS_HUBS = [
  { id: "vla", code: "VLA", name: "VLA & Foundation", region: "Core Track", q: "OpenVLA", isStream: true },
  { id: "agentic", code: "AGNT", name: "Agentic AI & Robotics", region: "Core Track", q: "Agentic", isStream: true },
  { id: "rl", code: "RL", name: "RL & Offline RL", region: "Core Track", q: "PPO", isStream: true },
  { id: "sim", code: "SIM", name: "Simulation & Sim-to-Real", region: "Core Track", q: "Isaac Lab", isStream: true },
  { id: "implementations", code: "CODE", name: "Open Implementations", region: "Core Track", q: "GitHub", isStream: true },
  { id: "usa", code: "USA", name: "DeepMind · NVIDIA · π0 · Stanford", region: "USA Research", q: "NVIDIA", isStream: true },
  { id: "china", code: "CHN", name: "Tsinghua · SHAI · BAAI · Unitree", region: "China Research", q: "Tsinghua", isStream: true },
  { id: "europe", code: "EUR", name: "ETH Zurich · TUM · Oxford", region: "Europe Research", q: "ETH Zurich", isStream: true },
];

export function ResearchSurfaceDial({
  allItems,
  onFilterLab,
  onSelectStream,
  onSelectItem,
}: ResearchSurfaceDialProps) {
  const [selectedIdx, setSelectedIdx] = useState<number>(-1);
  const [hoveredIdx, setHoveredIdx] = useState<number>(-1);
  const [rotDeg, setRotDeg] = useState<number>(0);
  const [searchText, setSearchText] = useState<string>("");

  const branches = useMemo(() => {
    const raw = FOCUS_HUBS.map((hub) => {
      const matched = allItems.filter((it) => matchesStream(it, hub.id));
      const sorted = [...matched].sort(
        (a, b) =>
          (b.citations || 0) + (b.upvotes || 0) * 18 + (b.stars || 0) * 0.25 -
          ((a.citations || 0) + (a.upvotes || 0) * 18 + (a.stars || 0) * 0.25)
      );
      return {
        ...hub,
        streamMeta: RESEARCH_STREAMS.find((s) => s.id === hub.id),
        items: sorted,
        count: sorted.length,
        codeCount: sorted.filter((x) => Boolean(x.code)).length,
      };
    });

    const sumSqrt = raw.reduce((acc, r) => acc + Math.sqrt(Math.max(1, r.count)), 0) || 1;
    const maxCnt = Math.max(1, ...raw.map((r) => r.count));
    const widths = raw.map((r) => 360 * (0.42 / raw.length + 0.58 * (Math.sqrt(Math.max(1, r.count)) / sumSqrt)));

    let cursor = -90;
    return raw.map((b, i) => {
      const w = widths[i];
      const mid = cursor + w / 2;
      cursor += w;
      const lines = Math.max(5, Math.min(44, Math.round((w - 2) / 1.4)));
      const len = 34 + 98 * Math.sqrt(b.count / maxCnt);
      return { ...b, mid, w, lines, len };
    });
  }, [allItems]);

  const activeIdx = hoveredIdx >= 0 ? hoveredIdx : selectedIdx;
  const activeBranch = activeIdx >= 0 ? branches[activeIdx] : null;
  const sideBranch = selectedIdx >= 0 ? branches[selectedIdx] : null;

  const selectSpoke = (idx: number) => {
    if (idx < 0 || selectedIdx === idx) {
      setSelectedIdx(-1);
      return;
    }
    setSelectedIdx(idx);
    const mid = branches[idx].mid;
    setRotDeg((prev) => prev + ((((180 - mid - prev) % 360) + 540) % 360 - 180));
  };

  const displayedItems = useMemo(() => {
    const base = sideBranch ? sideBranch.items : allItems;
    const low = searchText.trim().toLowerCase();
    const pool = low
      ? base.filter((it) => (it._blob || `${it.title} ${it.abstract || ""}`.toLowerCase()).includes(low))
      : base;
    return [...pool]
      .sort(
        (a, b) =>
          (b.citations || 0) + (b.upvotes || 0) * 18 + (b.stars || 0) * 0.25 -
          ((a.citations || 0) + (a.upvotes || 0) * 18 + (a.stars || 0) * 0.25)
      )
      .slice(0, 14);
  }, [sideBranch, allItems, searchText]);

  return (
    <div className="mb-10 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-8 items-start border-y border-hb-line py-7">
      {/* LEFT: INTERACTIVE HEXBRAIN SVG SPOKE DIAL (_1NKySG) */}
      <div className="flex flex-col items-center">
        <div className="relative w-full max-w-[560px] aspect-square">
          <svg
            viewBox="-380 -380 760 760"
            className="h-full w-full overflow-visible select-none"
            aria-label="Global research tracks and regional coverage spoke dial"
          >
            {/* Outer dashed Vernier bezel & inner hub boundary */}
            <circle
              r="262"
              fill="none"
              stroke="#25252c"
              strokeWidth="1"
              strokeDasharray="2 7"
            />
            <circle
              r="114"
              fill="none"
              stroke="#25252c"
              strokeWidth="1"
            />

            {/* Smoothly rotating vernier spoke wheel */}
            <g className="hb-dial-turn" style={{ transform: `rotate(${rotDeg}deg)` }}>
              {branches.map((b, i) => {
                const isOn = i === activeIdx;
                const isDim = activeIdx >= 0 && !isOn;
                const onLeft = Math.cos(((b.mid + rotDeg) * Math.PI) / 180) < 0;
                const styleVars = { "--i": i } as CSSProperties;

                return (
                  <g
                    key={b.id}
                    transform={`rotate(${b.mid})`}
                    style={styleVars}
                    role="button"
                    tabIndex={0}
                    aria-label={`${b.name} (${b.count} items)`}
                    onMouseEnter={() => setHoveredIdx(i)}
                    onMouseLeave={() => setHoveredIdx(-1)}
                    onClick={() => selectSpoke(i)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        selectSpoke(i);
                      }
                    }}
                    className={cn(
                      "hb-dial-spoke",
                      isOn && "is-on",
                      isDim && "is-dim"
                    )}
                  >
                    <path d="M0 0 C 43.2 0 52.8 0 96 0" pathLength={1} className="hb-dial-link" />
                    <circle r="1.9" className="hb-dial-signal" />
                    {Array.from({ length: b.lines }, (_, li) => {
                      const aOff = (li - (b.lines - 1) / 2) * 1.25;
                      return (
                        <line
                          key={li}
                          x1={122}
                          y1={0}
                          x2={122 + b.len}
                          y2={0}
                          transform={`rotate(${aOff})`}
                          pathLength={1}
                          className="hb-dial-line"
                        />
                      );
                    })}
                    <circle
                      cx={96}
                      r={isOn ? 6.5 : 4.2}
                      fill="#070708"
                      stroke="#f2f2f4"
                      strokeWidth="1.2"
                      className="hb-dial-node transition-all duration-200"
                    />
                    <path
                      d={`M118 0 L${122 + b.len + 18} 0`}
                      fill="none"
                      stroke="transparent"
                      style={{
                        strokeWidth: Math.max(16, (b.w / 360) * 2 * Math.PI * (122 + b.len / 2)),
                      }}
                    />
                    <text
                      x={270}
                      y={0}
                      transform={onLeft ? "rotate(180 270 0)" : undefined}
                      textAnchor={onLeft ? "end" : "start"}
                      dominantBaseline="central"
                      fill="#f2f2f4"
                      fontSize="12.5"
                      className="hb-dial-label transition-opacity duration-200"
                    >
                      {b.code} · {b.count}
                    </text>
                  </g>
                );
              })}
            </g>

            {/* Interactive Center Hub Reset */}
            <g className="cursor-pointer" onClick={() => setSelectedIdx(-1)}>
              <circle
                r="48"
                fill="#070708"
                stroke={selectedIdx >= 0 ? "#ff5533" : "#383842"}
                strokeWidth="1.2"
                className="transition-colors"
              />
              <circle
                r="31"
                fill="#0c0c0e"
                stroke="#25252c"
                strokeWidth="1"
              />
              <text
                x="0"
                y="-5"
                textAnchor="middle"
                dominantBaseline="central"
                fill={activeBranch ? "#ff5533" : "#f2f2f4"}
                fontSize="13"
                className="hb-mono"
              >
                {activeBranch ? activeBranch.code : "GLOBAL"}
              </text>
              <text
                x="0"
                y="12"
                textAnchor="middle"
                dominantBaseline="central"
                fill="#8b8b96"
                fontSize="9.5"
                className="hb-mono"
              >
                {activeBranch ? `${activeBranch.count} items` : `${allItems.length} works`}
              </text>
            </g>
          </svg>
        </div>

        {/* Readout caption beneath dial */}
        <p className="mt-1 text-center text-[12px] text-hb-dim hb-mono-half">
          {activeBranch ? (
            <>
              <span className="text-hb-ink">{activeBranch.name}</span> ·{" "}
              <span className="text-hb-hot">{activeBranch.codeCount} with open code</span> · Click spoke again or center hub to reset
            </>
          ) : (
            "Hover or click any spoke to rotate it into focus and filter tracked papers."
          )}
        </p>
      </div>

      {/* RIGHT: FILTERABLE TRACK / SPOKE FEED INSPECTOR */}
      <div className="min-w-0">
        <div className="flex items-baseline justify-between gap-2 pb-3 border-b border-hb-line">
          <div>
            <div className="text-[11px] uppercase tracking-[0.07em] text-hb-hot hb-mono-half">
              {sideBranch ? sideBranch.region : "All Streams & Regions"}
            </div>
            <h3 className="text-[19px] font-normal text-hb-ink leading-snug">
              {sideBranch ? sideBranch.streamMeta?.title || sideBranch.name : "Highlighted global releases"}
            </h3>
          </div>
          {sideBranch && onSelectStream && (
            <button
              type="button"
              onClick={() => onSelectStream(sideBranch.id)}
              className="inline-flex items-center gap-1 text-[11.5px] text-hb-ink underline decoration-hb-dim underline-offset-[3px] hover:text-hb-hot shrink-0 hb-mono-half"
            >
              Open stream <ArrowUpRight className="h-3 w-3" />
            </button>
          )}
        </div>

        <input
          id="dial-spoke-filter"
          name="dial-spoke-filter"
          type="text"
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
          placeholder="Filter items in selected spoke…"
          aria-label="Filter items in selected spoke"
          className="mt-3 mb-2 h-8 w-full rounded-[6px] border border-hb-line bg-hb-field px-3 text-[12.5px] text-hb-ink placeholder:text-hb-dim focus:border-hb-hot focus:outline-none"
        />

        <div className="divide-y divide-hb-row border-t border-hb-line max-h-[380px] overflow-y-auto pr-1">
          {displayedItems.length ? (
            displayedItems.map((it) => (
              <button
                key={it.id}
                type="button"
                onClick={() => {
                  if (onSelectItem) onSelectItem(it);
                  else if (onFilterLab) onFilterLab(it.title);
                }}
                className="group flex w-full items-baseline justify-between gap-3 py-2.5 text-left transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-[13px] text-hb-ink group-hover:text-hb-hot truncate transition-colors">
                    {formatDisplayTitle(it.title)}
                  </div>
                  <div className="text-[11px] text-hb-dim hb-mono-half truncate">
                    {it.labs?.[0] || it.regions?.[0] || it.published || "arXiv"}
                  </div>
                </div>
                <span className="shrink-0 text-[11.5px] text-hb-dim group-hover:text-hb-hot hb-mono">
                  {formatMetricBadge(it, "popular")}
                </span>
              </button>
            ))
          ) : (
            <p className="py-8 text-center text-[12.5px] text-hb-dim">
              No matching works in this spoke.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
