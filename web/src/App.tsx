import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Search, SlidersHorizontal, X } from "lucide-react";
import { AnalyticsSections } from "@/components/AnalyticsSections";
import { CommandSearchModal } from "@/components/CommandSearchModal";
import { DashboardHub } from "@/components/DashboardHub";
import { GlobalStreams } from "@/components/GlobalStreams";
import {
  CornerCrosshairs,
  HexFooter,
  HexHeader,
  RotatingDial,
  type AppView,
} from "@/components/HexChrome";
import { AddItemDialog, BackupDialog } from "@/components/Modals";
import { PaperCard } from "@/components/PaperCard";
import { RadialResearchMap, type MapLens } from "@/components/RadialResearchMap";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  DOMAIN_OPTIONS,
  ENTITY_OPTIONS,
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
  entity: "",
  policy: "",
  framework: "",
  status: "",
  collection: "",
  link: "",
  author: "",
  tags: [],
  sort: "newest",
  pageSize: 25,
  page: 1,
};

function readInitialView(): AppView {
  const p = new URLSearchParams(window.location.search);
  const v = (p.get("view") || "").toLowerCase();
  if (v === "dashboard" || v === "browse" || v === "global" || v === "queue" || v === "map") {
    return v;
  }
  // If user arrives with active search/filter query params, open Browse directly
  if (p.get("q") || p.get("domain") || p.get("stream") || p.get("region") || p.get("entity") || p.get("policy") || p.get("framework") || p.get("link")) {
    return "browse";
  }
  return "map";
}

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
    entity: p.get("entity") || "",
    policy: p.get("policy") || "",
    framework: p.get("framework") || "",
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

  const [view, setView] = useState<AppView>(() => readInitialView());
  const [mapLens, setMapLens] = useState<MapLens>("topics");
  const [selectedClusterId, setSelectedClusterId] = useState<string | null>(null);

  const [filter, setFilter] = useState<FilterState>(() => readInitialQuery());
  const deferredFilter = useDeferredValue(filter);

  const [commandOpen, setCommandOpen] = useState(false);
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

  // Global [F], Cmd/Ctrl+K and [Esc] keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((o) => !o);
        return;
      }
      if (!inInput && !e.metaKey && !e.ctrlKey && !e.altKey && e.key.toLowerCase() === "f") {
        e.preventDefault();
        setCommandOpen(true);
        return;
      }
      if (e.key === "Escape" && !commandOpen && !addOpen && !backupOpen && view === "map" && selectedClusterId) {
        e.preventDefault();
        setSelectedClusterId(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [commandOpen, addOpen, backupOpen, view, selectedClusterId]);

  // Sync URL query params
  useEffect(() => {
    const p = new URLSearchParams();
    if (view !== "map") p.set("view", view);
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
    if (filter.entity) p.set("entity", filter.entity);
    if (filter.policy) p.set("policy", filter.policy);
    if (filter.framework) p.set("framework", filter.framework);
    if (filter.status) p.set("status", filter.status);
    if (filter.collection) p.set("collection", filter.collection);
    if (filter.link) p.set("link", filter.link);
    if (filter.author) p.set("author", filter.author);
    if (filter.tags.length) p.set("tags", filter.tags.join("|"));
    if (filter.sort !== "newest") p.set("sort", filter.sort);
    if (filter.pageSize !== 25) p.set("size", String(filter.pageSize));
    if (filter.page > 1) p.set("page", String(filter.page));
    const qs = p.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${qs ? `?${qs}` : ""}`);
  }, [filter, view]);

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
    const policies = [...new Set(allItems.flatMap((i) => i.policies || []))].sort();
    const frameworks = [...new Set(allItems.flatMap((i) => i.frameworks || []))].sort();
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
    return { tracks, sources, areas, methods, policies, frameworks, yearOptions, monthCounts, topicGroups };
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

  const navigateView = (nextView: AppView) => {
    setView(nextView);
    window.scrollTo({ top: 0, behavior: "smooth" });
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

  const exportJson = () => {
    const out = filteredItems.map(({ _blob, _isNew, ...rest }) => ({
      ...rest,
      user_state: getItemMeta(rest.id),
    }));
    downloadBlob("physical_ai_research.json", JSON.stringify(out, null, 2), "application/json");
  };

  const exportMarkdownDigest = () => {
    const lines = [
      `# ${meta.site?.title || "Physical AI Research Intelligence"} — Study Digest`,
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
  const feedHeading = `${filter.domain || activeStreamObj?.title || filter.region || "Browse"} ${
    viewLabels[filter.link] || (filter.status ? STATUS_LABELS[filter.status] || filter.status : "research index")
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
  if (filter.entity) activeChips.push({ key: "entity", label: `What it is: ${filter.entity}` });
  if (filter.policy) activeChips.push({ key: "policy", label: `Policy: ${filter.policy}` });
  if (filter.framework) activeChips.push({ key: "framework", label: `Framework: ${filter.framework}` });
  if (filter.status) activeChips.push({ key: "status", label: `Status: ${filter.status === "new" ? "New" : STATUS_LABELS[filter.status] || filter.status}` });
  if (filter.collection) activeChips.push({ key: "collection", label: `Collection: ${filter.collection}` });
  if (filter.link) activeChips.push({ key: "link", label: `View: ${filter.link}` });
  if (filter.author) activeChips.push({ key: "author", label: `Author: ${filter.author}` });
  for (const t of filter.tags) activeChips.push({ key: "tag", val: t, label: `Tag: ${t}` });

  const quickPills = [
    { key: "", label: "Latest" },
    { key: "status:new", label: "New" },
    { key: "link:popular", label: "Most Popular" },
    { key: "link:monthly_top", label: "Monthly Top" },
    { key: "link:yearly_top", label: "Yearly Top" },
    { key: "link:rated", label: "Most Rated" },
    { key: "status:to_read", label: "To Read" },
    { key: "status:reading", label: "Reading" },
    { key: "status:read", label: "Read" },
    { key: "status:implemented", label: "Implemented" },
    { key: "link:starred", label: "Starred" },
    { key: "link:notes", label: "Notes" },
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
    filter.entity,
    filter.policy,
    filter.framework,
    filter.collection,
    filter.link && !rankLinks.has(filter.link) ? filter.link : "",
  ].filter(Boolean).length;
  const advancedOpen = showAdvancedFilters || advancedCount > 0;
  const displayedTopics = showAllTags ? tagCloud.topics : tagCloud.topics.slice(0, 10);
  const displayedSources = showAllTags ? tagCloud.sources : tagCloud.sources.slice(0, 4);

  const selectedClusterLabel = selectedClusterId
    ? selectedClusterId.replace(/^(topic|lab|method|stream):/, "").split(" > ").pop() || ""
    : "";

  return (
    <div className="relative min-h-screen flex flex-col overflow-x-clip bg-hb-bg text-hb-ink">
      <CornerCrosshairs />
      {view !== "map" && <RotatingDial />}

      <HexHeader
        view={view}
        isZoomedMap={Boolean(selectedClusterId)}
        zoomLabel={selectedClusterLabel}
        onChangeView={navigateView}
        onResetZoom={() => setSelectedClusterId(null)}
        onOpenSearch={() => setCommandOpen(true)}
        onOpenAdd={() => setAddOpen(true)}
        onOpenBackup={() => setBackupOpen(true)}
      />

      {loading ? (
        <main className="mx-auto w-full max-w-[960px] px-5 sm:px-9 py-20 text-center text-[13px] text-hb-dim hb-mono-half">
          Loading Physical AI Research Intelligence…
        </main>
      ) : loadError ? (
        <main className="mx-auto w-full max-w-[960px] px-5 sm:px-9 py-20 text-center text-[13px] text-hb-red hb-mono-half">
          Could not load feed data: {loadError}
        </main>
      ) : view === "map" ? (
        <RadialResearchMap
          allItems={allItems}
          recentCount={globalStats.recent}
          lens={mapLens}
          selectedClusterId={selectedClusterId}
          getItemMeta={getItemMeta}
          onChangeLens={setMapLens}
          onSelectCluster={setSelectedClusterId}
          onOpenSearch={() => setCommandOpen(true)}
          onChangeView={navigateView}
          onBrowseCluster={(patch) => {
            setFilter({ ...INITIAL_FILTER, ...patch });
            setSelectedClusterId(null);
            navigateView("browse");
          }}
          onInspectItem={(item) => {
            setFilter({ ...INITIAL_FILTER, q: item.title });
            setExpandedIds(new Set([item.id]));
            setSelectedClusterId(null);
            navigateView("browse");
          }}
        />
      ) : (
        <main
          key={view}
          className={cn(
            "hb-view-enter relative z-10 mx-auto w-full flex-1 px-4 sm:px-9 pt-6 pb-20",
            view === "dashboard" ? "max-w-[1140px]" : "max-w-[960px]"
          )}
        >
          {view === "dashboard" && (
            <DashboardHub
              allItems={allItems}
              meta={meta}
              domain={filter.domain}
              entity={filter.entity}
              view={filter.link}
              year={filter.year}
              month={filter.month}
              yearOptions={facets.yearOptions}
              monthCounts={facets.monthCounts}
              stats={globalStats}
              getItemMeta={getItemMeta}
              onDomainChange={(d) => patchFilter({ domain: d })}
              onEntityChange={(e) => patchFilter({ entity: e })}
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
                navigateView("browse");
              }}
              onSelectItem={(item) => {
                setFilter((prev) => ({
                  ...INITIAL_FILTER,
                  sort: prev.sort,
                  pageSize: prev.pageSize,
                  q: item.title,
                }));
                setExpandedIds((prev) => new Set(prev).add(item.id));
                navigateView("browse");
              }}
            />
          )}

          {view === "global" && (
            <GlobalStreams
              allItems={allItems}
              activeStream={filter.stream}
              onSelectStream={(streamId) => {
                patchFilter({ stream: streamId });
                if (streamId) navigateView("browse");
              }}
              onFilterLab={(labQuery) => {
                setFilter({ ...INITIAL_FILTER, q: labQuery });
                navigateView("browse");
              }}
              onSelectItem={(item) => {
                setFilter({ ...INITIAL_FILTER, q: item.title });
                setExpandedIds(new Set([item.id]));
                navigateView("browse");
              }}
            />
          )}

          {view === "browse" && (
            <section id="search" className="pb-10">
              {/* DOMAIN + IDENTITY ("WHAT IT IS") SWITCHERS */}
              <div className="space-y-2 mb-6">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => patchFilter({ domain: "" })}
                    className={cn(
                      "h-7 rounded-[6px] px-2.5 text-[12px] transition-colors",
                      filter.domain === "" ? "bg-hb-ink text-hb-bg" : "bg-hb-raise text-hb-dim hover:text-hb-ink"
                    )}
                  >
                    All categories
                  </button>
                  {DOMAIN_OPTIONS.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => patchFilter({ domain: filter.domain === d ? "" : d })}
                      className={cn(
                        "h-7 rounded-[6px] px-2.5 text-[12px] transition-colors",
                        filter.domain === d ? "bg-hb-ink text-hb-bg" : "bg-hb-raise text-hb-dim hover:text-hb-ink"
                      )}
                    >
                      {d}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-hb-dim hb-mono-half mr-1">What it is:</span>
                  <button
                    type="button"
                    onClick={() => patchFilter({ entity: "" })}
                    className={cn(
                      "h-6 rounded-[5px] border px-2 text-[11.5px] transition-colors",
                      filter.entity === "" ? "border-hb-hot bg-hb-hot text-hb-bg" : "border-hb-line text-hb-dim hover:text-hb-ink"
                    )}
                  >
                    All types
                  </button>
                  {ENTITY_OPTIONS.map((et) => (
                    <button
                      key={et}
                      type="button"
                      onClick={() => patchFilter({ entity: filter.entity === et ? "" : et })}
                      className={cn(
                        "h-6 rounded-[5px] border px-2 text-[11.5px] transition-colors",
                        filter.entity === et ? "border-hb-hot bg-hb-hot text-hb-bg" : "border-hb-line text-hb-dim hover:text-hb-ink"
                      )}
                    >
                      {et}
                    </button>
                  ))}
                </div>
              </div>

              <div className="max-w-[700px] mb-6">
                <h1 className="text-[clamp(1.75rem,3.6vw,2.75rem)] font-normal leading-[1.08] tracking-[-0.012em] text-hb-ink">
                  {feedHeading}
                </h1>
                <p className="mt-2.5 text-[16px] leading-[1.6] text-hb-dim">
                  {filteredItems.length.toLocaleString()} matching English works. Click any row title to expand its
                  abstract, BibTeX citation block, and auto-saved study notes.
                </p>
              </div>

              {/* QUICK RANK & STATUS PILLS */}
              <div className="flex flex-wrap items-center gap-1.5 mb-5">
                {quickPills.map((q) => (
                  <button
                    key={q.key || "latest"}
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
                      "h-7 rounded-[6px] px-2.5 text-[12px] transition-colors",
                      currentQuick === q.key
                        ? "bg-hb-ink text-hb-bg"
                        : "bg-hb-raise text-hb-dim hover:text-hb-ink"
                    )}
                  >
                    {q.label}
                  </button>
                ))}
              </div>

              {/* SEARCH & FACET CONTROLS */}
              <div className="space-y-3 border-t border-hb-line pt-4 pb-5">
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-hb-dim" />
                    <Input
                      type="search"
                      className="pl-9"
                      value={filter.q}
                      onChange={(e) => patchFilter({ q: e.target.value })}
                      placeholder="Filter by title, author, lab, or keyword (supports typos)…"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="secondary"
                      size="default"
                      onClick={() => setShowAdvancedFilters((v) => !v)}
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5 text-hb-dim" />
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

                {advancedOpen && (
                  <div className="space-y-2.5 pt-2 border-t border-hb-line/60">
                    <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_90px] gap-2">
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
                        <SelectTrigger><SelectValue /></SelectTrigger>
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
                        <SelectTrigger><SelectValue placeholder="All streams" /></SelectTrigger>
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
                          <SelectItem value="book">Books &amp; Textbooks</SelectItem>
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

                      <Select value={filter.policy || "all"} onValueChange={(v) => patchFilter({ policy: v === "all" ? "" : v })}>
                        <SelectTrigger><SelectValue placeholder="All policies" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All policies</SelectItem>
                          {facets.policies.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}
                        </SelectContent>
                      </Select>

                      <Select value={filter.framework || "all"} onValueChange={(v) => patchFilter({ framework: v === "all" ? "" : v })}>
                        <SelectTrigger><SelectValue placeholder="All frameworks" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All frameworks</SelectItem>
                          {facets.frameworks.map((fw) => <SelectItem key={fw} value={fw}>{fw}</SelectItem>)}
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

                {/* DYNAMIC TAG BAR */}
                <div className="flex flex-wrap items-center gap-1.5 pt-2">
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
                          "inline-flex items-center gap-1 rounded-[5px] px-2 py-0.5 text-[11.5px] transition-colors hb-mono-half",
                          active
                            ? "bg-hb-ink text-hb-bg"
                            : "bg-hb-raise text-hb-dim hover:text-hb-ink hover:bg-hb-line",
                          cnt === 0 && !active && "opacity-40"
                        )}
                      >
                        <span>{name}</span>
                        <span className="hb-mono text-[10px] opacity-75">{cnt}</span>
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
                          "inline-flex items-center gap-1 rounded-[5px] px-2 py-0.5 text-[11.5px] border transition-colors hb-mono-half",
                          active
                            ? "border-hb-hot bg-hb-hot text-hb-bg"
                            : "border-hb-line text-hb-dim hover:text-hb-ink hover:border-hb-dim",
                          cnt === 0 && !active && "opacity-40"
                        )}
                      >
                        <span>{name}</span>
                        <span className="hb-mono text-[10px] opacity-75">{cnt}</span>
                      </button>
                    );
                  })}
                  {(tagCloud.topics.length > 10 || tagCloud.sources.length > 4) && (
                    <button
                      type="button"
                      onClick={() => setShowAllTags((v) => !v)}
                      className="px-2 py-0.5 text-[11.5px] text-hb-hot hover:underline underline-offset-2 hb-mono-half"
                    >
                      {showAllTags ? "Show fewer" : "+ More tags"}
                    </button>
                  )}
                </div>

                {/* ACTIVE FILTER CHIPS */}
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
                        className="inline-flex items-center gap-1 rounded-[4px] border border-hb-hot px-2 py-0.5 text-[11px] text-hb-hot hover:bg-hb-hot hover:text-hb-bg hb-mono-half transition-colors"
                      >
                        <span>{chip.label}</span>
                        <X className="h-3 w-3" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* PAGINATION TOP */}
              <div className="flex flex-wrap items-center justify-between gap-3 py-3 border-t border-hb-line">
                <span className="text-[12px] text-hb-dim hb-mono">
                  {pageStart}–{pageEnd} of {filteredItems.length} works
                </span>
                {pageNumbers.length > 0 && (
                  <div className="flex items-center gap-1">
                    <Button
                      variant="secondary"
                      size="icon"
                      className="h-7 w-7"
                      disabled={safePage <= 1}
                      onClick={() => {
                        setFilter((prev) => ({ ...prev, page: safePage - 1 }));
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </Button>
                    {pageNumbers.map((n, idx) =>
                      n === "..." ? (
                        <span key={`el-${idx}`} className="px-1 text-[12px] text-hb-dim hb-mono">…</span>
                      ) : (
                        <Button
                          key={n}
                          variant={n === safePage ? "default" : "secondary"}
                          size="sm"
                          className="h-7 min-w-7 px-2 hb-mono"
                          onClick={() => {
                            setFilter((prev) => ({ ...prev, page: n }));
                            window.scrollTo({ top: 0, behavior: "smooth" });
                          }}
                        >
                          {n}
                        </Button>
                      )
                    )}
                    <Button
                      variant="secondary"
                      size="icon"
                      className="h-7 w-7"
                      disabled={safePage >= totalPages}
                      onClick={() => {
                        setFilter((prev) => ({ ...prev, page: safePage + 1 }));
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                )}
              </div>

              {/* HEXBRAIN REPORT ROWS */}
              {pagedItems.length ? (
                <div className="border-b border-hb-line">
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
                      onFilterAuthor={(author) => patchFilter({ author })}
                      onFilterTopic={(topic) => patchFilter({ topic })}
                      onFilterPolicy={(policy) => patchFilter({ policy })}
                      onFilterFramework={(framework) => patchFilter({ framework })}
                      onFilterEntity={(entity) => patchFilter({ entity })}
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
                <div className="py-12 border-t border-hb-line text-center text-[14px] text-hb-dim">
                  No tracked items match your active filters.{" "}
                  <button type="button" onClick={clearAllFilters} className="text-hb-hot underline underline-offset-4">
                    Clear all filters
                  </button>
                </div>
              )}

              {/* PAGINATION BOTTOM */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-4">
                <span className="text-[12px] text-hb-dim hb-mono">
                  {pageStart}–{pageEnd} of {filteredItems.length} works
                </span>
                {pageNumbers.length > 0 && (
                  <div className="flex items-center gap-1">
                    <Button
                      variant="secondary"
                      size="icon"
                      className="h-7 w-7"
                      disabled={safePage <= 1}
                      onClick={() => {
                        setFilter((prev) => ({ ...prev, page: safePage - 1 }));
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </Button>
                    {pageNumbers.map((n, idx) =>
                      n === "..." ? (
                        <span key={`el-b-${idx}`} className="px-1 text-[12px] text-hb-dim hb-mono">…</span>
                      ) : (
                        <Button
                          key={n}
                          variant={n === safePage ? "default" : "secondary"}
                          size="sm"
                          className="h-7 min-w-7 px-2 hb-mono"
                          onClick={() => {
                            setFilter((prev) => ({ ...prev, page: n }));
                            window.scrollTo({ top: 0, behavior: "smooth" });
                          }}
                        >
                          {n}
                        </Button>
                      )
                    )}
                    <Button
                      variant="secondary"
                      size="icon"
                      className="h-7 w-7"
                      disabled={safePage >= totalPages}
                      onClick={() => {
                        setFilter((prev) => ({ ...prev, page: safePage + 1 }));
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                )}
              </div>
            </section>
          )}

          {view === "queue" && (
            <AnalyticsSections
              allItems={allItems}
              scopedItems={scopedItems}
              scopeLabel={scopeLabel}
              collections={userState.collections}
              activeCollection={filter.collection}
              isDark={true}
              getItemMeta={getItemMeta}
              onFilterStatus={(status) => {
                patchFilter({ status });
                navigateView("browse");
              }}
              onFilterCollection={(collection) => {
                patchFilter({ collection });
                navigateView("browse");
              }}
              onCreateCollection={createCollection}
              onFilterArea={(area) => {
                patchFilter({ area });
                navigateView("browse");
              }}
              onFilterTopic={(topic) => {
                patchFilter({ topic });
                navigateView("browse");
              }}
              onFilterMethod={(method) => {
                patchFilter({ method });
                navigateView("browse");
              }}
              onFilterEntity={(entity) => {
                patchFilter({ entity });
                navigateView("browse");
              }}
              onFilterPolicy={(policy) => {
                patchFilter({ policy });
                navigateView("browse");
              }}
              onFilterFramework={(framework) => {
                patchFilter({ framework });
                navigateView("browse");
              }}
              onFilterTag={(tag) => {
                patchFilter({ tags: filter.tags.includes(tag) ? filter.tags : [...filter.tags, tag] });
                navigateView("browse");
              }}
              onFilterAuthor={(author) => {
                patchFilter({ author });
                navigateView("browse");
              }}
              onFilterYearMonth={(year, month) => {
                patchFilter({ year, month });
                navigateView("browse");
              }}
              onFilterHeatmap={(area, method) => {
                patchFilter({ area, method });
                navigateView("browse");
              }}
            />
          )}
        </main>
      )}

      {view !== "map" && (
        <HexFooter
          totalItems={allItems.length}
          generatedAt={meta.generated_at}
          onChangeView={navigateView}
          onExportJson={exportJson}
          onExportMd={exportMarkdownDigest}
        />
      )}

      <CommandSearchModal
        open={commandOpen}
        onOpenChange={setCommandOpen}
        allItems={allItems}
        vocab={vocab}
        onSelectPaper={(item) => {
          setFilter({ ...INITIAL_FILTER, q: item.title });
          setExpandedIds(new Set([item.id]));
          navigateView("browse");
        }}
        onSelectStream={(streamId) => {
          setFilter({ ...INITIAL_FILTER, stream: streamId });
          navigateView("browse");
        }}
        onSearchBrowse={(q) => {
          setFilter({ ...INITIAL_FILTER, q });
          navigateView("browse");
        }}
      />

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
