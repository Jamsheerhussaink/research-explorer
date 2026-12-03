import { useMemo, useState, type FormEvent } from "react";
import { MonochromeBarChart, MonochromeStackedTimeline } from "@/components/MonochromeChart";
import { Button } from "@/components/ui/button";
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
  onFilterEntity?: (entity: string) => void;
  onFilterPolicy?: (policy: string) => void;
  onFilterFramework?: (fw: string) => void;
  onFilterTag: (tag: string) => void;
  onFilterAuthor: (author: string) => void;
  onFilterYearMonth: (year: string, month: string) => void;
  onFilterHeatmap: (area: string, method: string) => void;
}

function CombBarList({
  rows,
  onClickRow,
}: {
  rows: Array<{ label: string; count: number; value?: string }>;
  onClickRow: (label: string, idx: number) => void;
}) {
  const maxVal = Math.max(1, ...rows.map((r) => r.count));
  return (
    <div className="space-y-2">
      {rows.map((r, idx) => {
        const pct = Math.max(4, Math.round((r.count / maxVal) * 100));
        return (
          <button
            key={r.label}
            type="button"
            onClick={() => onClickRow(r.value || r.label, idx)}
            className="group grid w-full grid-cols-[minmax(95px,140px)_1fr_auto] sm:grid-cols-[minmax(140px,220px)_1fr_auto] items-center gap-3 sm:gap-4 py-1 text-left transition-colors"
          >
            <span className="truncate text-[13px] sm:text-[13.5px] text-hb-ink group-hover:text-hb-hot transition-colors">
              {r.label}
            </span>
            <span className="hb-comb-track">
              <span
                className="hb-comb-bar"
                style={{ width: `${pct}%`, animationDelay: `${idx * 36}ms` }}
              />
            </span>
            <span className="text-[12px] text-hb-dim group-hover:text-hb-hot hb-mono">
              {r.count.toLocaleString()}
            </span>
          </button>
        );
      })}
    </div>
  );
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
  onFilterEntity,
  onFilterPolicy,
  onFilterFramework,
  onFilterTag,
  onFilterAuthor,
  onFilterYearMonth,
  onFilterHeatmap,
}: AnalyticsProps) {
  const [selectedArea, setSelectedArea] = useState<string>("");
  const [newCollection, setNewCollection] = useState("");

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

  const eda = useMemo(() => {
    const areaMap = new Map<string, { total: number; subs: Map<string, number> }>();
    const subCounts = new Map<string, number>();
    const methodCounts = new Map<string, number>();
    const policyCounts = new Map<string, number>();
    const frameworkCounts = new Map<string, number>();
    const entityCounts = new Map<string, number>();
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
      for (const p of item.policies || []) policyCounts.set(p, (policyCounts.get(p) || 0) + 1);
      for (const fw of item.frameworks || []) frameworkCounts.set(fw, (frameworkCounts.get(fw) || 0) + 1);
      const et = item.entity_type || "Research Finding";
      entityCounts.set(et, (entityCounts.get(et) || 0) + 1);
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
    const topMethods = [...methodCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);
    const topPolicies = [...policyCounts.entries()].sort((a, b) => b[1] - a[1]);
    const topFrameworks = [...frameworkCounts.entries()].sort((a, b) => b[1] - a[1]);
    const sortedEntities = [...entityCounts.entries()].sort((a, b) => b[1] - a[1]);
    const topTags = [...tagCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 14);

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
    const freqAuth = [...authCounts.entries()].filter(([, c]) => c > 1).sort((a, b) => b[1] - a[1]).slice(0, 12);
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
      topPolicies,
      topFrameworks,
      sortedEntities,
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
    <div className="space-y-12 pb-10">
      {/* EDITORIAL H1 */}
      <div className="max-w-[700px]">
        <h1 className="text-[clamp(1.75rem,3.6vw,2.75rem)] font-normal leading-[1.08] tracking-[-0.012em] text-hb-ink">
          Study queue &amp; corpus analytics
        </h1>
        <p className="mt-3 text-[17px] leading-[1.6] text-hb-dim">
          Reading progress, personal collections, topic distributions, and publication cadence across {scopeLabel}. Click
          any bar or matrix cell to inspect matching papers.
        </p>
      </div>

      {/* LEARNING QUEUE */}
      <section id="learning" className="space-y-6">
        <div className="hb-kicker">Learning queue &amp; reading progress</div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 border-t border-hb-line pt-5">
          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
              <span className="text-[15px] text-hb-ink">Reading progress</span>
              <span className="text-[12px] text-hb-dim hb-mono-half">
                {counts.read + counts.implemented} done · {counts.reading + counts.to_read} queued · {counts.notes} notes
              </span>
            </div>

            <div className="flex h-2 w-full overflow-hidden rounded-[2px] bg-hb-raise">
              <div className="bg-hb-hot transition-all" style={{ width: `${(counts.implemented / totalAll) * 100}%` }} />
              <div className="bg-hb-ink transition-all" style={{ width: `${(counts.read / totalAll) * 100}%` }} />
              <div className="bg-hb-dim transition-all" style={{ width: `${(counts.reading / totalAll) * 100}%` }} />
              <div className="bg-hb-leader transition-all" style={{ width: `${(counts.to_read / totalAll) * 100}%` }} />
            </div>

            <div className="flex flex-wrap gap-2 mt-4">
              {[
                { key: "implemented", label: "Implemented", count: counts.implemented, dot: "bg-hb-hot" },
                { key: "read", label: "Read", count: counts.read, dot: "bg-hb-ink" },
                { key: "reading", label: "Reading", count: counts.reading, dot: "bg-hb-dim" },
                { key: "to_read", label: "To Read", count: counts.to_read, dot: "bg-hb-leader" },
                { key: "unreviewed", label: "Unreviewed", count: counts.unreviewed, dot: "bg-hb-line" },
              ].map((seg) => (
                <button
                  key={seg.key}
                  type="button"
                  onClick={() => onFilterStatus(seg.key)}
                  className="inline-flex items-center gap-1.5 rounded-[5px] bg-hb-raise px-2.5 py-1 text-[12px] text-hb-dim hover:text-hb-ink hover:bg-hb-line transition-colors"
                >
                  <span className={cn("h-1.5 w-1.5 rounded-full", seg.dot)} />
                  <span>
                    {seg.label} <span className="hb-mono text-hb-ink ml-0.5">{seg.count}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <span className="text-[15px] text-hb-ink">Collections</span>
              <form onSubmit={handleCreateCollection} className="flex gap-1.5">
                <Input
                  value={newCollection}
                  onChange={(e) => setNewCollection(e.target.value)}
                  placeholder="New collection…"
                  className="h-7 w-40 text-[12px]"
                />
                <Button type="submit" variant="secondary" size="sm">
                  Create
                </Button>
              </form>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[...collCounts.entries()].map(([name, cnt]) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => onFilterCollection(activeCollection === name ? "" : name)}
                  className={cn(
                    "inline-flex h-7 items-center gap-1.5 rounded-[6px] px-2.5 text-[12px] transition-colors",
                    activeCollection === name
                      ? "bg-hb-ink text-hb-bg"
                      : "bg-hb-raise text-hb-dim hover:bg-hb-line hover:text-hb-ink"
                  )}
                >
                  <span>{name}</span>
                  <span className="hb-mono text-[11px] opacity-80">{cnt}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* TOPIC TAXONOMY */}
      <section id="taxonomy" className="space-y-5">
        <div className="hb-kicker">Topic taxonomy · {scopeLabel}</div>

        <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.15fr] gap-8">
          <div className="divide-y divide-hb-line border-y border-hb-line">
            {eda.sortedAreas.map(([area, rec]) => {
              const isSel = area === eda.activeArea;
              const subs = [...rec.subs.entries()].sort((a, b) => b[1] - a[1]);
              return (
                <div key={area}>
                  <button
                    type="button"
                    onClick={() => setSelectedArea(area)}
                    className={cn(
                      "w-full flex items-center justify-between py-2.5 text-left text-[14px] transition-colors",
                      isSel ? "text-hb-hot" : "text-hb-ink hover:text-hb-hot"
                    )}
                  >
                    <span>{area}</span>
                    <span className="text-[12px] text-hb-dim hb-mono">{rec.total}</span>
                  </button>
                  {isSel && (
                    <div className="pb-3 pl-3 space-y-1">
                      {subs.map(([sub, cnt]) => (
                        <button
                          key={sub}
                          type="button"
                          onClick={() => onFilterTopic(`${area} > ${sub}`)}
                          className="group w-full grid grid-cols-[1fr_100px_38px] items-center gap-3 py-1 text-left text-[12.5px]"
                        >
                          <span className="truncate text-hb-dim group-hover:text-hb-ink">{sub}</span>
                          <span className="hb-comb-track">
                            <span
                              className="hb-comb-bar"
                              style={{ width: `${Math.max(6, Math.round((cnt / eda.maxSubCount) * 100))}%` }}
                            />
                          </span>
                          <span className="text-right text-[11.5px] text-hb-dim group-hover:text-hb-hot hb-mono">
                            {cnt}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="border-t border-hb-line pt-4">
            <div className="flex items-center justify-between mb-3">
              <span className="text-[15px] text-hb-ink">{eda.activeArea || "Selected area"}</span>
              {eda.activeArea && (
                <button
                  type="button"
                  onClick={() => onFilterArea(eda.activeArea)}
                  className="text-[12px] text-hb-ink underline decoration-hb-dim underline-offset-[3px] hover:text-hb-hot hb-mono-half"
                >
                  Show all in Browse →
                </button>
              )}
            </div>
            <CombBarList
              rows={eda.activeSubs.map(([label, count]) => ({ label, count }))}
              onClickRow={(sub) => onFilterTopic(`${eda.activeArea} > ${sub}`)}
            />
          </div>
        </div>
      </section>

      {/* AREAS & SEPARATED POLICIES VS FRAMEWORKS + IDENTITY */}
      <section id="topics" className="space-y-8">
        <div>
          <div className="hb-kicker mb-3">What it is · Identity vs Research Findings</div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 border-y border-hb-line py-4">
            {eda.sortedEntities.map(([label, count]) => (
              <button
                key={label}
                type="button"
                onClick={() => onFilterEntity?.(label)}
                className="group flex items-baseline justify-between gap-3 rounded-[6px] border border-hb-line bg-hb-inset px-3.5 py-2.5 text-left hover:border-hb-hot transition-colors"
              >
                <span className="text-[13.5px] text-hb-ink group-hover:text-hb-hot transition-colors">{label}</span>
                <span className="text-[15px] text-hb-hot hb-mono">{count.toLocaleString()}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
          <div>
            <div className="hb-kicker mb-4">Policies &amp; algorithms (separate)</div>
            <CombBarList
              rows={eda.topPolicies.map(([label, count]) => ({ label, count }))}
              onClickRow={(p) => (onFilterPolicy ? onFilterPolicy(p) : onFilterMethod(p))}
            />
          </div>

          <div>
            <div className="hb-kicker mb-4">Frameworks, simulators &amp; SDKs (separate)</div>
            <CombBarList
              rows={eda.topFrameworks.map(([label, count]) => ({ label, count }))}
              onClickRow={(fw) => (onFilterFramework ? onFilterFramework(fw) : onFilterMethod(fw))}
            />
          </div>
        </div>

        <div>
          <div className="hb-kicker mb-4">Research findings · Top subtopics</div>
          <CombBarList
            rows={eda.topSubs.map(([full, count]) => ({
              label: full.split(" > ")[1] || full,
              value: full,
              count,
            }))}
            onClickRow={(full) => onFilterTopic(full)}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
          <div>
            <div className="hb-kicker mb-4">General methods &amp; paradigms</div>
            <CombBarList
              rows={eda.topMethods.map(([label, count]) => ({ label, count }))}
              onClickRow={(m) => onFilterMethod(m)}
            />
          </div>

          <div>
            <div className="hb-kicker mb-4">Frequent tags</div>
            <CombBarList
              rows={eda.topTags.map(([label, count]) => ({ label, count }))}
              onClickRow={(t) => onFilterTag(t)}
            />
          </div>
        </div>

        <div>
          <div className="hb-kicker mb-4">Area × Method co-occurrence matrix</div>
          <div className="overflow-x-auto pb-2">
            <div
              className="grid gap-1 min-w-[520px]"
              style={{ gridTemplateColumns: `minmax(140px, 180px) repeat(${eda.hmMethods.length}, minmax(32px, 1fr))` }}
            >
              <div className="text-[10.5px] text-hb-dim p-1 hb-mono-half">AREA \ METHOD</div>
              {eda.hmMethods.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => onFilterHeatmap("", m)}
                  className="text-[11px] text-hb-dim hover:text-hb-hot text-left px-0.5 py-1.5 max-h-28 [writing-mode:vertical-rl] rotate-180 hb-mono-half"
                >
                  {m}
                </button>
              ))}
              {eda.hmAreas.map((a) => (
                <div key={a} className="contents">
                  <button
                    type="button"
                    onClick={() => onFilterHeatmap(a, "")}
                    className="text-left text-[12px] leading-tight pr-2 py-1 text-hb-ink hover:text-hb-hot break-words"
                  >
                    {a}
                  </button>
                  {eda.hmMethods.map((m) => {
                    const val = eda.matrix.get(`${a}|||${m}`) || 0;
                    const ratio = val / eda.hmMax;
                    const bg =
                      val === 0
                        ? "#0c0c0e"
                        : ratio > 0.45
                          ? `rgba(255, 85, 51, ${(0.28 + ratio * 0.62).toFixed(2)})`
                          : `rgba(242, 242, 244, ${(0.08 + ratio * 0.25).toFixed(2)})`;
                    const fg = val > 0 && ratio > 0.6 ? "#070708" : val === 0 ? "#383842" : "#f2f2f4";
                    return (
                      <button
                        key={`${a}-${m}`}
                        type="button"
                        onClick={() => onFilterHeatmap(a, m)}
                        title={`${a} × ${m}: ${val}`}
                        style={{ background: bg, color: fg }}
                        className="h-8 rounded-[4px] border border-hb-line text-[11px] flex items-center justify-center hover:border-hb-hot transition-colors hb-mono"
                      >
                        {val || "·"}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* TIMELINE */}
      <section id="timeline" className="space-y-4">
        <div className="hb-kicker">Publication cadence · Monthly activity by source</div>
        <div className="h-[260px] pt-2">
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
      </section>

      {/* AUTHORS & CODE COVERAGE */}
      <section id="authors" className="space-y-6">
        <div className="hb-kicker">Contributors &amp; artifact coverage</div>

        <div className="border-y border-hb-line py-4 flex flex-wrap gap-x-12 gap-y-4 hb-mono-half">
          <div className="flex flex-col-reverse gap-0.5 min-w-[6.5rem]">
            <span className="text-[11px] text-hb-dim">median authors</span>
            <b className="text-[24px] font-normal text-hb-ink hb-mono">{eda.medianAuth}</b>
          </div>
          <div className="flex flex-col-reverse gap-0.5 min-w-[6.5rem]">
            <span className="text-[11px] text-hb-dim">unique authors</span>
            <b className="text-[24px] font-normal text-hb-ink hb-mono">{eda.uniqueAuthors.toLocaleString()}</b>
          </div>
          <div className="flex flex-col-reverse gap-0.5 min-w-[6.5rem]">
            <span className="text-[11px] text-hb-dim">with code ({eda.withCode})</span>
            <b className="text-[24px] font-normal text-hb-hot hb-mono">
              {Math.round((eda.withCode / totalScoped) * 100)}%
            </b>
          </div>
          <div className="flex flex-col-reverse gap-0.5 min-w-[6.5rem]">
            <span className="text-[11px] text-hb-dim">project pages ({eda.withProj})</span>
            <b className="text-[24px] font-normal text-hb-ink hb-mono">
              {Math.round((eda.withProj / totalScoped) * 100)}%
            </b>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
          <div>
            <div className="hb-kicker mb-4">Most frequent authors</div>
            <CombBarList
              rows={eda.topAuthors.map(([label, count]) => ({ label, count }))}
              onClickRow={(a) => onFilterAuthor(a)}
            />
          </div>

          <div>
            <div className="hb-kicker mb-4">Team size distribution (authors / paper)</div>
            <div className="h-[290px]">
              <MonochromeBarChart
                labels={eda.bins}
                values={eda.binCounts}
                horizontal={false}
                isDark={isDark}
              />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
