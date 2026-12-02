import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Menu, Moon, Plus, Search, SlidersHorizontal, Sun, X } from "lucide-react";
import { AnalyticsSections } from "@/components/AnalyticsSections";
import { DashboardHub } from "@/components/DashboardHub";
import { GlobalStreams } from "@/components/GlobalStreams";
import { AddItemDialog, BackupDialog } from "@/components/Modals";
import { PaperCard } from "@/components/PaperCard";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import {
  MONTH_NAMES,
  RANK_VIEW_KEYS,
  REGION_OPTIONS,
  RESEARCH_STREAMS,
  STATUS_LABELS,
  buildVocabulary,
  downloadBlob,
  filterAndSortItems,
  getHighlightTerms,
  prepareCorpus,
} from "@/lib/research";
import type { FilterState, MetaData, ResearchItem, SortMode } from "@/lib/types";
import { useUserState } from "@/lib/useUserState";
import { cn } from "@/lib/utils";

const INITIAL_FILTER: FilterState = {
  q: "",
  q2: "",
  q3: "",
  mode: "and",
  domain: "",
  region: "",
  stream: "",
  scope: "",
  kind: "",
  source: "",
  year: "",
  month: "",
  area: "",
  topic: "",
  method: "",
  status: "",
  collection: "",
  link: "",
  author: "",
  tags: [],
  sort: "newest",
  pageSize: 25,
  page: 1,
};

function readInitialQuery(): FilterState {
  const p = new URLSearchParams(window.location.search);
  return {
    q: p.get("q") || "",
    q2: p.get("q2") || "",
    q3: p.get("q3") || "",
    mode: p.get("mode") === "or" ? "or" : "and",
    domain: p.get("domain") || "",
    region: p.get("region") || "",
    stream: p.get("stream") || "",
    scope: p.get("scope") || "",
    kind: p.get("kind") || "",
    source: p.get("source") || "",
    year: p.get("year") || "",
    month: p.get("month") || "",
    area: p.get("area") || "",
    topic: p.get("topic") || "",
    method: p.get("method") || "",
    status: p.get("status") || "",
    collection: p.get("collection") || "",
    link: p.get("link") || "",
    author: p.get("author") || "",
    tags: p.get("tags") ? p.get("tags")!.split("|").filter(Boolean) : [],
    sort: (p.get("sort") as SortMode) || "newest",
    pageSize: Number(p.get("size")) || 25,
    page: Math.max(1, Number(p.get("page")) || 1),
  };
}

export default function App() {
  const [baseItems, setBaseItems] = useState<ResearchItem[]>([]);
  const [meta, setMeta] = useState<MetaData>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [filter, setFilter] = useState<FilterState>(() => readInitialQuery());
  const deferredFilter = useDeferredValue(filter);

  const [isDark, setIsDark] = useState(() => document.documentElement.classList.contains("dark"));
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [showAllTags, setShowAllTags] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());

  const {
    userState,
    getItemMeta,
    updateItemMeta,
    toggleCollectionOnItem,
    createCollection,
    addCustomItem,
    deleteCustomItem,
    importBackup,
    resetUserState,
  } = useUserState(meta.default_collections || []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [itemsRes, metaRes] = await Promise.all([
          fetch("./data/items.json"),
          fetch("./data/meta.json"),
        ]);
        if (!itemsRes.ok) throw new Error(`HTTP ${itemsRes.status}`);
        const [itemsJson, metaJson] = await Promise.all([
          itemsRes.json(),
          metaRes.ok ? metaRes.json() : Promise.resolve({}),
        ]);
        if (active) {
          setBaseItems(Array.isArray(itemsJson) ? itemsJson : []);
          setMeta(metaJson || {});
          setLoading(false);
        }
      } catch (err) {
        if (active) {
          setLoadError(err instanceof Error ? err.message : "Failed to load research data");
          setLoading(false);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Sync URL query params
  useEffect(() => {
    const p = new URLSearchParams();
    if (filter.q) p.set("q", filter.q);
    if (filter.q2) p.set("q2", filter.q2);
    if (filter.q3) p.set("q3", filter.q3);
    if (filter.mode !== "and") p.set("mode", filter.mode);
    if (filter.domain) p.set("domain", filter.domain);
    if (filter.region) p.set("region", filter.region);
    if (filter.stream) p.set("stream", filter.stream);
    if (filter.scope) p.set("scope", filter.scope);
    if (filter.kind) p.set("kind", filter.kind);
    if (filter.source) p.set("source", filter.source);
    if (filter.year) p.set("year", filter.year);
    if (filter.month) p.set("month", filter.month);
    if (filter.area) p.set("area", filter.area);
    if (filter.topic) p.set("topic", filter.topic);
    if (filter.method) p.set("method", filter.method);
    if (filter.status) p.set("status", filter.status);
    if (filter.collection) p.set("collection", filter.collection);
    if (filter.link) p.set("link", filter.link);
    if (filter.author) p.set("author", filter.author);
    if (filter.tags.length) p.set("tags", filter.tags.join("|"));
    if (filter.sort !== "newest") p.set("sort", filter.sort);
    if (filter.pageSize !== 25) p.set("size", String(filter.pageSize));
    if (filter.page > 1) p.set("page", String(filter.page));
    const qs = p.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${qs ? `?${qs}` : ""}${window.location.hash}`);
  }, [filter]);

  const toggleTheme = () => {
    const next = !isDark;
    document.documentElement.classList.toggle("dark", next);
    setIsDark(next);
    try {
      localStorage.setItem("rr-theme", next ? "dark" : "light");
    } catch {}
  };

  const allItems = useMemo(() => prepareCorpus(baseItems, userState, meta), [baseItems, userState, meta]);
  const vocab = useMemo(() => buildVocabulary(allItems), [allItems]);

  const globalStats = useMemo(() => {
    let recent = 0;
    let queue = 0;
    let rated = 0;
    let withCode = 0;
    for (const it of allItems) {
      if (it._isNew) recent++;
      if (it.code) withCode++;
      if ((it.upvotes || 0) > 0) rated++;
      const u = getItemMeta(it.id);
      if (u.status === "to_read" || u.status === "reading") queue++;
    }
    return { total: allItems.length, recent, queue, rated, withCode };
  }, [allItems, getItemMeta]);

  const facets = useMemo(() => {
    const tracks = [...new Set(allItems.flatMap((i) => i.tracks || []))];
    const sources = [...new Set(allItems.flatMap((i) => i.sources || []))];
    const areas = [...new Set(allItems.flatMap((i) => i.areas || []))].sort();
    const methods = [...new Set(allItems.flatMap((i) => i.methods || []))].sort();
    const topicMap = new Map<string, Set<string>>();
    const yearCounts = new Map<string, number>();
    const monthCounts = new Map<string, number>();

    for (const item of allItems) {
      for (const top of item.topics || []) {
        const [a] = top.split(" > ");
        if (!topicMap.has(a)) topicMap.set(a, new Set());
        topicMap.get(a)!.add(top);
      }
      const pub = item.published || "";
      if (/^\d{4}/.test(pub)) {
        const y = pub.slice(0, 4);
        yearCounts.set(y, (yearCounts.get(y) || 0) + 1);
      }
      if (/^\d{4}-\d{2}/.test(pub)) {
        const m = pub.slice(5, 7);
        monthCounts.set(m, (monthCounts.get(m) || 0) + 1);
      }
    }
    const yearOptions = [...yearCounts.entries()].sort((a, b) => b[0].localeCompare(a[0]));
    const topicGroups = [...topicMap.entries()].sort((a, b) => a[0].localeCompare(b[0]));
    return { tracks, sources, areas, methods, yearOptions, monthCounts, topicGroups };
  }, [allItems]);

  const baseForTags = useMemo(
    () => filterAndSortItems(allItems, deferredFilter, getItemMeta, vocab, meta, true),
    [allItems, deferredFilter, getItemMeta, vocab, meta]
  );

  const filteredItems = useMemo(
    () => filterAndSortItems(allItems, deferredFilter, getItemMeta, vocab, meta, false),
    [allItems, deferredFilter, getItemMeta, vocab, meta]
  );

  const tagCloud = useMemo(() => {
    const topicCounts = new Map<string, number>();
    const sourceCounts = new Map<string, number>();
    for (const item of allItems) {
      for (const t of item.tags || []) topicCounts.set(t, 0);
      for (const s of [...(item.sources || []), item.venue].filter(Boolean) as string[]) {
        if (s.length <= 28) sourceCounts.set(s, 0);
      }
    }
    for (const item of baseForTags) {
      for (const t of item.tags || []) topicCounts.set(t, (topicCounts.get(t) || 0) + 1);
      for (const s of [...(item.sources || []), item.venue].filter(Boolean) as string[]) {
        if (s.length <= 28) sourceCounts.set(s, (sourceCounts.get(s) || 0) + 1);
      }
    }
    const topics = [...topicCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 24);
    const sources = [...sourceCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 8);
    return { topics, sources };
  }, [allItems, baseForTags]);

  const scopedItems = useMemo(
    () =>
      allItems.filter((i) => {
        if (filter.domain && !(i.domains || []).includes(filter.domain)) return false;
        if (filter.scope && !(i.tracks || []).includes(filter.scope)) return false;
        return true;
      }),
    [allItems, filter.domain, filter.scope]
  );

  const scopeLabel = [filter.domain, filter.scope].filter(Boolean).join(" · ")
    ? `${[filter.domain, filter.scope].filter(Boolean).join(" · ")} (${scopedItems.length})`
    : `All (${scopedItems.length})`;

  const highlightTerms = useMemo(
    () => getHighlightTerms([filter.q, filter.q2, filter.q3], vocab),
    [filter.q, filter.q2, filter.q3, vocab]
  );

  const defaultYear = (meta.generated_date || "2026").slice(0, 4);
  const totalPages = Math.max(1, Math.ceil(filteredItems.length / filter.pageSize));
  const safePage = Math.min(filter.page, totalPages);
  const pageStart = filteredItems.length === 0 ? 0 : (safePage - 1) * filter.pageSize + 1;
  const pageEnd = Math.min(filteredItems.length, safePage * filter.pageSize);
  const pagedItems = filteredItems.slice((safePage - 1) * filter.pageSize, safePage * filter.pageSize);

  const pageNumbers = useMemo(() => {
    if (totalPages <= 1) return [];
    const out: Array<number | "..."> = [];
    for (let i = 1; i <= totalPages; i++) {
      if (i === 1 || i === totalPages || Math.abs(i - safePage) <= 1) out.push(i);
      else if (out[out.length - 1] !== "...") out.push("...");
    }
    return out;
  }, [totalPages, safePage]);

  const scrollToFeed = () => {
    document.getElementById("search")?.scrollIntoView({ behavior: "smooth" });
  };

  const patchFilter = (patch: Partial<FilterState>) => {
    setFilter((prev) => ({ ...prev, ...patch, page: patch.page ?? 1 }));
  };

  const clearAllFilters = () => {
    setFilter((prev) => ({
      ...INITIAL_FILTER,
      sort: prev.sort,
      pageSize: prev.pageSize,
    }));
  };

  const handleViewChange = (v: string) => {
    setFilter((prev) => ({
      ...prev,
      status: "",
      link: v,
      sort: RANK_VIEW_KEYS.has(v) ? (v as SortMode) : "newest",
      year: v === "yearly_top" && !prev.year ? defaultYear : prev.year,
      page: 1,
    }));
  };

  const exportMarkdownDigest = () => {
    const lines = [
      `# ${meta.site?.title || "Research Radar"} — Study Digest`,
      `Exported: ${new Date().toISOString().slice(0, 10)}`,
      "",
    ];
    const picked = allItems.filter((it) => {
      const u = getItemMeta(it.id);
      return u.starred || u.status || u.notes.trim() || u.collections.length;
    });
    if (!picked.length) {
      lines.push("_No starred items, queue statuses, or study notes yet._");
    } else {
      for (const it of picked) {
        const u = getItemMeta(it.id);
        const badges = [u.starred ? "★ Starred" : "", u.status ? STATUS_LABELS[u.status] : "", ...u.collections].filter(Boolean);
        lines.push(`## ${it.title}`);
        lines.push(`- **URL**: ${it.url || it.code || ""}`);
        if (it.published) lines.push(`- **Date**: ${it.published}`);
        if (badges.length) lines.push(`- **Status / Collections**: ${badges.join(" · ")}`);
        if (u.notes.trim()) lines.push("", u.notes.trim());
        lines.push("");
      }
    }
    downloadBlob("study_digest.md", lines.join("\n"), "text/markdown;charset=utf-8");
  };

  const viewLabels: Record<string, string> = {
    popular: "Most Popular",
    monthly_top: "Monthly Top",
    yearly_top: `Yearly Top (${filter.year || defaultYear})`,
    all_time: "All-Time Best",
    trending: "Monthly Trending",
    rated: "Most Rated",
  };
  const activeStreamObj = RESEARCH_STREAMS.find((s) => s.id === filter.stream);
  const feedHeading = `${filter.domain || activeStreamObj?.title || filter.region || "All Research"} · ${
    viewLabels[filter.link] || (filter.status ? STATUS_LABELS[filter.status] || filter.status : "Latest Feed")
  }`;

  const activeChips: Array<{ key: string; val?: string; label: string }> = [];
  if (filter.q) activeChips.push({ key: "q", label: `Search 1: ${filter.q}` });
  if (filter.q2) activeChips.push({ key: "q2", label: `Search 2: ${filter.q2}` });
  if (filter.q3) activeChips.push({ key: "q3", label: `Search 3: ${filter.q3}` });
  if (filter.domain) activeChips.push({ key: "domain", label: `Category: ${filter.domain}` });
  if (filter.region) activeChips.push({ key: "region", label: `Region: ${filter.region}` });
  if (filter.stream) activeChips.push({ key: "stream", label: `Stream: ${activeStreamObj?.title || filter.stream}` });
  if (filter.scope) activeChips.push({ key: "scope", label: `Track: ${filter.scope}` });
  if (filter.kind) activeChips.push({ key: "kind", label: `Kind: ${filter.kind}` });
  if (filter.source) activeChips.push({ key: "source", label: `Source: ${filter.source}` });
  if (filter.year) activeChips.push({ key: "year", label: `Year: ${filter.year}` });
  if (filter.month) activeChips.push({ key: "month", label: `Month: ${MONTH_NAMES[Number(filter.month) - 1] || filter.month}` });
  if (filter.area) activeChips.push({ key: "area", label: `Area: ${filter.area}` });
  if (filter.topic) activeChips.push({ key: "topic", label: `Subtopic: ${filter.topic.split(" > ").pop()}` });
  if (filter.method) activeChips.push({ key: "method", label: `Method: ${filter.method}` });
  if (filter.status) activeChips.push({ key: "status", label: `Status: ${filter.status === "new" ? "New" : STATUS_LABELS[filter.status] || filter.status}` });
  if (filter.collection) activeChips.push({ key: "collection", label: `Collection: ${filter.collection}` });
  if (filter.link) activeChips.push({ key: "link", label: `View: ${filter.link}` });
  if (filter.author) activeChips.push({ key: "author", label: `Author: ${filter.author}` });
  for (const t of filter.tags) activeChips.push({ key: "tag", val: t, label: `Tag: ${t}` });

  const quickPills = [
    { key: "", label: "Latest", group: "feed" },
    { key: "status:new", label: "New", group: "feed" },
    { key: "link:popular", label: "Most Popular", group: "feed" },
    { key: "link:monthly_top", label: "Monthly Top", group: "feed" },
    { key: "link:yearly_top", label: "Yearly Top", group: "feed" },
    { key: "link:rated", label: "Most Rated", group: "feed" },
    { key: "status:to_read", label: "To Read", group: "study" },
    { key: "status:reading", label: "Reading", group: "study" },
    { key: "status:read", label: "Read", group: "study" },
    { key: "status:implemented", label: "Implemented", group: "study" },
    { key: "link:starred", label: "Starred", group: "study" },
    { key: "link:notes", label: "Notes", group: "study" },
  ];
  const rankLinks = new Set(["monthly_top", "yearly_top", "all_time", "trending", "popular", "rated", "starred", "notes"]);
  const currentQuick = filter.status ? `status:${filter.status}` : rankLinks.has(filter.link) ? `link:${filter.link}` : "";
  const advancedCount = [
    filter.q2,
    filter.q3,
    filter.region,
    filter.stream,
    filter.scope,
    filter.kind,
    filter.source,
    filter.topic,
    filter.method,
    filter.collection,
    filter.link && !rankLinks.has(filter.link) ? filter.link : "",
  ].filter(Boolean).length;
  const advancedOpen = showAdvancedFilters || advancedCount > 0;
  const displayedTopics = showAllTags ? tagCloud.topics : tagCloud.topics.slice(0, 10);
  const displayedSources = showAllTags ? tagCloud.sources : tagCloud.sources.slice(0, 4);

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* STICKY TOPBAR */}
      <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-[1280px] items-center justify-between gap-4 px-4 sm:px-7">
          <div className="flex items-center gap-3 min-w-0">
            <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="Open navigation menu" title="Menu">
                  <Menu className="h-4 w-4" />
                </Button>
              </SheetTrigger>
              <SheetContent>
                <SheetHeader>
                  <SheetTitle>Navigation</SheetTitle>
                </SheetHeader>
                <nav className="mt-5 flex flex-col gap-1">
                  <div className="px-3 pb-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Workspace</div>
                  {[
                    { href: "#dashboard", label: "Dashboard" },
                    { href: "#streams", label: "Global Coverage" },
                    { href: "#search", label: "Explore & Feed" },
                    { href: "#learning", label: "Learning Queue" },
                    { href: "#taxonomy", label: "Taxonomy" },
                  ].map((item) => (
                    <a
                      key={item.href}
                      href={item.href}
                      onClick={() => setDrawerOpen(false)}
                      className="rounded-md px-3 py-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                    >
                      {item.label}
                    </a>
                  ))}
                  <div className="px-3 pt-4 pb-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Analytics</div>
                  {[
                    { href: "#topics", label: "Areas & Methods" },
                    { href: "#timeline", label: "Timeline" },
                    { href: "#authors", label: "Authors & Code" },
                  ].map((item) => (
                    <a
                      key={item.href}
                      href={item.href}
                      onClick={() => setDrawerOpen(false)}
                      className="rounded-md px-3 py-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                    >
                      {item.label}
                    </a>
                  ))}
                </nav>
              </SheetContent>
            </Sheet>

            <a href="#dashboard" className="min-w-0">
              <div className="text-[14.5px] sm:text-[15.5px] font-semibold tracking-tight truncate text-foreground">
                {meta.site?.title || "Physical AI Research Intelligence"}
              </div>
              <div className="hidden sm:block text-[11px] text-muted-foreground truncate">
                {meta.site?.subtitle || "Research library · Global coverage"}
              </div>
            </a>

            <nav className="hidden xl:flex items-center gap-1 ml-4 pl-4 border-l border-border">
              {[
                { href: "#dashboard", label: "Dashboard" },
                { href: "#streams", label: "Global Coverage" },
                { href: "#search", label: "Explore" },
                { href: "#learning", label: "Queue" },
                { href: "#topics", label: "Analytics" },
              ].map((nav) => (
                <a
                  key={nav.href}
                  href={nav.href}
                  className="rounded-md px-2.5 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors"
                >
                  {nav.label}
                </a>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="hidden xl:inline text-xs text-muted-foreground mr-2 tabular-nums">
              {globalStats.total} papers{meta.generated_at ? ` · Updated ${meta.generated_at.slice(0, 10)}` : ""}
            </span>
            <Button variant="outline" size="sm" onClick={() => setAddOpen(true)}>
              <Plus className="h-3.5 w-3.5" /> Add
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setBackupOpen(true)}>
              Backup
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                const out = filteredItems.map(({ _blob, _isNew, ...rest }) => ({
                  ...rest,
                  user_state: getItemMeta(rest.id),
                }));
                downloadBlob("research_radar_filtered.json", JSON.stringify(out, null, 2), "application/json");
              }}
            >
              JSON
            </Button>
            <Button variant="ghost" size="sm" onClick={exportMarkdownDigest}>
              MD
            </Button>
            <Button variant="ghost" size="icon" onClick={toggleTheme} aria-label="Toggle theme" title="Toggle light / dark theme">
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1280px] px-4 sm:px-7 py-7">
        {loading ? (
          <Card className="p-12 text-center text-sm text-muted-foreground">Loading research feed…</Card>
        ) : loadError ? (
          <Card className="p-10 text-center text-sm text-muted-foreground">Could not load feed data: {loadError}</Card>
        ) : (
          <>
            <DashboardHub
              allItems={allItems}
              meta={meta}
              domain={filter.domain}
              view={filter.link}
              year={filter.year}
              month={filter.month}
              yearOptions={facets.yearOptions}
              monthCounts={facets.monthCounts}
              stats={globalStats}
              getItemMeta={getItemMeta}
              onDomainChange={(d) => patchFilter({ domain: d })}
              onViewChange={handleViewChange}
              onYearChange={(y) => patchFilter({ year: y })}
              onMonthChange={(m) => patchFilter({ month: m })}
              onViewAllRank={(mode) => {
                setFilter((prev) => ({
                  ...prev,
                  status: "",
                  link: mode,
                  sort: RANK_VIEW_KEYS.has(mode) ? (mode as SortMode) : "newest",
                  page: 1,
                }));
                scrollToFeed();
              }}
              onSelectItem={(item) => {
                setFilter((prev) => ({
                  ...INITIAL_FILTER,
                  sort: prev.sort,
                  pageSize: prev.pageSize,
                  q: item.title,
                }));
                setExpandedIds((prev) => new Set(prev).add(item.id));
                scrollToFeed();
              }}
            />

            <GlobalStreams
              allItems={allItems}
              activeStream={filter.stream}
              onSelectStream={(streamId) => {
                patchFilter({ stream: streamId });
                if (streamId) scrollToFeed();
              }}
            />

            {/* ONE UNIFIED EXPLORE & FEED FRAME */}
            <section id="search" className="pb-14 scroll-mt-20">
              <div className="flex flex-wrap items-end justify-between gap-4 pb-3 mb-4 border-b border-border">
                <div>
                  <h2 className="text-xl font-semibold tracking-tight">{feedHeading}</h2>
                  <p className="text-xs text-muted-foreground mt-0.5">Search across titles, authors, abstracts, and research methods</p>
                </div>
                <span className="font-mono text-xs tabular-nums text-muted-foreground">{filteredItems.length} results</span>
              </div>

              {/* CLEAN SEGMENTED VIEW & QUEUE BAR */}
              <div className="flex flex-wrap items-center gap-1 mb-3.5">
                {quickPills.map((q, idx) => (
                  <div key={q.key || "latest"} className="contents">
                    {idx === 6 && <span className="mx-1.5 h-4 w-px bg-border hidden sm:inline-block" />}
                    <button
                      type="button"
                      onClick={() => {
                        if (!q.key) {
                          setFilter((prev) => ({
                            ...prev,
                            status: "",
                            link: rankLinks.has(prev.link) ? "" : prev.link,
                            sort: "newest",
                            page: 1,
                          }));
                        } else if (q.key.startsWith("status:")) {
                          patchFilter({ status: q.key.slice(7), link: rankLinks.has(filter.link) ? "" : filter.link });
                        } else {
                          const lk = q.key.slice(5);
                          setFilter((prev) => ({
                            ...prev,
                            status: "",
                            link: lk,
                            sort: RANK_VIEW_KEYS.has(lk) ? (lk as SortMode) : prev.sort,
                            year: lk === "yearly_top" && !prev.year ? defaultYear : prev.year,
                            page: 1,
                          }));
                        }
                      }}
                      className={cn(
                        "rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors",
                        currentQuick === q.key
                          ? "bg-primary text-primary-foreground"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground"
                      )}
                    >
                      {q.label}
                    </button>
                  </div>
                ))}
              </div>

              {/* STREAMLINED SEARCH & FILTER PANEL */}
              <Card className="p-4 mb-4 space-y-3">
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                      type="search"
                      className="pl-9"
                      value={filter.q}
                      onChange={(e) => patchFilter({ q: e.target.value })}
                      placeholder="Search papers, authors, topics, or methods (supports typos)…"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant={advancedOpen ? "secondary" : "outline"}
                      size="default"
                      onClick={() => setShowAdvancedFilters((v) => !v)}
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                      <span>Filters{advancedCount > 0 ? ` (${advancedCount})` : ""}</span>
                    </Button>
                    {activeChips.length > 0 && (
                      <Button variant="ghost" size="default" onClick={clearAllFilters}>
                        Reset
                      </Button>
                    )}
                  </div>
                </div>

                {/* ESSENTIAL 5 FACETS */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                  <Select value={filter.year || "all"} onValueChange={(v) => patchFilter({ year: v === "all" ? "" : v })}>
                    <SelectTrigger><SelectValue placeholder="All years" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All years</SelectItem>
                      {facets.yearOptions.map(([y, cnt]) => (
                        <SelectItem key={y} value={y}>{y} ({cnt})</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Select value={filter.month || "all"} onValueChange={(v) => patchFilter({ month: v === "all" ? "" : v })}>
                    <SelectTrigger><SelectValue placeholder="All months" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All months</SelectItem>
                      {MONTH_NAMES.map((name, idx) => {
                        const code = String(idx + 1).padStart(2, "0");
                        const cnt = facets.monthCounts.get(code) || 0;
                        return (
                          <SelectItem key={code} value={code}>
                            {code} · {name}{cnt ? ` (${cnt})` : ""}
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>

                  <Select value={filter.area || "all"} onValueChange={(v) => patchFilter({ area: v === "all" ? "" : v })}>
                    <SelectTrigger><SelectValue placeholder="All areas" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All areas</SelectItem>
                      {facets.areas.map((a) => <SelectItem key={a} value={a}>{a}</SelectItem>)}
                    </SelectContent>
                  </Select>

                  <Select value={filter.status || "all"} onValueChange={(v) => patchFilter({ status: v === "all" ? "" : v })}>
                    <SelectTrigger><SelectValue placeholder="All statuses" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All statuses</SelectItem>
                      <SelectItem value="new">New (recent)</SelectItem>
                      <SelectItem value="unreviewed">Unreviewed</SelectItem>
                      <SelectItem value="to_read">To Read</SelectItem>
                      <SelectItem value="reading">Reading</SelectItem>
                      <SelectItem value="read">Read</SelectItem>
                      <SelectItem value="implemented">Implemented</SelectItem>
                    </SelectContent>
                  </Select>

                  <Select value={filter.sort} onValueChange={(v) => patchFilter({ sort: v as SortMode })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="newest">Sort: Newest</SelectItem>
                      <SelectItem value="monthly_top">Sort: Monthly Top</SelectItem>
                      <SelectItem value="yearly_top">Sort: Yearly Top</SelectItem>
                      <SelectItem value="all_time">Sort: All-Time Impact</SelectItem>
                      <SelectItem value="trending">Sort: Trending</SelectItem>
                      <SelectItem value="popular">Sort: Most Popular</SelectItem>
                      <SelectItem value="rated">Sort: Most Rated</SelectItem>
                      <SelectItem value="oldest">Sort: Oldest</SelectItem>
                      <SelectItem value="priority">Sort: Priority &amp; Stars</SelectItem>
                      <SelectItem value="title_az">Sort: Title A–Z</SelectItem>
                      <SelectItem value="title_za">Sort: Title Z–A</SelectItem>
                      <SelectItem value="authors_desc">Sort: Author count</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* EXPANDABLE ADVANCED QUERIES & FACETS */}
                {advancedOpen && (
                  <div className="space-y-2.5 pt-2 border-t border-border">
                    <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_92px] gap-2">
                      <Input
                        type="search"
                        value={filter.q2}
                        onChange={(e) => patchFilter({ q2: e.target.value })}
                        placeholder="Additional term 2 (optional)"
                      />
                      <Input
                        type="search"
                        value={filter.q3}
                        onChange={(e) => patchFilter({ q3: e.target.value })}
                        placeholder="Additional term 3 (optional)"
                      />
                      <Select value={filter.mode} onValueChange={(v) => patchFilter({ mode: v as "and" | "or" })}>
                        <SelectTrigger className="font-mono font-medium">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="and">AND</SelectItem>
                          <SelectItem value="or">OR</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                      <Select value={filter.region || "all"} onValueChange={(v) => patchFilter({ region: v === "all" ? "" : v })}>
                        <SelectTrigger><SelectValue placeholder="All regions" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All regions</SelectItem>
                          {REGION_OPTIONS.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}
                        </SelectContent>
                      </Select>

                      <Select value={filter.stream || "all"} onValueChange={(v) => patchFilter({ stream: v === "all" ? "" : v })}>
                        <SelectTrigger><SelectValue placeholder="All focus areas" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All focus areas</SelectItem>
                          {RESEARCH_STREAMS.map((s) => <SelectItem key={s.id} value={s.id}>{s.title}</SelectItem>)}
                        </SelectContent>
                      </Select>

                      <Select value={filter.scope || "all"} onValueChange={(v) => patchFilter({ scope: v === "all" ? "" : v })}>
                        <SelectTrigger><SelectValue placeholder="All tracks" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All tracks ({allItems.length})</SelectItem>
                          {facets.tracks.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                        </SelectContent>
                      </Select>

                      <Select value={filter.kind || "all"} onValueChange={(v) => patchFilter({ kind: v === "all" ? "" : v })}>
                        <SelectTrigger><SelectValue placeholder="All kinds" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All kinds</SelectItem>
                          <SelectItem value="paper">Papers</SelectItem>
                          <SelectItem value="repo">GitHub Repos</SelectItem>
                          <SelectItem value="blog">Blogs &amp; Articles</SelectItem>
                          <SelectItem value="video">Talks &amp; Videos</SelectItem>
                          <SelectItem value="resource">Resources &amp; Docs</SelectItem>
                        </SelectContent>
                      </Select>

                      <Select value={filter.source || "all"} onValueChange={(v) => patchFilter({ source: v === "all" ? "" : v })}>
                        <SelectTrigger><SelectValue placeholder="All sources" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All sources</SelectItem>
                          {facets.sources.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                        </SelectContent>
                      </Select>

                      <Select value={filter.topic || "all"} onValueChange={(v) => patchFilter({ topic: v === "all" ? "" : v })}>
                        <SelectTrigger><SelectValue placeholder="All subtopics" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All subtopics</SelectItem>
                          {facets.topicGroups.map(([a, set]) => (
                            <SelectGroup key={a}>
                              <SelectLabel>{a}</SelectLabel>
                              {[...set].sort().map((full) => (
                                <SelectItem key={full} value={full}>{full.split(" > ")[1] || full}</SelectItem>
                              ))}
                            </SelectGroup>
                          ))}
                        </SelectContent>
                      </Select>

                      <Select value={filter.method || "all"} onValueChange={(v) => patchFilter({ method: v === "all" ? "" : v })}>
                        <SelectTrigger><SelectValue placeholder="All methods" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All methods</SelectItem>
                          {facets.methods.map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}
                        </SelectContent>
                      </Select>

                      <Select value={filter.collection || "all"} onValueChange={(v) => patchFilter({ collection: v === "all" ? "" : v })}>
                        <SelectTrigger><SelectValue placeholder="All collections" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All collections</SelectItem>
                          {userState.collections.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                        </SelectContent>
                      </Select>

                      <Select
                        value={filter.link || "all"}
                        onValueChange={(v) => {
                          const lk = v === "all" ? "" : v;
                          setFilter((prev) => ({
                            ...prev,
                            link: lk,
                            sort: RANK_VIEW_KEYS.has(lk) ? (lk as SortMode) : prev.sort,
                            page: 1,
                          }));
                        }}
                      >
                        <SelectTrigger><SelectValue placeholder="Any view / link" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">Any view / link</SelectItem>
                          <SelectItem value="monthly_top">Monthly Top</SelectItem>
                          <SelectItem value="yearly_top">Yearly Top</SelectItem>
                          <SelectItem value="all_time">All Time</SelectItem>
                          <SelectItem value="trending">Trending</SelectItem>
                          <SelectItem value="popular">Most Popular</SelectItem>
                          <SelectItem value="rated">Most Rated</SelectItem>
                          <SelectItem value="code">Has code repo</SelectItem>
                          <SelectItem value="project">Has project page</SelectItem>
                          <SelectItem value="pdf">Has PDF</SelectItem>
                          <SelectItem value="notes">Has study notes</SelectItem>
                          <SelectItem value="starred">Starred ★</SelectItem>
                        </SelectContent>
                      </Select>

                      <Select value={String(filter.pageSize)} onValueChange={(v) => patchFilter({ pageSize: Number(v) })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="25">25 per page</SelectItem>
                          <SelectItem value="50">50 per page</SelectItem>
                          <SelectItem value="100">100 per page</SelectItem>
                          <SelectItem value="500">500 per page</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                )}

                {/* CONCISE QUICK TAG STRIP */}
                <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-border">
                  {displayedTopics.map(([name, cnt]) => {
                    const active = filter.tags.includes(name);
                    return (
                      <button
                        key={name}
                        type="button"
                        onClick={() =>
                          patchFilter({
                            tags: active ? filter.tags.filter((t) => t !== name) : [...filter.tags, name],
                          })
                        }
                        className={cn(
                          "inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11.5px] transition-colors",
                          active
                            ? "bg-primary text-primary-foreground"
                            : "bg-secondary/80 text-secondary-foreground hover:bg-accent",
                          cnt === 0 && !active && "opacity-40"
                        )}
                      >
                        <span>{name}</span>
                        <span className="font-mono text-[10px] opacity-70">{cnt}</span>
                      </button>
                    );
                  })}
                  {displayedSources.map(([name, cnt]) => {
                    const active = filter.tags.includes(name);
                    return (
                      <button
                        key={name}
                        type="button"
                        onClick={() =>
                          patchFilter({
                            tags: active ? filter.tags.filter((t) => t !== name) : [...filter.tags, name],
                          })
                        }
                        className={cn(
                          "inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11.5px] border transition-colors",
                          active
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-background text-muted-foreground hover:text-foreground hover:border-foreground/30",
                          cnt === 0 && !active && "opacity-40"
                        )}
                      >
                        <span>{name}</span>
                        <span className="font-mono text-[10px] opacity-70">{cnt}</span>
                      </button>
                    );
                  })}
                  {(tagCloud.topics.length > 10 || tagCloud.sources.length > 4) && (
                    <button
                      type="button"
                      onClick={() => setShowAllTags((v) => !v)}
                      className="px-2 py-0.5 text-[11px] font-medium text-primary hover:underline underline-offset-2"
                    >
                      {showAllTags ? "Show fewer" : "+ More tags"}
                    </button>
                  )}
                </div>

                {/* ACTIVE CHIPS */}
                {activeChips.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {activeChips.map((chip) => (
                      <button
                        key={`${chip.key}-${chip.val || ""}`}
                        type="button"
                        onClick={() => {
                          if (chip.key === "tag") {
                            patchFilter({ tags: filter.tags.filter((t) => t !== chip.val) });
                          } else {
                            patchFilter({ [chip.key]: "" } as Partial<FilterState>);
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded bg-primary/10 text-primary px-2 py-0.5 text-xs font-medium hover:bg-primary/20"
                      >
                        <span>{chip.label}</span>
                        <X className="h-3 w-3" />
                      </button>
                    ))}
                  </div>
                )}
              </Card>

              {/* PAGINATION TOP */}
              <div className="flex flex-wrap items-center justify-between gap-3 my-3">
                <span className="font-mono text-xs tabular-nums text-muted-foreground">
                  {pageStart}–{pageEnd} of {filteredItems.length} items
                </span>
                {pageNumbers.length > 0 && (
                  <div className="flex items-center gap-1">
                    <Button
                      variant="outline"
                      size="icon"
                      className="h-7 w-7"
                      disabled={safePage <= 1}
                      onClick={() => {
                        setFilter((prev) => ({ ...prev, page: safePage - 1 }));
                        scrollToFeed();
                      }}
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </Button>
                    {pageNumbers.map((n, idx) =>
                      n === "..." ? (
                        <span key={`el-${idx}`} className="px-1 font-mono text-xs text-muted-foreground">…</span>
                      ) : (
                        <Button
                          key={n}
                          variant={n === safePage ? "default" : "outline"}
                          size="sm"
                          className="h-7 min-w-7 px-2"
                          onClick={() => {
                            setFilter((prev) => ({ ...prev, page: n }));
                            scrollToFeed();
                          }}
                        >
                          {n}
                        </Button>
                      )
                    )}
                    <Button
                      variant="outline"
                      size="icon"
                      className="h-7 w-7"
                      disabled={safePage >= totalPages}
                      onClick={() => {
                        setFilter((prev) => ({ ...prev, page: safePage + 1 }));
                        scrollToFeed();
                      }}
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                )}
              </div>

              {/* CARD LIST */}
              {pagedItems.length ? (
                <div className="space-y-2.5">
                  {pagedItems.map((item, idx) => (
                    <PaperCard
                      key={item.id}
                      item={item}
                      indexNumber={(safePage - 1) * filter.pageSize + idx + 1}
                      userMeta={getItemMeta(item.id)}
                      collections={userState.collections}
                      highlightTerms={highlightTerms}
                      isExpanded={expandedIds.has(item.id)}
                      onToggleExpand={() =>
                        setExpandedIds((prev) => {
                          const next = new Set(prev);
                          if (next.has(item.id)) next.delete(item.id);
                          else next.add(item.id);
                          return next;
                        })
                      }
                      onUpdateMeta={(patch) => updateItemMeta(item.id, patch)}
                      onToggleCollection={(c) => toggleCollectionOnItem(item.id, c)}
                      onFilterAuthor={(author) => {
                        patchFilter({ author });
                        scrollToFeed();
                      }}
                      onFilterTopic={(topic) => patchFilter({ topic })}
                      onToggleTag={(tag) =>
                        patchFilter({
                          tags: filter.tags.includes(tag) ? filter.tags : [...filter.tags, tag],
                        })
                      }
                      onDeleteCustom={item.isCustom ? () => deleteCustomItem(item.id) : undefined}
                    />
                  ))}
                </div>
              ) : (
                <Card className="p-10 text-center border-dashed text-sm text-muted-foreground">
                  No tracked items match your active filters. Try clearing one or broadening your search.
                </Card>
              )}

              {/* PAGINATION BOTTOM */}
              <div className="flex flex-wrap items-center justify-between gap-3 mt-4">
                <span className="font-mono text-xs tabular-nums text-muted-foreground">
                  {pageStart}–{pageEnd} of {filteredItems.length} items
                </span>
                {pageNumbers.length > 0 && (
                  <div className="flex items-center gap-1">
                    <Button
                      variant="outline"
                      size="icon"
                      className="h-7 w-7"
                      disabled={safePage <= 1}
                      onClick={() => {
                        setFilter((prev) => ({ ...prev, page: safePage - 1 }));
                        scrollToFeed();
                      }}
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </Button>
                    {pageNumbers.map((n, idx) =>
                      n === "..." ? (
                        <span key={`el-b-${idx}`} className="px-1 font-mono text-xs text-muted-foreground">…</span>
                      ) : (
                        <Button
                          key={n}
                          variant={n === safePage ? "default" : "outline"}
                          size="sm"
                          className="h-7 min-w-7 px-2"
                          onClick={() => {
                            setFilter((prev) => ({ ...prev, page: n }));
                            scrollToFeed();
                          }}
                        >
                          {n}
                        </Button>
                      )
                    )}
                    <Button
                      variant="outline"
                      size="icon"
                      className="h-7 w-7"
                      disabled={safePage >= totalPages}
                      onClick={() => {
                        setFilter((prev) => ({ ...prev, page: safePage + 1 }));
                        scrollToFeed();
                      }}
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                )}
              </div>
            </section>

            <AnalyticsSections
              allItems={allItems}
              scopedItems={scopedItems}
              scopeLabel={scopeLabel}
              collections={userState.collections}
              activeCollection={filter.collection}
              isDark={isDark}
              getItemMeta={getItemMeta}
              onFilterStatus={(status) => {
                patchFilter({ status });
                scrollToFeed();
              }}
              onFilterCollection={(collection) => {
                patchFilter({ collection });
                scrollToFeed();
              }}
              onCreateCollection={createCollection}
              onFilterArea={(area) => {
                patchFilter({ area });
                scrollToFeed();
              }}
              onFilterTopic={(topic) => {
                patchFilter({ topic });
                scrollToFeed();
              }}
              onFilterMethod={(method) => {
                patchFilter({ method });
                scrollToFeed();
              }}
              onFilterTag={(tag) => {
                patchFilter({ tags: filter.tags.includes(tag) ? filter.tags : [...filter.tags, tag] });
                scrollToFeed();
              }}
              onFilterAuthor={(author) => {
                patchFilter({ author });
                scrollToFeed();
              }}
              onFilterYearMonth={(year, month) => {
                patchFilter({ year, month });
                scrollToFeed();
              }}
              onFilterHeatmap={(area, method) => {
                patchFilter({ area, method });
                scrollToFeed();
              }}
            />
          </>
        )}

        <footer className="pt-6 border-t border-border text-xs text-muted-foreground space-y-1.5">
          <div>
            Sources: arXiv RSS (<code>cs.RO</code>, <code>cs.LG</code>, <code>cs.CV</code>, <code>cs.AI</code>, <code>cs.SY</code>),
            Hugging Face Daily Papers, OpenAlex, GitHub Search, and manual entries. Built with React + shadcn/ui.
          </div>
          <div className="font-mono text-[11px]">
            Generated {meta.generated_at || "locally"} · {allItems.length} tracked items
          </div>
        </footer>
      </main>

      <AddItemDialog open={addOpen} onOpenChange={setAddOpen} onSaveItem={addCustomItem} />
      <BackupDialog
        open={backupOpen}
        onOpenChange={setBackupOpen}
        userState={userState}
        onExportMd={exportMarkdownDigest}
        onImportBackup={importBackup}
        onResetState={resetUserState}
      />
    </div>
  );
}
