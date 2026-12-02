import { useMemo, useState, type FormEvent } from "react";
import { MonochromeBarChart, MonochromeStackedTimeline } from "@/components/MonochromeChart";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { ResearchItem, UserItemMeta } from "@/lib/types";
import { cn } from "@/lib/utils";

interface AnalyticsProps {
  allItems: ResearchItem[];
  scopedItems: ResearchItem[];
  scopeLabel: string;
  collections: string[];
  activeCollection: string;
  isDark: boolean;
  getItemMeta: (id: string) => UserItemMeta;
  onFilterStatus: (status: string) => void;
  onFilterCollection: (coll: string) => void;
  onCreateCollection: (name: string) => void;
  onFilterArea: (area: string) => void;
  onFilterTopic: (topic: string) => void;
  onFilterMethod: (method: string) => void;
  onFilterTag: (tag: string) => void;
  onFilterAuthor: (author: string) => void;
  onFilterYearMonth: (year: string, month: string) => void;
  onFilterHeatmap: (area: string, method: string) => void;
}

export function AnalyticsSections({
  allItems,
  scopedItems,
  scopeLabel,
  collections,
  activeCollection,
  isDark,
  getItemMeta,
  onFilterStatus,
  onFilterCollection,
  onCreateCollection,
  onFilterArea,
  onFilterTopic,
  onFilterMethod,
  onFilterTag,
  onFilterAuthor,
  onFilterYearMonth,
  onFilterHeatmap,
}: AnalyticsProps) {
  const [selectedArea, setSelectedArea] = useState<string>("");
  const [newCollection, setNewCollection] = useState("");

  // Learning Progress
  const learningStats = useMemo(() => {
    const counts = { implemented: 0, read: 0, reading: 0, to_read: 0, unreviewed: 0, notes: 0 };
    const collCounts = new Map(collections.map((c) => [c, 0]));
    for (const item of allItems) {
      const u = getItemMeta(item.id);
      if (u.status && u.status in counts) counts[u.status as keyof typeof counts]++;
      else counts.unreviewed++;
      if (u.notes.trim()) counts.notes++;
      for (const c of u.collections) {
        collCounts.set(c, (collCounts.get(c) || 0) + 1);
      }
    }
    return { counts, collCounts };
  }, [allItems, collections, getItemMeta]);

  // Taxonomy & EDA aggregations
  const eda = useMemo(() => {
    const areaMap = new Map<string, { total: number; subs: Map<string, number> }>();
    const subCounts = new Map<string, number>();
    const methodCounts = new Map<string, number>();
    const tagCounts = new Map<string, number>();
    const matrix = new Map<string, number>();
    const monthBuckets = new Map<string, Map<string, number>>();
    const authCounts = new Map<string, number>();
    const authorLens: number[] = [];
    let withCode = 0;
    let withProj = 0;
    const srcTypes = ["arXiv", "HF Daily", "Conference / Index", "GitHub", "Manual"];

    for (const item of scopedItems) {
      for (const top of item.topics || []) {
        const [a, s] = top.split(" > ");
        if (!areaMap.has(a)) areaMap.set(a, { total: 0, subs: new Map() });
        const rec = areaMap.get(a)!;
        rec.total++;
        const sub = s || "General";
        rec.subs.set(sub, (rec.subs.get(sub) || 0) + 1);
        if (!top.endsWith("General")) subCounts.set(top, (subCounts.get(top) || 0) + 1);
      }
      for (const m of item.methods || []) methodCounts.set(m, (methodCounts.get(m) || 0) + 1);
      for (const t of item.tags || []) tagCounts.set(t, (tagCounts.get(t) || 0) + 1);
      for (const a of item.areas || []) {
        for (const m of item.methods || []) {
          const k = `${a}|||${m}`;
          matrix.set(k, (matrix.get(k) || 0) + 1);
        }
      }
      const ym = (item.published || "").slice(0, 7);
      if (/^\d{4}-\d{2}$/.test(ym)) {
        if (!monthBuckets.has(ym)) monthBuckets.set(ym, new Map());
        const b = monthBuckets.get(ym)!;
        const primary = item.sources?.[0] || "Manual";
        const bucketName = srcTypes.includes(primary) ? primary : "Conference / Index";
        b.set(bucketName, (b.get(bucketName) || 0) + 1);
      }
      const len = (item.authors || []).length;
      if (len > 0) authorLens.push(len);
      for (const au of item.authors || []) authCounts.set(au, (authCounts.get(au) || 0) + 1);
      if (item.code) withCode++;
      if (item.project) withProj++;
    }

    const sortedAreas = [...areaMap.entries()].sort((a, b) => b[1].total - a[1].total);
    const activeArea = selectedArea && areaMap.has(selectedArea) ? selectedArea : sortedAreas[0]?.[0] || "";
    const activeSubs = activeArea ? [...areaMap.get(activeArea)!.subs.entries()].sort((a, b) => b[1] - a[1]) : [];
    const maxSubCount = Math.max(1, ...sortedAreas.flatMap(([, r]) => [...r.subs.values()]));

    const topSubs = [...subCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 14);
    const topMethods = [...methodCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12);
    const topTags = [...tagCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 18);

    const hmAreas = sortedAreas.map((x) => x[0]).filter((a) => a !== "Other").slice(0, 6);
    const hmMethods = topMethods.map((x) => x[0]).slice(0, 8);
    let hmMax = 1;
    for (const a of hmAreas) {
      for (const m of hmMethods) {
        hmMax = Math.max(hmMax, matrix.get(`${a}|||${m}`) || 0);
      }
    }

    const months = [...monthBuckets.keys()].sort().slice(-18);
    const timelineDatasets = srcTypes.map((st) => ({
      label: st,
      data: months.map((m) => monthBuckets.get(m)?.get(st) || 0),
    }));

    authorLens.sort((a, b) => a - b);
    const medianAuth = authorLens.length ? authorLens[Math.floor(authorLens.length / 2)] : 0;
    const freqAuth = [...authCounts.entries()].filter(([, c]) => c > 1).sort((a, b) => b[1] - a[1]).slice(0, 14);
    const topAuthors = freqAuth.length ? freqAuth : [...authCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);

    const bins = ["1", "2–3", "4–5", "6–8", "9–12", "13+"];
    const binCounts = [0, 0, 0, 0, 0, 0];
    for (const n of authorLens) {
      if (n === 1) binCounts[0]++;
      else if (n <= 3) binCounts[1]++;
      else if (n <= 5) binCounts[2]++;
      else if (n <= 8) binCounts[3]++;
      else if (n <= 12) binCounts[4]++;
      else binCounts[5]++;
    }

    return {
      sortedAreas,
      activeArea,
      activeSubs,
      maxSubCount,
      topSubs,
      topMethods,
      topTags,
      hmAreas,
      hmMethods,
      hmMax,
      matrix,
      months,
      timelineDatasets,
      medianAuth,
      uniqueAuthors: authCounts.size,
      withCode,
      withProj,
      topAuthors,
      bins,
      binCounts,
    };
  }, [scopedItems, selectedArea]);

  const totalAll = Math.max(1, allItems.length);
  const totalScoped = Math.max(1, scopedItems.length);
  const { counts, collCounts } = learningStats;

  const handleCreateCollection = (e: FormEvent) => {
    e.preventDefault();
    if (!newCollection.trim()) return;
    onCreateCollection(newCollection);
    setNewCollection("");
  };

  return (
    <>
      {/* LEARNING QUEUE */}
      <section id="learning" className="pb-14 scroll-mt-20">
        <div className="flex flex-wrap items-end justify-between gap-4 pb-3 mb-5 border-b border-border">
          <div>
            <div className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">STUDY WORKSPACE</div>
            <h2 className="text-2xl font-bold tracking-tight">Learning Queue &amp; Collections</h2>
          </div>
          <Badge variant="outline">LOCAL + EXPORTABLE</Badge>
        </div>

        <Card className="p-5 mb-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <span className="text-sm font-semibold">Reading Progress</span>
            <span className="font-mono text-xs text-muted-foreground">
              {counts.read + counts.implemented} completed · {counts.reading + counts.to_read} active queue · {counts.notes} with notes
            </span>
          </div>

          <div className="flex h-3 w-full overflow-hidden rounded-full border border-border bg-muted">
            <div className="bg-foreground transition-all" style={{ width: `${(counts.implemented / totalAll) * 100}%` }} title={`Implemented: ${counts.implemented}`} />
            <div className="bg-neutral-500 dark:bg-neutral-300 transition-all" style={{ width: `${(counts.read / totalAll) * 100}%` }} title={`Read: ${counts.read}`} />
            <div className="bg-neutral-400 dark:bg-neutral-500 transition-all" style={{ width: `${(counts.reading / totalAll) * 100}%` }} title={`Reading: ${counts.reading}`} />
            <div className="bg-neutral-300 dark:bg-neutral-700 transition-all" style={{ width: `${(counts.to_read / totalAll) * 100}%` }} title={`To Read: ${counts.to_read}`} />
          </div>

          <div className="flex flex-wrap gap-3 mt-3.5">
            {[
              { key: "implemented", label: "Implemented", count: counts.implemented, dot: "bg-foreground" },
              { key: "read", label: "Read", count: counts.read, dot: "bg-neutral-500 dark:bg-neutral-300" },
              { key: "reading", label: "Reading", count: counts.reading, dot: "bg-neutral-400 dark:bg-neutral-500" },
              { key: "to_read", label: "To Read", count: counts.to_read, dot: "bg-neutral-300 dark:bg-neutral-700" },
              { key: "unreviewed", label: "Unreviewed", count: counts.unreviewed, dot: "bg-muted border border-border" },
            ].map((seg) => (
              <button
                key={seg.key}
                type="button"
                onClick={() => onFilterStatus(seg.key)}
                className="inline-flex items-center gap-2 rounded-full px-2.5 py-1 font-mono text-xs hover:bg-muted transition-colors"
              >
                <span className={cn("h-2.5 w-2.5 rounded-full", seg.dot)} />
                <span>
                  {seg.label} {seg.count}
                </span>
              </button>
            ))}
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3.5">
            <span className="text-sm font-semibold">Collections</span>
            <form onSubmit={handleCreateCollection} className="flex gap-2">
              <Input
                value={newCollection}
                onChange={(e) => setNewCollection(e.target.value)}
                placeholder="New collection name…"
                className="h-7 w-48 rounded-full text-xs"
              />
              <Button type="submit" variant="outline" size="sm">
                + Create
              </Button>
            </form>
          </div>
          <div className="flex flex-wrap gap-2">
            {[...collCounts.entries()].map(([name, cnt]) => (
              <Button
                key={name}
                variant={activeCollection === name ? "default" : "outline"}
                size="sm"
                onClick={() => onFilterCollection(activeCollection === name ? "" : name)}
              >
                <span>{name}</span>
                <span className="opacity-70">{cnt}</span>
              </Button>
            ))}
          </div>
        </Card>
      </section>

      {/* TAXONOMY */}
      <section id="taxonomy" className="pb-14 scroll-mt-20">
        <div className="flex flex-wrap items-end justify-between gap-4 pb-3 mb-5 border-b border-border">
          <div>
            <div className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">KNOWLEDGE MAP</div>
            <h2 className="text-2xl font-bold tracking-tight">Topic Taxonomy</h2>
          </div>
          <Badge variant="outline">AUTO-TAGGED · {scopeLabel}</Badge>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.15fr] gap-4">
          <Card className="p-5">
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-semibold">Area Tree</span>
              <span className="font-mono text-[11px] text-muted-foreground">Click area · click subtopic</span>
            </div>
            <div className="space-y-2">
              {eda.sortedAreas.map(([area, rec]) => {
                const isSel = area === eda.activeArea;
                const subs = [...rec.subs.entries()].sort((a, b) => b[1] - a[1]);
                return (
                  <div key={area} className={cn("rounded-xl border overflow-hidden", isSel ? "border-foreground/40" : "border-border")}>
                    <button
                      type="button"
                      onClick={() => setSelectedArea(area)}
                      className="w-full flex items-center justify-between px-3.5 py-2.5 bg-muted/60 hover:bg-muted text-left text-[13px] font-semibold"
                    >
                      <span>{area}</span>
                      <span className="font-mono text-xs text-muted-foreground">{rec.total}</span>
                    </button>
                    {isSel && (
                      <div className="px-3.5 py-2 space-y-1 border-t border-border">
                        {subs.map(([sub, cnt]) => (
                          <button
                            key={sub}
                            type="button"
                            onClick={() => onFilterTopic(`${area} > ${sub}`)}
                            className="w-full grid grid-cols-[1fr_72px_36px] items-center gap-2 rounded-md px-1 py-1 text-left text-xs hover:bg-muted"
                          >
                            <span className="truncate">{sub}</span>
                            <span className="h-1.5 rounded-full bg-muted overflow-hidden">
                              <span className="block h-full rounded-full bg-foreground" style={{ width: `${Math.round((cnt / eda.maxSubCount) * 100)}%` }} />
                            </span>
                            <span className="text-right font-mono text-[11px] text-muted-foreground">{cnt}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </Card>

          <Card className="p-5">
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-semibold">{eda.activeArea || "Selected Area"}</span>
              {eda.activeArea && (
                <Button variant="link" size="sm" onClick={() => onFilterArea(eda.activeArea)}>
                  Show all →
                </Button>
              )}
            </div>
            <div className="h-[350px] w-full">
              <MonochromeBarChart
                labels={eda.activeSubs.map((x) => x[0])}
                values={eda.activeSubs.map((x) => x[1])}
                isDark={isDark}
                onBarClick={(sub) => onFilterTopic(`${eda.activeArea} > ${sub}`)}
              />
            </div>
          </Card>
        </div>
      </section>

      {/* AREAS & METHODS */}
      <section id="topics" className="pb-14 scroll-mt-20">
        <div className="flex flex-wrap items-end justify-between gap-4 pb-3 mb-5 border-b border-border">
          <div>
            <div className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">TRENDS &amp; METHODS</div>
            <h2 className="text-2xl font-bold tracking-tight">Areas &amp; Methods</h2>
          </div>
          <Badge variant="outline">{scopeLabel}</Badge>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
          <Card className="p-5">
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-semibold">Top Subtopics</span>
              <span className="font-mono text-[11px] text-muted-foreground">Click bar to filter</span>
            </div>
            <div className="h-[350px]">
              <MonochromeBarChart
                labels={eda.topSubs.map((x) => x[0].split(" > ")[1] || x[0])}
                values={eda.topSubs.map((x) => x[1])}
                isDark={isDark}
                onBarClick={(_, i) => onFilterTopic(eda.topSubs[i][0])}
              />
            </div>
          </Card>

          <Card className="p-5">
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-semibold">Methods</span>
              <span className="font-mono text-[11px] text-muted-foreground">Click bar to filter</span>
            </div>
            <div className="h-[350px]">
              <MonochromeBarChart
                labels={eda.topMethods.map((x) => x[0])}
                values={eda.topMethods.map((x) => x[1])}
                isDark={isDark}
                onBarClick={(m) => onFilterMethod(m)}
              />
            </div>
          </Card>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card className="p-5">
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-semibold">Top Tags</span>
              <span className="font-mono text-[11px] text-muted-foreground">Click bar to filter</span>
            </div>
            <div className="h-[350px]">
              <MonochromeBarChart
                labels={eda.topTags.map((x) => x[0])}
                values={eda.topTags.map((x) => x[1])}
                isDark={isDark}
                onBarClick={(t) => onFilterTag(t)}
              />
            </div>
          </Card>

          <Card className="p-5">
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-semibold">Area × Method Matrix</span>
              <span className="font-mono text-[11px] text-muted-foreground">Click cell or header</span>
            </div>
            <div className="overflow-x-auto">
              <div
                className="grid gap-1"
                style={{ gridTemplateColumns: `minmax(125px, 155px) repeat(${eda.hmMethods.length}, minmax(28px, 1fr))` }}
              >
                <div className="font-mono text-[10px] text-muted-foreground p-1">AREA \ METHOD</div>
                {eda.hmMethods.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onFilterHeatmap("", m)}
                    className="font-mono text-[10.5px] text-muted-foreground hover:text-foreground text-left px-0.5 py-1.5 max-h-28 [writing-mode:vertical-rl] rotate-180"
                  >
                    {m}
                  </button>
                ))}
                {eda.hmAreas.map((a) => (
                  <div key={a} className="contents">
                    <button
                      type="button"
                      onClick={() => onFilterHeatmap(a, "")}
                      className="text-left text-[11px] leading-tight pr-2 py-0.5 hover:underline break-words"
                    >
                      {a}
                    </button>
                    {eda.hmMethods.map((m) => {
                      const val = eda.matrix.get(`${a}|||${m}`) || 0;
                      const ratio = val / eda.hmMax;
                      const bg =
                        val === 0
                          ? "transparent"
                          : isDark
                            ? `rgba(255,255,255,${(0.12 + ratio * 0.78).toFixed(2)})`
                            : `rgba(0,0,0,${(0.06 + ratio * 0.84).toFixed(2)})`;
                      const fg = val > 0 && ratio > 0.45 ? (isDark ? "#000000" : "#ffffff") : undefined;
                      return (
                        <button
                          key={`${a}-${m}`}
                          type="button"
                          onClick={() => onFilterHeatmap(a, m)}
                          title={`${a} × ${m}: ${val}`}
                          style={{ background: bg, color: fg }}
                          className="h-8 rounded-md border border-border/60 font-mono text-[11px] tabular-nums flex items-center justify-center hover:border-foreground transition-transform hover:scale-105"
                        >
                          {val || "·"}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </Card>
        </div>
      </section>

      {/* TIMELINE */}
      <section id="timeline" className="pb-14 scroll-mt-20">
        <div className="flex flex-wrap items-end justify-between gap-4 pb-3 mb-5 border-b border-border">
          <div>
            <div className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">CADENCE</div>
            <h2 className="text-2xl font-bold tracking-tight">Publication Timeline</h2>
          </div>
          <Badge variant="outline">{scopeLabel}</Badge>
        </div>
        <Card className="p-5">
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm font-semibold">Monthly Activity by Source</span>
            <span className="font-mono text-[11px] text-muted-foreground">Click any month bar to filter feed</span>
          </div>
          <div className="h-[270px]">
            <MonochromeStackedTimeline
              months={eda.months}
              datasets={eda.timelineDatasets}
              isDark={isDark}
              onMonthClick={(ym) => {
                if (/^\d{4}-\d{2}$/.test(ym)) {
                  onFilterYearMonth(ym.slice(0, 4), ym.slice(5, 7));
                }
              }}
            />
          </div>
        </Card>
      </section>

      {/* AUTHORS & CODE */}
      <section id="authors" className="pb-14 scroll-mt-20">
        <div className="flex flex-wrap items-end justify-between gap-4 pb-3 mb-5 border-b border-border">
          <div>
            <div className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">CONTRIBUTORS &amp; ARTIFACTS</div>
            <h2 className="text-2xl font-bold tracking-tight">Authors &amp; Code Coverage</h2>
          </div>
          <Badge variant="outline">{scopeLabel}</Badge>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 mb-4">
          <Card className="p-4">
            <div className="font-mono text-[10.5px] uppercase tracking-wider text-muted-foreground">MEDIAN AUTHORS</div>
            <div className="mt-1.5 text-2xl font-bold tabular-nums">{eda.medianAuth}</div>
            <div className="text-xs text-muted-foreground mt-1">Per item with authors</div>
          </Card>
          <Card className="p-4">
            <div className="font-mono text-[10.5px] uppercase tracking-wider text-muted-foreground">UNIQUE AUTHORS</div>
            <div className="mt-1.5 text-2xl font-bold tabular-nums">{eda.uniqueAuthors.toLocaleString()}</div>
            <div className="text-xs text-muted-foreground mt-1">Exact string match</div>
          </Card>
          <Card className="p-4">
            <div className="font-mono text-[10.5px] uppercase tracking-wider text-muted-foreground">WITH CODE</div>
            <div className="mt-1.5 text-2xl font-bold tabular-nums">{Math.round((eda.withCode / totalScoped) * 100)}%</div>
            <div className="text-xs text-muted-foreground mt-1">{eda.withCode} items</div>
          </Card>
          <Card className="p-4">
            <div className="font-mono text-[10.5px] uppercase tracking-wider text-muted-foreground">WITH PROJECT PAGE</div>
            <div className="mt-1.5 text-2xl font-bold tabular-nums">{Math.round((eda.withProj / totalScoped) * 100)}%</div>
            <div className="text-xs text-muted-foreground mt-1">{eda.withProj} items</div>
          </Card>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card className="p-5">
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-semibold">Most Frequent Authors</span>
              <span className="font-mono text-[11px] text-muted-foreground">Click bar to filter</span>
            </div>
            <div className="h-[350px]">
              <MonochromeBarChart
                labels={eda.topAuthors.map((x) => x[0])}
                values={eda.topAuthors.map((x) => x[1])}
                isDark={isDark}
                onBarClick={(a) => onFilterAuthor(a)}
              />
            </div>
          </Card>

          <Card className="p-5">
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-semibold">Authors per Item</span>
              <span className="font-mono text-[11px] text-muted-foreground">Distribution across tracked papers</span>
            </div>
            <div className="h-[350px]">
              <MonochromeBarChart
                labels={eda.bins}
                values={eda.binCounts}
                horizontal={false}
                isDark={isDark}
              />
            </div>
          </Card>
        </div>
      </section>
    </>
  );
}
