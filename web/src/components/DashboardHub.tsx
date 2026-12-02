import { ArrowRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DOMAIN_OPTIONS, MONTH_NAMES, formatDisplayTitle, formatMetricBadge, isRecentDate, rankingScores } from "@/lib/research";
import type { MetaData, ResearchItem, UserItemMeta } from "@/lib/types";
import { cn } from "@/lib/utils";

interface DashboardHubProps {
  allItems: ResearchItem[];
  meta: MetaData;
  domain: string;
  view: string;
  year: string;
  month: string;
  yearOptions: Array<[string, number]>;
  monthCounts: Map<string, number>;
  stats: { total: number; rated: number; withCode: number; recent: number };
  getItemMeta: (id: string) => UserItemMeta;
  onDomainChange: (d: string) => void;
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
  view,
  year,
  month,
  yearOptions,
  monthCounts,
  stats,
  getItemMeta,
  onDomainChange,
  onViewChange,
  onYearChange,
  onMonthChange,
  onViewAllRank,
  onSelectItem,
}: DashboardHubProps) {
  const defaultYear = (meta.generated_date || "2026").slice(0, 4);
  const catItems = allItems.filter((it) => !domain || (it.domains || []).includes(domain));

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

  return (
    <section id="dashboard" className="pb-12 scroll-mt-20">
      {/* CLEAN UNDERLINED CATEGORY TABS ABOVE DASHBOARD */}
      <nav
        aria-label="Research categories"
        className="flex flex-wrap items-center justify-center gap-1 sm:gap-5 border-b border-border mb-7"
      >
        <button
          type="button"
          onClick={() => onDomainChange("")}
          className={cn(
            "inline-flex items-center gap-1.5 border-b-2 px-2.5 pb-2.5 pt-1 text-sm transition-colors -mb-px",
            domain === ""
              ? "border-primary font-semibold text-foreground"
              : "border-transparent font-medium text-muted-foreground hover:text-foreground"
          )}
        >
          <span>All</span>
          <span className="font-mono text-[11px] tabular-nums text-muted-foreground">{allItems.length}</span>
        </button>

        {DOMAIN_OPTIONS.map((d) => {
          const active = domain === d;
          return (
            <button
              key={d}
              type="button"
              onClick={() => onDomainChange(d)}
              className={cn(
                "inline-flex items-center gap-1.5 border-b-2 px-2.5 pb-2.5 pt-1 text-sm transition-colors -mb-px",
                active
                  ? "border-primary font-semibold text-foreground"
                  : "border-transparent font-medium text-muted-foreground hover:text-foreground"
              )}
            >
              <span>{d}</span>
              <span className="font-mono text-[11px] tabular-nums text-muted-foreground">{domainCounts.get(d) || 0}</span>
            </button>
          );
        })}
      </nav>

      {/* CLEAN EDITORIAL HEADER + COMPACT SELECTORS */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
            {domain || "Research"} Dashboard
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {stats.total.toLocaleString()} papers &amp; repos · {stats.rated.toLocaleString()} community rated ·{" "}
            {stats.withCode.toLocaleString()} with open code · {stats.recent.toLocaleString()} added this week
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={activeMode === "newest" ? "latest" : activeMode}
            onValueChange={(v) => onViewChange(v === "latest" ? "" : v)}
          >
            <SelectTrigger aria-label="Feed ranking" className="h-9 w-[148px]">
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
            <SelectTrigger aria-label="Filter year" className="h-9 w-[124px]">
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
            <SelectTrigger aria-label="Filter month" className="h-9 w-[148px]">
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

      {/* 3 CLEAN EDITORIAL TOP 10 LEADERBOARDS */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {topCards.map((card) => (
          <Card key={card.title} className="overflow-hidden flex flex-col">
            <div className="flex items-start justify-between gap-2 px-4 py-3 border-b border-border bg-muted/30">
              <div className="min-w-0">
                <h2 className="text-sm font-semibold tracking-tight text-foreground truncate">{card.title}</h2>
                <p className="text-xs text-muted-foreground truncate mt-0.5">{card.sub}</p>
              </div>
              <button
                type="button"
                onClick={() => onViewAllRank(card.mode)}
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline underline-offset-4 shrink-0 whitespace-nowrap pt-0.5"
              >
                View all <ArrowRight className="h-3 w-3" />
              </button>
            </div>

            <div className="divide-y divide-border/60 flex-1">
              {card.list.length ? (
                card.list.map((it, idx) => (
                  <button
                    key={it.id}
                    type="button"
                    onClick={() => onSelectItem(it)}
                    className="group grid w-full grid-cols-[22px_minmax(0,1fr)_auto] items-center gap-2.5 px-4 py-2.5 text-left transition-colors hover:bg-muted/45"
                  >
                    <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                    <span className="text-[13px] font-medium text-foreground group-hover:text-primary truncate">
                      {formatDisplayTitle(it.title)}
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-muted-foreground whitespace-nowrap">
                      {formatMetricBadge(it, card.metricMode)}
                    </span>
                  </button>
                ))
              ) : (
                <p className="py-8 px-4 text-center text-xs text-muted-foreground">
                  No matching items in this selection.
                </p>
              )}
            </div>
          </Card>
        ))}
      </div>
    </section>
  );
}
