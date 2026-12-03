import { ArrowRight } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DOMAIN_OPTIONS, ENTITY_OPTIONS, MONTH_NAMES, formatDisplayTitle, formatMetricBadge, isRecentDate, rankingScores } from "@/lib/research";
import type { MetaData, ResearchItem, UserItemMeta } from "@/lib/types";
import { cn } from "@/lib/utils";

interface DashboardHubProps {
  allItems: ResearchItem[];
  meta: MetaData;
  domain: string;
  entity: string;
  view: string;
  year: string;
  month: string;
  yearOptions: Array<[string, number]>;
  monthCounts: Map<string, number>;
  stats: { total: number; rated: number; withCode: number; recent: number };
  getItemMeta: (id: string) => UserItemMeta;
  onDomainChange: (d: string) => void;
  onEntityChange: (e: string) => void;
  onViewChange: (v: string) => void;
  onYearChange: (y: string) => void;
  onMonthChange: (m: string) => void;
  onViewAllRank: (mode: string) => void;
  onSelectItem: (item: ResearchItem) => void;
}

const VIEW_LABELS: Record<string, string> = {
  newest: "Latest Feed",
  popular: "Most Popular",
  monthly_top: "Monthly Top",
  yearly_top: "Yearly Top",
  rated: "Most Rated",
};

export function DashboardHub({
  allItems,
  meta,
  domain,
  entity,
  view,
  year,
  month,
  yearOptions,
  monthCounts,
  stats,
  getItemMeta,
  onDomainChange,
  onEntityChange,
  onViewChange,
  onYearChange,
  onMonthChange,
  onViewAllRank,
  onSelectItem,
}: DashboardHubProps) {
  const defaultYear = (meta.generated_date || "2026").slice(0, 4);
  const catItems = allItems.filter(
    (it) =>
      (!domain || (it.domains || []).includes(domain)) &&
      (!entity || (it.entity_type || "Research Finding") === entity)
  );

  const activeMode = ["popular", "monthly_top", "yearly_top", "rated"].includes(view) ? view : "newest";
  const dynPool = catItems.filter((it) => {
    if (year && !(it.published || "").startsWith(year)) return false;
    if (month && (it.published || "").slice(5, 7) !== month) return false;
    if (activeMode === "monthly_top" && !year && !month && !isRecentDate(it.published || it.added_at, 31, meta.generated_date)) {
      return false;
    }
    if (activeMode === "yearly_top" && !year && !(it.published || "").startsWith(defaultYear)) {
      return false;
    }
    if (activeMode === "rated" && !((it.upvotes || 0) > 0 || getItemMeta(it.id).starred)) {
      return false;
    }
    return true;
  });

  const dynList = [...dynPool]
    .sort((a, b) => {
      if (activeMode === "newest") {
        return (b.published || "").localeCompare(a.published || "") || (Number(b.upvotes) || 0) - (Number(a.upvotes) || 0);
      }
      const sa = rankingScores(a, getItemMeta(a.id), meta.generated_date)[activeMode as "popular" | "monthly_top" | "yearly_top" | "rated"];
      const sb = rankingScores(b, getItemMeta(b.id), meta.generated_date)[activeMode as "popular" | "monthly_top" | "yearly_top" | "rated"];
      return sb - sa || (b.published || "").localeCompare(a.published || "");
    })
    .slice(0, 10);

  const allTimeRaw = catItems
    .filter((it) => (it.citations || 0) > 0 || (it.stars || 0) >= 50 || (it.upvotes || 0) >= 15 || getItemMeta(it.id).starred)
    .sort(
      (a, b) =>
        rankingScores(b, getItemMeta(b.id), meta.generated_date).all_time -
        rankingScores(a, getItemMeta(a.id), meta.generated_date).all_time
    )
    .slice(0, 10);

  const allTime10 =
    allTimeRaw.length >= 10
      ? allTimeRaw
      : [...catItems]
          .sort(
            (a, b) =>
              rankingScores(b, getItemMeta(b.id), meta.generated_date).all_time -
              rankingScores(a, getItemMeta(a.id), meta.generated_date).all_time
          )
          .slice(0, 10);

  const trendPool = catItems.filter((it) => isRecentDate(it.published || it.added_at, 45, meta.generated_date));
  const monthlyTrending10 = (trendPool.length >= 10 ? trendPool : catItems)
    .sort(
      (a, b) =>
        rankingScores(b, getItemMeta(b.id), meta.generated_date).trending -
        rankingScores(a, getItemMeta(a.id), meta.generated_date).trending
    )
    .slice(0, 10);

  const selPeriod = [
    domain || "All categories",
    year || (activeMode === "yearly_top" ? defaultYear : "All years"),
    month ? MONTH_NAMES[Number(month) - 1] : "",
  ]
    .filter(Boolean)
    .join(" · ");

  const topCards = [
    {
      mode: activeMode === "newest" ? "" : activeMode,
      metricMode: activeMode,
      title: `${VIEW_LABELS[activeMode] || "Latest Feed"} · Top 10`,
      sub: selPeriod,
      list: dynList,
    },
    {
      mode: "all_time",
      metricMode: "all_time",
      title: "All-Time Best · Top 10",
      sub: `${domain || "All categories"} · Highest impact`,
      list: allTime10,
    },
    {
      mode: "trending",
      metricMode: "trending",
      title: "Monthly Trending · Top 10",
      sub: `${domain || "All categories"} · Last 30–45 days`,
      list: monthlyTrending10,
    },
  ];

  const domainCounts = new Map<string, number>();
  for (const d of DOMAIN_OPTIONS) {
    domainCounts.set(d, allItems.filter((it) => (it.domains || []).includes(d)).length);
  }
  const entityCounts = new Map<string, number>();
  for (const et of ENTITY_OPTIONS) {
    entityCounts.set(et, allItems.filter((it) => (it.entity_type || "Research Finding") === et).length);
  }

  return (
    <section id="dashboard" className="pb-12">
      {/* DOMAIN CATEGORY & IDENTITY ("WHAT IT IS") PILL BARS */}
      <div className="space-y-2 mb-7">
        <nav aria-label="Research categories" className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onDomainChange("")}
            className={cn(
              "inline-flex h-7 items-center gap-1.5 rounded-[6px] px-2.5 text-[12px] transition-colors",
              domain === "" ? "bg-hb-ink text-hb-bg" : "bg-hb-raise text-hb-dim hover:text-hb-ink"
            )}
          >
            <span>All categories</span>
            <span className="hb-mono text-[11px] opacity-75">{allItems.length}</span>
          </button>
          {DOMAIN_OPTIONS.map((d) => {
            const active = domain === d;
            return (
              <button
                key={d}
                type="button"
                onClick={() => onDomainChange(d)}
                className={cn(
                  "inline-flex h-7 items-center gap-1.5 rounded-[6px] px-2.5 text-[12px] transition-colors",
                  active ? "bg-hb-ink text-hb-bg" : "bg-hb-raise text-hb-dim hover:text-hb-ink"
                )}
              >
                <span>{d}</span>
                <span className="hb-mono text-[11px] opacity-75">{domainCounts.get(d) || 0}</span>
              </button>
            );
          })}
        </nav>

        <nav aria-label="Artifact identity filter" className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-hb-dim hb-mono-half mr-1">What it is:</span>
          <button
            type="button"
            onClick={() => onEntityChange("")}
            className={cn(
              "inline-flex h-6 items-center gap-1 rounded-[5px] border px-2 text-[11.5px] transition-colors",
              entity === "" ? "border-hb-hot bg-hb-hot text-hb-bg" : "border-hb-line text-hb-dim hover:text-hb-ink"
            )}
          >
            All types
          </button>
          {ENTITY_OPTIONS.map((et) => {
            const active = entity === et;
            return (
              <button
                key={et}
                type="button"
                onClick={() => onEntityChange(active ? "" : et)}
                className={cn(
                  "inline-flex h-6 items-center gap-1.5 rounded-[5px] border px-2 text-[11.5px] transition-colors",
                  active ? "border-hb-hot bg-hb-hot text-hb-bg" : "border-hb-line text-hb-dim hover:text-hb-ink"
                )}
              >
                <span>{et}</span>
                <span className="hb-mono text-[10.5px] opacity-75">{entityCounts.get(et) || 0}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* EDITORIAL H1 + LEDE */}
      <div className="max-w-[700px]">
        <h1 className="text-[clamp(1.75rem,3.6vw,2.75rem)] font-normal leading-[1.08] tracking-[-0.012em] text-hb-ink">
          {domain || "Physical AI & Robotics"} index
        </h1>
        <p className="mt-3 text-[17px] sm:text-[18px] leading-[1.6] text-hb-dim">
          Curated rankings and benchmark trajectories across China, USA, and Europe research labs—updated continuously
          from arXiv, Hugging Face Daily, OpenAlex, and official code releases.
        </p>
      </div>

      {/* SIGNATURE HEXBRAIN FACTS STRIP */}
      <div className="my-7 border-y border-hb-line py-4 flex flex-col lg:flex-row lg:items-end justify-between gap-5">
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-x-10 gap-y-4 hb-mono-half">
          <div className="flex flex-col-reverse gap-0.5 min-w-[6.5rem]">
            <span className="text-[11px] tracking-[0.04em] text-hb-dim">tracked works</span>
            <b className="text-[24px] font-normal leading-[1.15] text-hb-ink hb-mono">
              {stats.total.toLocaleString()}
            </b>
          </div>
          <div className="flex flex-col-reverse gap-0.5 min-w-[6.5rem]">
            <span className="text-[11px] tracking-[0.04em] text-hb-dim">community rated</span>
            <b className="text-[24px] font-normal leading-[1.15] text-hb-ink hb-mono">
              {stats.rated.toLocaleString()}
            </b>
          </div>
          <div className="flex flex-col-reverse gap-0.5 min-w-[6.5rem]">
            <span className="text-[11px] tracking-[0.04em] text-hb-dim">open code</span>
            <b className="text-[24px] font-normal leading-[1.15] text-hb-ink hb-mono">
              {stats.withCode.toLocaleString()}
            </b>
          </div>
          <div className="flex flex-col-reverse gap-0.5 min-w-[6.5rem]">
            <span className="text-[11px] tracking-[0.04em] text-hb-dim">added this week</span>
            <b className="text-[24px] font-normal leading-[1.15] text-hb-hot hb-mono">
              {stats.recent.toLocaleString()}
            </b>
          </div>
        </div>

        {/* RANKING FEED + YEAR + MONTH CONTROLS */}
        <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2">
          <Select
            value={activeMode === "newest" ? "latest" : activeMode}
            onValueChange={(v) => onViewChange(v === "latest" ? "" : v)}
          >
            <SelectTrigger aria-label="Feed ranking" className="h-8 w-full sm:w-[144px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="latest">Latest Feed</SelectItem>
              <SelectItem value="popular">Most Popular</SelectItem>
              <SelectItem value="monthly_top">Monthly Top</SelectItem>
              <SelectItem value="yearly_top">Yearly Top</SelectItem>
              <SelectItem value="rated">Most Rated</SelectItem>
            </SelectContent>
          </Select>

          <Select value={year || "all"} onValueChange={(v) => onYearChange(v === "all" ? "" : v)}>
            <SelectTrigger aria-label="Filter year" className="h-8 w-full sm:w-[122px]">
              <SelectValue placeholder="All years" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All years</SelectItem>
              {yearOptions.map(([y, cnt]) => (
                <SelectItem key={y} value={y}>
                  {y} ({cnt})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={month || "all"} onValueChange={(v) => onMonthChange(v === "all" ? "" : v)}>
            <SelectTrigger aria-label="Filter month" className="h-8 w-full sm:w-[142px]">
              <SelectValue placeholder="All months" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All months</SelectItem>
              {MONTH_NAMES.map((name, idx) => {
                const code = String(idx + 1).padStart(2, "0");
                const cnt = monthCounts.get(code) || 0;
                return (
                  <SelectItem key={code} value={code}>
                    {code} · {name}
                    {cnt ? ` (${cnt})` : ""}
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* 3 ARCHITECTURAL TOP-10 LEADERBOARD COLUMNS */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7 lg:gap-8">
        {topCards.map((card) => (
          <div key={card.title} className="flex flex-col">
            <div className="hb-kicker mb-1.5">
              <span>{card.title}</span>
            </div>
            <div className="flex items-center justify-between gap-2 pb-3 text-[12px] text-hb-dim hb-mono-half">
              <span className="truncate">{card.sub}</span>
              <button
                type="button"
                onClick={() => onViewAllRank(card.mode)}
                className="inline-flex items-center gap-1 text-hb-ink underline decoration-hb-dim underline-offset-[3px] hover:text-hb-hot hover:decoration-hb-hot shrink-0 whitespace-nowrap"
              >
                View all <ArrowRight className="h-3 w-3" />
              </button>
            </div>

            <div className="divide-y divide-hb-row border-t border-hb-line">
              {card.list.length ? (
                card.list.map((it, idx) => (
                  <button
                    key={it.id}
                    type="button"
                    onClick={() => onSelectItem(it)}
                    className="group relative grid w-full grid-cols-[24px_minmax(0,1fr)_auto] items-baseline gap-2.5 py-2.5 text-left transition-colors"
                  >
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -left-3 top-1/2 h-px w-[6px] bg-hb-hot opacity-0 transition-opacity group-hover:opacity-100"
                    />
                    <span className="text-[11px] text-hb-dim hb-mono">
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                    <span className="text-[13.5px] font-normal text-hb-ink group-hover:text-hb-hot truncate transition-colors">
                      <span className="mr-1.5 text-[10px] uppercase tracking-wider text-hb-dim hb-mono">
                        {it.entity_type === "Framework / Tool" ? "[FW]" : it.entity_type === "Policy / Model" ? "[POL]" : "[FND]"}
                      </span>
                      {formatDisplayTitle(it.title)}
                    </span>
                    <span className="text-[11.5px] text-hb-dim hb-mono whitespace-nowrap">
                      {formatMetricBadge(it, card.metricMode)}
                    </span>
                  </button>
                ))
              ) : (
                <p className="py-8 text-center text-[13px] text-hb-dim">
                  No matching items in this selection.
                </p>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
