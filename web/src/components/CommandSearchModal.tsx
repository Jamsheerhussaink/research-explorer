import { useEffect, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import { RESEARCH_STREAMS, expandSearchWords, formatDisplayTitle, formatMetricBadge } from "@/lib/research";
import type { ResearchItem } from "@/lib/types";
import { cn } from "@/lib/utils";

interface CommandSearchModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  allItems: ResearchItem[];
  vocab: Map<string, Set<string>>;
  onSelectPaper: (item: ResearchItem) => void;
  onSelectStream: (streamId: string) => void;
  onSearchBrowse: (q: string) => void;
}

const SUGGESTIONS = [
  "Attention Is All You Need",
  "RDT-1B",
  "X-VLA",
  "OpenVLA",
  "π0",
  "Unitree",
  "ETH Zurich",
  "Isaac Lab",
  "Sim-to-Real",
];

type PaletteHit =
  | { kind: "stream"; id: string; title: string; badge: string; sub: string }
  | { kind: "item"; id: string; title: string; badge: string; sub: string; item: ResearchItem };

export function CommandSearchModal({
  open,
  onOpenChange,
  allItems,
  vocab,
  onSelectPaper,
  onSelectStream,
  onSearchBrowse,
}: CommandSearchModalProps) {
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIdx(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const results = useMemo<PaletteHit[]>(() => {
    const trimmed = query.trim();
    if (!trimmed) return [];
    const low = trimmed.toLowerCase();
    const out: PaletteHit[] = [];

    for (const s of RESEARCH_STREAMS) {
      if (`${s.title} ${s.subtitle}`.toLowerCase().includes(low)) {
        out.push({
          kind: "stream",
          id: `stream-${s.id}`,
          title: s.title,
          badge: "Stream",
          sub: s.subtitle,
        });
      }
    }

    const words = expandSearchWords(trimmed, vocab);
    let count = 0;
    for (const it of allItems) {
      const hay = it._blob || `${it.title} ${it.abstract || ""}`.toLowerCase();
      if (words.every((variants) => variants.some((v) => hay.includes(v)))) {
        out.push({
          kind: "item",
          id: it.id,
          title: formatDisplayTitle(it.title),
          badge: (it.domains && it.domains[0]) || "Research",
          sub: `${it.labs?.[0] || it.venue || it.published || ""} · ${formatMetricBadge(it, "popular")}`,
          item: it,
        });
        count++;
        if (count >= 9) break;
      }
    }

    return out.slice(0, 11);
  }, [query, allItems, vocab]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onOpenChange(false);
      } else if (e.key === "ArrowDown" && results.length) {
        e.preventDefault();
        setActiveIdx((i) => (i + 1) % results.length);
      } else if (e.key === "ArrowUp" && results.length) {
        e.preventDefault();
        setActiveIdx((i) => (i - 1 + results.length) % results.length);
      } else if (e.key === "Enter") {
        if (results[activeIdx]) {
          e.preventDefault();
          const hit = results[activeIdx];
          if (hit.kind === "stream") {
            onSelectStream(hit.id.replace("stream-", ""));
          } else {
            onSelectPaper(hit.item);
          }
          onOpenChange(false);
        } else if (query.trim()) {
          e.preventDefault();
          onSearchBrowse(query.trim());
          onOpenChange(false);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, results, activeIdx, query, onOpenChange, onSelectPaper, onSelectStream, onSearchBrowse]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Find research"
      onClick={() => onOpenChange(false)}
      className="fixed inset-0 z-50 flex items-start justify-center bg-[#13120ed6] px-5 pt-[11vh] pb-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[700px] overflow-hidden rounded-[12px] border border-hb-line bg-hb-bg shadow-[0_30px_80px_rgba(0,0,0,0.55)]"
      >
        {/* SEARCH INPUT BAR */}
        <div className="flex items-center gap-3 border-b border-hb-line px-4">
          <Search className="h-4 w-4 text-hb-dim shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIdx(0);
            }}
            placeholder="Search papers, labs, methods, and global streams"
            className="flex-1 bg-transparent py-4 text-[17px] text-hb-ink placeholder:text-hb-dim focus:outline-none"
          />
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="rounded-[5px] bg-hb-raise px-2 py-1 text-[11px] text-hb-dim hover:text-hb-ink hb-mono-half"
          >
            Esc
          </button>
        </div>

        {/* BODY: SUGGESTIONS OR INSTANT HITS */}
        <div className="max-h-[54vh] overflow-y-auto p-4">
          {!query.trim() ? (
            <div className="space-y-3">
              <p className="text-[13px] text-hb-dim leading-relaxed">
                Search every paper or repository by title, author, lab, or method—or jump straight to a focus query:
              </p>
              <div className="flex flex-wrap gap-2">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setQuery(s)}
                    className="rounded-full bg-hb-raise px-3 py-1.5 text-[12.5px] text-hb-ink hover:bg-hb-line transition-colors"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : results.length ? (
            <div className="divide-y divide-hb-line/70">
              {results.map((hit, idx) => (
                <button
                  key={hit.id}
                  type="button"
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() => {
                    if (hit.kind === "stream") {
                      onSelectStream(hit.id.replace("stream-", ""));
                    } else {
                      onSelectPaper(hit.item);
                    }
                    onOpenChange(false);
                  }}
                  className={cn(
                    "flex w-full items-center justify-between gap-3 px-2 py-2.5 text-left transition-colors rounded-[5px]",
                    idx === activeIdx ? "bg-hb-raise" : "hover:bg-hb-raise/60"
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[14px] text-hb-ink">{hit.title}</div>
                    <div className="truncate text-[11.5px] text-hb-dim hb-mono-half mt-0.5">{hit.sub}</div>
                  </div>
                  <span className="shrink-0 rounded-[4px] border border-hb-hot px-1.5 py-0.5 text-[11px] text-hb-hot hb-mono-half">
                    {hit.badge}
                  </span>
                </button>
              ))}
              <div className="pt-2.5">
                <button
                  type="button"
                  onClick={() => {
                    onSearchBrowse(query.trim());
                    onOpenChange(false);
                  }}
                  className="text-[12.5px] text-hb-hot hover:underline"
                >
                  Search all results in Browse for “{query.trim()}” →
                </button>
              </div>
            </div>
          ) : (
            <p className="py-6 text-center text-[13px] text-hb-dim">
              No matching English papers or repositories found for “{query.trim()}”.
            </p>
          )}
        </div>

        {/* MODAL FOOTER BAR */}
        <div className="flex flex-wrap items-center gap-4 border-t border-hb-line px-4 py-2.5 text-[11px] text-hb-dim hb-mono-half">
          <span>
            <kbd className="rounded-[4px] bg-hb-raise px-1.5 py-0.5 text-hb-ink mr-1">↑</kbd>
            <kbd className="rounded-[4px] bg-hb-raise px-1.5 py-0.5 text-hb-ink mr-1">↓</kbd> move
          </span>
          <span>
            <kbd className="rounded-[4px] bg-hb-raise px-1.5 py-0.5 text-hb-ink mr-1">Enter</kbd> open
          </span>
          <span>Typo-tolerant fuzzy match across 850 English works</span>
        </div>
      </div>
    </div>
  );
}
