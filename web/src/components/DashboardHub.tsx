import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DOMAIN_OPTIONS, MONTH_NAMES, formatMetricBadge, isRecentDate, rankingScores } from "@/lib/research";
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
  newest: "Filtered Selection",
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
      featured: true,
      title: `${VIEW_LABELS[activeMode] || "Filtered Selection"} · Top 10`,
      sub: selPeriod,
      list: dynList,
    },
    {
      mode: "all_time",
      metricMode: "all_time",
      featured: false,
      title: "All-Time Best · Top 10",
      sub: `${domain || "All categories"} · Citations & landmarks`,
      list: allTime10,
    },
    {
      mode: "trending",
      metricMode: "trending",
      featured: false,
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
    <section id="dashboard" className="pb-10 scroll-mt-20">
      {/* TOP CATEGORY PILLS */}
      <div className="flex flex-wrap items-center justify-center gap-2 mb-7" aria-label="Research categories">
        <Button
          variant={domain === "" ? "default" : "outline"}
          className="h-9 px-4 font-semibold"
          onClick={() => onDomainChange("")}
        >
          <span>All</span>
          <span className="font-mono text-[11px] opacity-75">{allItems.length}</span>
        </Button>
        {DOMAIN_OPTIONS.map((d) => (
          <Button
            key={d}
            variant={domain === d ? "default" : "outline"}
            className="h-9 px-4 font-semibold"
            onClick={() => onDomainChange(d)}
          >
            <span>{d}</span>
            <span className="font-mono text-[11px] opacity-75">{domainCounts.get(d) || 0}</span>
          </Button>
        ))}
      </div>

      {/* CENTERED DASHBOARD HUB */}
      <Card className="p-6 sm:p-7">
        <div className="flex flex-col items-center text-center">
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">Dashboard</h1>
          <p className="mt-2 text-xs sm:text-sm text-muted-foreground font-mono">
            {stats.total} tracked · {stats.rated} rated · {stats.withCode} with open code · {stats.recent} new this week
          </p>

          {/* FEED DROPDOWN + YEAR & MONTH PICKERS */}
          <div className="mt-5 mb-6 flex flex-wrap items-center justify-center gap-2.5">
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-muted/60 pl-3.5 pr-1.5 py-1">
              <span className="text-[10.5px] font-mono uppercase tracking-wider text-muted-foreground">Feed</span>
              <Select
                value={activeMode === "newest" ? "latest" : activeMode}
                onValueChange={(v) => onViewChange(v === "latest" ? "" : v)}
              >
                <SelectTrigger className="h-7 w-[148px] rounded-full border-0 bg-primary text-primary-foreground hover:bg-primary/90 font-semibold text-xs">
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
            </div>

            <Select value={year || "all"} onValueChange={(v) => onYearChange(v === "all" ? "" : v)}>
              <SelectTrigger className="h-9 w-[132px] rounded-full font-mono text-xs">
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
              <SelectTrigger className="h-9 w-[160px] rounded-full font-mono text-xs">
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

        {/* 3 TOP 10 LISTS */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {topCards.map((card) => (
            <div
              key={card.title}
              className={cn(
                "rounded-xl border border-border/80 bg-muted/40 p-4 flex flex-col gap-2.5",
                card.featured && "md:col-span-2 xl:col-span-1"
              )}
            >
              <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-border/70">
                <div className="min-w-0">
                  <h2 className="text-sm font-bold tracking-tight truncate">{card.title}</h2>
                  <p className="text-[11px] font-mono text-muted-foreground truncate mt-0.5">{card.sub}</p>
                </div>
                <Button
                  variant="link"
                  size="sm"
                  className="h-auto p-0 shrink-0 whitespace-nowrap"
                  onClick={() => onViewAllRank(card.mode)}
                >
                  View all <ArrowRight className="h-3 w-3" />
                </Button>
              </div>

              <div className="flex flex-col gap-1.5">
                {card.list.length ? (
                  card.list.map((it, idx) => (
                    <button
                      key={it.id}
                      type="button"
                      onClick={() => onSelectItem(it)}
                      className="grid grid-cols-[22px_minmax(0,1fr)_auto] items-center gap-2 rounded-lg border border-transparent bg-background px-2.5 py-1.5 text-left transition-colors hover:border-border hover:bg-accent"
                    >
                      <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                        {String(idx + 1).padStart(2, "0")}
                      </span>
                      <span className="text-xs font-medium truncate">{it.title}</span>
                      <span className="rounded-full border border-border/80 bg-muted/70 px-2 py-0.5 font-mono text-[10px] tabular-nums whitespace-nowrap">
                        {formatMetricBadge(it, card.metricMode)}
                      </span>
                    </button>
                  ))
                ) : (
                  <p className="py-4 text-center text-xs text-muted-foreground">
                    No matching items in this slice.
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      </Card>
    </section>
  );
}
