import { useMemo } from "react";
import { RESEARCH_STREAMS, matchesStream } from "@/lib/research";
import type { ResearchItem } from "@/lib/types";
import { cn } from "@/lib/utils";

interface GlobalStreamsProps {
  allItems: ResearchItem[];
  activeStream: string;
  onSelectStream: (streamId: string) => void;
}

export function GlobalStreams({ allItems, activeStream, onSelectStream }: GlobalStreamsProps) {
  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of RESEARCH_STREAMS) {
      map.set(s.id, allItems.filter((it) => matchesStream(it, s.id)).length);
    }
    return map;
  }, [allItems]);

  const regionalStreams = RESEARCH_STREAMS.filter((s) => s.group === "region");
  const focusStreams = RESEARCH_STREAMS.filter((s) => s.group === "focus");

  const renderCard = (stream: (typeof RESEARCH_STREAMS)[number]) => {
    const active = activeStream === stream.id;
    const count = counts.get(stream.id) || 0;
    return (
      <button
        key={stream.id}
        type="button"
        onClick={() => onSelectStream(active ? "" : stream.id)}
        className={cn(
          "group rounded-lg border px-4 py-3.5 text-left transition-colors flex flex-col justify-between gap-1.5",
          active
            ? "border-primary bg-primary/[0.04]"
            : "border-border bg-card hover:border-foreground/30 hover:bg-muted/30"
        )}
      >
        <div className="flex items-baseline justify-between gap-2">
          <h3 className={cn("text-sm font-semibold tracking-tight", active ? "text-primary" : "text-foreground group-hover:text-primary")}>
            {stream.title}
          </h3>
          <span className="font-mono text-[11px] tabular-nums text-muted-foreground shrink-0">{count}</span>
        </div>
        <p className="text-xs text-muted-foreground leading-relaxed">{stream.subtitle}</p>
      </button>
    );
  };

  return (
    <section id="streams" className="pb-12 scroll-mt-20">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-3 mb-4 border-b border-border">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">Global Coverage &amp; Focus Areas</h2>
          <p className="text-xs text-muted-foreground mt-0.5">Select a regional hub or research track to filter the library</p>
        </div>
        {activeStream && (
          <button
            type="button"
            onClick={() => onSelectStream("")}
            className="text-xs font-medium text-primary hover:underline underline-offset-4"
          >
            Clear selection
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-3">
        {regionalStreams.map(renderCard)}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {focusStreams.map(renderCard)}
      </div>
    </section>
  );
}
