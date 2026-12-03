import { useMemo } from "react";
import { RESEARCH_STREAMS, matchesStream } from "@/lib/research";
import type { ResearchItem } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ResearchSurfaceDial } from "@/components/ResearchSurfaceDial";

interface GlobalStreamsProps {
  allItems: ResearchItem[];
  activeStream: string;
  onSelectStream: (streamId: string) => void;
  onFilterLab?: (labQuery: string) => void;
  onSelectItem?: (item: ResearchItem) => void;
}

const TRACKED_LABS = [
  "Unitree",
  "NVIDIA",
  "Physical Intelligence",
  "Stanford",
  "Google DeepMind",
  "Tsinghua",
  "BAAI",
  "ETH Zurich",
  "Shanghai AI Lab",
  "Xiaomi",
  "Oxford",
  "TU Munich",
];

export function GlobalStreams({ allItems, activeStream, onSelectStream, onFilterLab, onSelectItem }: GlobalStreamsProps) {
  const { counts, labCounts } = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of RESEARCH_STREAMS) {
      map.set(s.id, allItems.filter((it) => matchesStream(it, s.id)).length);
    }

    const lMap = new Map<string, number>();
    for (const lab of TRACKED_LABS) {
      const low = lab.toLowerCase();
      lMap.set(
        lab,
        allItems.filter(
          (it) =>
            (it.labs || []).includes(lab) ||
            (it._blob || "").includes(low)
        ).length
      );
    }
    return { counts: map, labCounts: lMap };
  }, [allItems]);

  const regionalStreams = RESEARCH_STREAMS.filter((s) => s.group === "region");
  const policyStreams = RESEARCH_STREAMS.filter((s) => s.group === "policy");
  const frameworkStreams = RESEARCH_STREAMS.filter((s) => s.group === "framework");

  const renderOpenCard = (stream: (typeof RESEARCH_STREAMS)[number]) => {
    const active = activeStream === stream.id;
    const count = counts.get(stream.id) || 0;
    return (
      <button
        key={stream.id}
        type="button"
        onClick={() => onSelectStream(active ? "" : stream.id)}
        className={cn(
          "group border-t pt-4 pb-5 text-left transition-colors grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 items-baseline",
          active ? "border-hb-hot" : "border-hb-line hover:border-hb-dim"
        )}
      >
        <h3
          className={cn(
            "text-[18px] font-normal leading-[1.25] tracking-tight transition-colors",
            active ? "text-hb-hot" : "text-hb-ink group-hover:text-hb-hot"
          )}
        >
          {stream.title}
        </h3>
        <span className="text-[12px] text-hb-hot hb-mono whitespace-nowrap">
          {count} works
        </span>
        <p className="col-span-2 text-[14px] leading-[1.45] text-hb-dim">
          {stream.subtitle}
        </p>
      </button>
    );
  };

  return (
    <section id="streams" className="pb-12">
      <div className="max-w-[700px] mb-7">
        <h2 className="text-[clamp(1.6rem,3vw,2.35rem)] font-normal leading-[1.1] tracking-[-0.012em] text-hb-ink">
          Global coverage &amp; focus areas
        </h2>
        <p className="mt-2.5 text-[16px] leading-[1.6] text-hb-dim">
          Regional research hubs and core technical pillars across China, USA, Europe, Reinforcement Learning, VLA
          foundation models, simulation, and open implementations.
        </p>
      </div>

      {/* HEXBRAIN ANIMATED SVG SPOKE DIAL (_1NKySG) */}
      <ResearchSurfaceDial
        allItems={allItems}
        onFilterLab={onFilterLab}
        onSelectStream={onSelectStream}
        onSelectItem={onSelectItem}
      />

      {/* REGIONAL HUBS — OPEN TOP-BORDER GRID */}
      <div className="flex items-center justify-between gap-4 mb-2">
        <div className="hb-kicker flex-1">Regional research hubs</div>
        {activeStream && (
          <button
            type="button"
            onClick={() => onSelectStream("")}
            className="text-[12px] text-hb-hot underline underline-offset-[3px] hb-mono-half shrink-0"
          >
            Clear active stream
          </button>
        )}
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-x-9 mb-8">
        {regionalStreams.map(renderOpenCard)}
      </div>

      {/* POLICIES & MODELS — SEPARATE SECTION */}
      <div className="hb-kicker mb-2">Policies &amp; foundation models</div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-x-9 mb-8">
        {policyStreams.map(renderOpenCard)}
      </div>

      {/* FRAMEWORKS, SIMULATORS & TOOLKITS — SEPARATE SECTION */}
      <div className="hb-kicker mb-2">Frameworks, simulators &amp; infrastructure</div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-10 mb-10">
        {frameworkStreams.map(renderOpenCard)}
      </div>

      {/* 3-COLUMN DOTTED-LEADER LAB DIRECTORY */}
      <div className="hb-kicker mb-3">Tracked laboratories &amp; ecosystems</div>
      <div className="columns-1 sm:columns-2 lg:columns-3 gap-x-10 text-[15px]">
        {TRACKED_LABS.map((lab) => {
          const cnt = labCounts.get(lab) || 0;
          return (
            <button
              key={lab}
              type="button"
              onClick={() => {
                if (onFilterLab) onFilterLab(lab);
              }}
              className="group flex w-full items-baseline gap-2 py-1.5 text-left break-inside-avoid"
            >
              <span className="text-hb-ink group-hover:text-hb-hot transition-colors">{lab}</span>
              <span className="hb-dotted-leader" />
              <span className="text-[12px] text-hb-dim hb-mono">{cnt}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
