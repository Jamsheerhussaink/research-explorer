import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, ChevronLeft, X } from "lucide-react";
import { formatDisplayTitle, formatMetricBadge, matchesStream } from "@/lib/research";
import type { ResearchItem, UserItemMeta } from "@/lib/types";
import { cn } from "@/lib/utils";
import type { AppView } from "@/components/HexChrome";

export type MapLens = "topics" | "policies" | "frameworks" | "labs" | "years";

interface SubGroupNode {
  id: string;
  label: string;
  shortTag: string;
  items: ResearchItem[];
  angle: number;
  cols: number;
  rows: number;
  tipR: number;
  discAt: number;
  discR: number;
  bloom: number;
  leafCoords: Float32Array;
}

interface ClusterNode {
  id: string;
  label: string;
  short: string;
  code: string;
  groupTag: string;
  items: ResearchItem[];
  codeCount: number;
  landmarkCount: number;
  angle: number;
  span: number;
  r: number;
  tipR: number;
  subgroups: SubGroupNode[];
  filterPatch: { area?: string; topic?: string; method?: string; policy?: string; framework?: string; entity?: string; stream?: string; q?: string; year?: string };
}

interface EdgeLink {
  a: number;
  b: number;
  weight: number;
  ctrlX: number;
  ctrlY: number;
  len: number;
}

interface OrbitLab {
  id: string;
  label: string;
  code: string;
  region: string;
  q: string;
  orbitIdx: number;
  baseAngle: number;
  r: number;
  items: ResearchItem[];
  codeCount: number;
}

interface TickPaper {
  id: string;
  shortLabel: string;
  item: ResearchItem;
  hot: boolean;
}

interface CoreStar {
  id: string;
  item: ResearchItem;
  yearIdx: number;
  x: number;
  y: number;
  hot: boolean;
}

interface LabelCandidate {
  key: string;
  hitTarget:
    | { kind: "cluster"; idx: number }
    | { kind: "sub"; clsIdx: number; subIdx: number }
    | { kind: "leaf"; item: ResearchItem }
    | { kind: "orbit"; lab: OrbitLab }
    | { kind: "tick"; tick: TickPaper }
    | { kind: "star"; star: CoreStar }
    | null;
  ax: number;
  ay: number;
  idText?: string;
  nameText: string;
  subText?: string;
  alpha: number;
  hot?: boolean;
  nameHot?: boolean;
  subHot?: boolean;
  px: number;
  pr: number;
  dir: number;
  reach: number;
  lead?: boolean;
  fix?: { x: number; y: number; side: "left" | "right" | "center" };
  rotateDeg?: number;
}

interface RadialResearchMapProps {
  allItems: ResearchItem[];
  recentCount: number;
  lens: MapLens;
  selectedClusterId: string | null;
  getItemMeta: (id: string) => UserItemMeta;
  onChangeLens: (lens: MapLens) => void;
  onSelectCluster: (id: string | null) => void;
  onOpenSearch: () => void;
  onChangeView: (v: AppView) => void;
  onBrowseCluster: (patch: ClusterNode["filterPatch"]) => void;
  onInspectItem: (item: ResearchItem) => void;
}

const TAU = Math.PI * 2;
const INK_RGB = "242, 242, 244";
const DIM_RGB = "139, 139, 150";
const HOT_RGB = "255, 85, 51";
const RED_RGB = "255, 59, 48";
const BG_HEX = "#070708";

const LAB_DEFS: Array<{ id: string; label: string; code: string; region: string; rx: RegExp; q: string }> = [
  { id: "lab:unitree", label: "Unitree", code: "UNI", region: "China", rx: /\bunitree\b/i, q: "Unitree" },
  { id: "lab:tsinghua", label: "Tsinghua", code: "THU", region: "China", rx: /\b(tsinghua|thu-ml|thu-air|rdt-1b)\b/i, q: "Tsinghua" },
  { id: "lab:shanghai", label: "Shanghai AI Lab", code: "SHAI", region: "China", rx: /\b(shanghai ai lab|opendrivelab|internrobotics|f1-vla|vlac)\b/i, q: "Shanghai AI Lab" },
  { id: "lab:baai", label: "BAAI", code: "BAAI", region: "China", rx: /\b(baai|robobrain|emu3|flagopen)\b/i, q: "BAAI" },
  { id: "lab:xiaomi", label: "Xiaomi", code: "XMI", region: "China", rx: /\b(xiaomi[- ]robotics|cyberdog|cyberone)\b/i, q: "Xiaomi" },
  { id: "lab:nvidia", label: "NVIDIA", code: "NVDA", region: "USA", rx: /\b(nvidia|isaac ?lab|gr00t|cosmos)\b/i, q: "NVIDIA" },
  { id: "lab:pi", label: "Physical Intelligence", code: "π0", region: "USA", rx: /\b(physical intelligence|openpi|π_?0|pi0)\b/i, q: "Physical Intelligence" },
  { id: "lab:stanford", label: "Stanford", code: "STN", region: "USA", rx: /\b(stanford|real-stanford|aloha|droid)\b/i, q: "Stanford" },
  { id: "lab:deepmind", label: "Google DeepMind", code: "GDM", region: "USA", rx: /\b(google deepmind|deepmind|mujoco|dm_control|gemini robotics|rt-2)\b/i, q: "DeepMind" },
  { id: "lab:eth", label: "ETH Zurich", code: "ETH", region: "Europe", rx: /\b(eth zurich|leggedrobotics|rsl_rl|anymal)\b/i, q: "ETH Zurich" },
  { id: "lab:tum", label: "TU Munich", code: "TUM", region: "Europe", rx: /\b(tu munich|technical university of munich|pianomime|mirmi)\b/i, q: "Munich" },
  { id: "lab:oxford", label: "Oxford", code: "OXF", region: "Europe", rx: /\b(oxford|ori-arg|lfmc_gym)\b/i, q: "Oxford" },
];

const SHORT_CODE_MAP: Record<string, string> = {
  "Benchmarks & Evaluation": "EVAL",
  "VLA & Action Models": "VLA",
  "Real-Time & Edge Deploy": "EDGE",
  "Reinforcement Learning": "RL",
  "Datasets & Scaling": "DATA",
  "Action Chunking & BC": "ACT",
  "Diffusion & Flow Policies": "FLOW",
  "Hardware & Sensors": "HW",
  "Memory & Long-Horizon": "MEM",
  "Humanoid & Whole-Body": "HUM",
  "Post-Training & Alignment": "POST",
  "VLMs & Spatial Reasoning": "VLM",
  "Video & World Models": "WLD",
  "Sim-to-Real Transfer": "S2R",
  "Teleoperation & Human Data": "TEL",
  "Physics Sim & Isaac/MuJoCo": "SIM",
  "Multimodal Agents & Tools": "AGNT",
  "Offline & Safe RL": "ORL",
  "Agentic / Multi-Agent": "AGNT",
};

function detHash(n: number): number {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function clampText(text: string, max = 34): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1)}…`;
}

function smoothstep(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

function nearestAngle(current: number, target: number): number {
  return target + TAU * Math.round((current - target) / TAU);
}

function angleDiff(a: number, b: number): number {
  let d = (a - b) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

function isLandmark(it: ResearchItem): boolean {
  return (it.citations || 0) >= 400 || (it.upvotes || 0) >= 35 || (it.stars || 0) >= 2500;
}

function getImpactTier(it: ResearchItem): number {
  if ((it.citations || 0) >= 1000 || (it.upvotes || 0) >= 50 || (it.stars || 0) >= 4000) return 4;
  if ((it.citations || 0) >= 120 || (it.upvotes || 0) >= 20 || (it.stars || 0) >= 800) return 3;
  if (it.code || (it.upvotes || 0) >= 5 || (it.citations || 0) >= 10) return 2;
  return 1;
}

/** Sunburst Fibonacci / concentric phyllotaxis layout for zoomed sub-cluster bloom (`00:42` screencast) */
function computeDiscCoords(count: number, discR: number): Float32Array {
  const n = Math.max(1, count);
  const arr = new Float32Array(n * 2);
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const rFrac = Math.sqrt((i + 0.5) / n);
    const r = rFrac * (discR - 7);
    const theta = i * goldenAngle;
    arr[i * 2] = Math.cos(theta) * r;
    arr[i * 2 + 1] = Math.sin(theta) * r;
  }
  return arr;
}

export function RadialResearchMap({
  allItems,
  recentCount,
  lens,
  selectedClusterId,
  onChangeLens,
  onSelectCluster,
  onOpenSearch,
  onChangeView,
  onBrowseCluster,
  onInspectItem,
}: RadialResearchMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const [size, setSize] = useState(() =>
    typeof window !== "undefined" ? { w: window.innerWidth, h: window.innerHeight } : { w: 1280, h: 820 }
  );
  const [selectedSubIdx, setSelectedSubIdx] = useState<number | null>(null);
  const [highlightedLabId, setHighlightedLabId] = useState<string | null>(null);
  const [cursorStyle, setCursorStyle] = useState<"grab" | "grabbing" | "pointer">("grab");
  const [hoverInfo, setHoverInfo] = useState<string>("");
  const [hoveredDot, setHoveredDot] = useState<{ item: ResearchItem; x: number; y: number } | null>(null);

  const R0 = 118;
  const R1 = 172;
  const R0_STRIP = 246;
  const PITCH = 3.5;

  const camRef = useRef({
    x: 0,
    y: 0,
    s: 1,
    rot: 0,
    ax: typeof window !== "undefined" ? window.innerWidth / 2 : 640,
    ay: typeof window !== "undefined" ? window.innerHeight / 2 : 410,
  });
  const targetCamRef = useRef({ ...camRef.current });
  const pointerRef = useRef({ x: -1, y: -1 });
  const dragRef = useRef<{ active: boolean; sx: number; sy: number; ox: number; oy: number; moved: boolean }>({
    active: false,
    sx: 0,
    sy: 0,
    ox: 0,
    oy: 0,
    moved: false,
  });

  const introStartRef = useRef<number>(0);
  const lastFrameRef = useRef<number>(0);
  const outerCarouselAngleRef = useRef<number>(0);
  const perimeterTickAngleRef = useRef<number>(0);
  const orbitRingAnglesRef = useRef<number[]>([0, 0, 0, 0]);
  const hoveredTargetRef = useRef<LabelCandidate["hitTarget"]>(null);
  const hitRegionsRef = useRef<{
    labelRects: Array<{ rect: [number, number, number, number]; target: LabelCandidate["hitTarget"] }>;
    orbitLabs: Array<{ x: number; y: number; r: number; lab: OrbitLab }>;
    tickMarks: Array<{ x: number; y: number; tick: TickPaper }>;
    coreStars: Array<{ x: number; y: number; star: CoreStar }>;
    dotItems: Array<{ x: number; y: number; r: number; item: ResearchItem }>;
  }>({ labelRects: [], orbitLabs: [], tickMarks: [], coreStars: [], dotItems: [] });

  useEffect(() => {
    setSelectedSubIdx(null);
  }, [selectedClusterId, lens]);

  useEffect(() => {
    setHighlightedLabId(null);
    introStartRef.current = performance.now();
  }, [lens]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const graph = useMemo(() => {
    const out: ClusterNode[] = [];
    let openCodeTotal = 0;

    for (const it of allItems) {
      if (it.code) openCodeTotal++;
    }

    const rawBuckets: Array<{
      id: string;
      label: string;
      code: string;
      groupTag: string;
      items: ResearchItem[];
      subField: "method" | "topic" | "tag";
      filterPatch: ClusterNode["filterPatch"];
    }> = [];

    if (lens === "topics") {
      const m = new Map<string, { full: string; items: ResearchItem[] }>();
      for (const it of allItems) {
        for (const top of it.topics || []) {
          if (top.endsWith("General")) continue;
          const short = top.split(" > ")[1] || top;
          if (!m.has(short)) m.set(short, { full: top, items: [] });
          m.get(short)!.items.push(it);
        }
      }
      const sorted = [...m.entries()].sort((a, b) => b[1].items.length - a[1].items.length).slice(0, 14);
      for (const [label, rec] of sorted) {
        rawBuckets.push({
          id: `topic:${rec.full}`,
          label,
          code: SHORT_CODE_MAP[label] || label.slice(0, 4).toUpperCase(),
          groupTag: rec.full.split(" > ")[0],
          items: rec.items,
          subField: "method",
          filterPatch: { topic: rec.full },
        });
      }
    } else if (lens === "policies") {
      const pMap = new Map<string, ResearchItem[]>();
      for (const it of allItems) {
        for (const p of it.policies || []) {
          if (!pMap.has(p)) pMap.set(p, []);
          pMap.get(p)!.push(it);
        }
      }
      const sorted = [...pMap.entries()].sort((a, b) => b[1].length - a[1].length);
      for (const [label, items] of sorted) {
        rawBuckets.push({
          id: `policy:${label}`,
          label,
          code: label.slice(0, 4).toUpperCase().replace(/[^A-Z0-9]/g, ""),
          groupTag: "Policy Architecture",
          items,
          subField: "topic",
          filterPatch: { policy: label },
        });
      }
    } else if (lens === "frameworks") {
      const fMap = new Map<string, ResearchItem[]>();
      for (const it of allItems) {
        for (const f of it.frameworks || []) {
          if (!fMap.has(f)) fMap.set(f, []);
          fMap.get(f)!.push(it);
        }
      }
      const sorted = [...fMap.entries()].sort((a, b) => b[1].length - a[1].length);
      for (const [label, items] of sorted) {
        rawBuckets.push({
          id: `framework:${label}`,
          label,
          code: label.slice(0, 4).toUpperCase().replace(/[^A-Z0-9]/g, ""),
          groupTag: "Framework / Simulator",
          items,
          subField: "topic",
          filterPatch: { framework: label },
        });
      }
    } else if (lens === "labs") {
      for (const def of LAB_DEFS) {
        const matched = allItems.filter(
          (it) => (it.labs || []).includes(def.label) || def.rx.test(it._blob || it.title)
        );
        rawBuckets.push({
          id: def.id,
          label: def.label,
          code: def.code,
          groupTag: `${def.region} Research`,
          items: matched,
          subField: "topic",
          filterPatch: { q: def.q },
        });
      }
      const vlaItems = allItems.filter((it) => matchesStream(it, "vla"));
      const simItems = allItems.filter((it) => matchesStream(it, "sim"));
      rawBuckets.push({
        id: "stream:vla",
        label: "VLA & Foundation",
        code: "VLA",
        groupTag: "Focus Stream",
        items: vlaItems,
        subField: "tag",
        filterPatch: { stream: "vla" },
      });
      rawBuckets.push({
        id: "stream:sim",
        label: "Sim-to-Real",
        code: "SIM",
        groupTag: "Focus Stream",
        items: simItems,
        subField: "tag",
        filterPatch: { stream: "sim" },
      });
    } else {
      const ymMap = new Map<string, ResearchItem[]>();
      for (const it of allItems) {
        const yr = (it.published || it.added_at || "2026").slice(0, 4);
        if (!/^\d{4}$/.test(yr)) continue;
        if (!ymMap.has(yr)) ymMap.set(yr, []);
        ymMap.get(yr)!.push(it);
      }
      const sortedYears = [...ymMap.entries()].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 12);
      for (const [yr, items] of sortedYears) {
        rawBuckets.push({
          id: `year:${yr}`,
          label: yr,
          code: yr,
          groupTag: "Publication Year",
          items,
          subField: "topic",
          filterPatch: { year: yr },
        });
      }
    }

    const weights = rawBuckets.map((b) => Math.max(12, Math.sqrt(b.items.length)));
    const totalW = weights.reduce((s, w) => s + w, 0) || 1;
    const gapRad = 0.056;
    const usableRad = Math.max(1, TAU - gapRad * rawBuckets.length);
    let cursorAng = -Math.PI / 2;
    let maxWorldR = R0_STRIP + 145;

    for (let i = 0; i < rawBuckets.length; i++) {
      const b = rawBuckets[i];
      const span = usableRad * (weights[i] / totalW);
      const midAngle = cursorAng + span / 2;
      cursorAng += span + gapRad;

      const subMap = new Map<string, ResearchItem[]>();
      for (const it of b.items) {
        const keys =
          b.subField === "method"
            ? it.methods?.length
              ? it.methods
              : ["Core RL / Control"]
            : b.subField === "topic"
              ? (it.topics || []).filter((t) => !t.endsWith("General")).map((t) => t.split(" > ")[1] || t)
              : it.tags?.length
                ? it.tags.slice(0, 2)
                : ["General"];
        const k = keys[0] || "Core";
        if (!subMap.has(k)) subMap.set(k, []);
        subMap.get(k)!.push(it);
      }
      const subEntries = [...subMap.entries()].sort((a, b2) => b2[1].length - a[1].length).slice(0, 5);
      const subCount = Math.max(1, subEntries.length);
      const subSpan = span * 0.84;
      const subAngStep = subCount > 1 ? subSpan / (subCount - 1) : subSpan;
      // Compute strict non-overlapping column budget per strip (`5.5` world unit gap between strips!)
      const maxColsSlot = Math.max(2, Math.floor(((subAngStep * R0_STRIP) - 5.5) / PITCH));

      let clusterMaxTip = R0_STRIP + 65;
      const subgroups: SubGroupNode[] = subEntries.map(([sLabel, sItems], si) => {
        const sFrac = subCount === 1 ? 0 : si / (subCount - 1) - 0.5;
        const sAng = midAngle + sFrac * subSpan;
        const desiredCols = Math.round(2 + Math.sqrt(sItems.length) * 0.65);
        const cols = Math.max(2, Math.min(7, maxColsSlot, desiredCols));
        const shownN = Math.min(180, sItems.length);
        const rows = Math.max(10, Math.min(38, Math.round(8 + Math.sqrt(shownN) * 2.15)));
        const tipR = R0_STRIP + rows * PITCH;
        if (tipR > clusterMaxTip) clusterMaxTip = tipR;
        if (tipR > maxWorldR) maxWorldR = tipR;

        const discR = Math.max(46, Math.min(82, 30 + Math.sqrt(sItems.length) * 3.8));
        const discAt = R0_STRIP + 74 + discR * 0.45;
        return {
          id: `${b.id}::${sLabel}`,
          label: sLabel,
          shortTag: SHORT_CODE_MAP[sLabel] || sLabel.slice(0, 4).toUpperCase(),
          items: sItems,
          angle: sAng,
          cols,
          rows,
          tipR,
          discAt,
          discR,
          bloom: 0,
          leafCoords: computeDiscCoords(Math.min(sItems.length, 160), discR),
        };
      });

      const nodeR = Math.max(9.5, Math.min(19.5, 7.5 + Math.sqrt(b.items.length) * 0.6));
      out.push({
        id: b.id,
        label: b.label,
        short: b.label.length > 20 ? `${b.label.slice(0, 19)}…` : b.label,
        code: b.code,
        groupTag: b.groupTag,
        items: b.items,
        codeCount: b.items.filter((x) => Boolean(x.code)).length,
        landmarkCount: b.items.filter((x) => isLandmark(x)).length,
        angle: midAngle,
        span,
        r: nodeR,
        tipR: clusterMaxTip,
        subgroups,
        filterPatch: b.filterPatch,
      });
    }

    const sets = out.map((c) => new Set(c.items.map((x) => x.id)));
    const edgeList: EdgeLink[] = [];
    for (let i = 0; i < out.length; i++) {
      for (let j = i + 1; j < out.length; j++) {
        let shared = 0;
        const small = sets[i].size <= sets[j].size ? sets[i] : sets[j];
        const big = sets[i].size <= sets[j].size ? sets[j] : sets[i];
        for (const id of small) if (big.has(id)) shared++;
        if (shared >= 2) {
          const ax = Math.cos(out[i].angle) * R1;
          const ay = Math.sin(out[i].angle) * R1;
          const bx = Math.cos(out[j].angle) * R1;
          const by = Math.sin(out[j].angle) * R1;
          const ctrlX = (ax + bx) * 0.5 * 0.16;
          const ctrlY = (ay + by) * 0.5 * 0.16;
          const chordLen = Math.hypot(bx - ax, by - ay);
          edgeList.push({ a: i, b: j, weight: shared, ctrlX, ctrlY, len: Math.max(60, chordLen) });
        }
      }
    }
    edgeList.sort((a, b) => b.weight - a.weight);

    const orbitRadii = [34, 54, 74, 96];
    const orbitLabs: OrbitLab[] = LAB_DEFS.map((def, idx) => {
      const matched = allItems.filter(
        (it) => (it.labs || []).includes(def.label) || def.rx.test(it._blob || it.title)
      );
      const orbitIdx = idx % orbitRadii.length;
      return {
        id: def.id,
        label: def.label,
        code: def.code,
        region: def.region,
        q: def.q,
        orbitIdx,
        baseAngle: (idx / LAB_DEFS.length) * TAU,
        r: orbitRadii[orbitIdx],
        items: matched,
        codeCount: matched.filter((x) => Boolean(x.code)).length,
      };
    });

    const tickPapers: TickPaper[] = [...allItems]
      .sort((a, b) => (b.citations || 0) + (b.upvotes || 0) * 15 - ((a.citations || 0) + (a.upvotes || 0) * 15))
      .slice(0, 26)
      .map((it) => {
        const shortLabel = it.arxiv_id
          ? it.arxiv_id.slice(0, 10)
          : (it.labs?.[0] || formatDisplayTitle(it.title).split(/\s+/).slice(0, 2).join(" ")).slice(0, 12);
        return { id: it.id, shortLabel, item: it, hot: isLandmark(it) };
      });

    const coreStars: CoreStar[] = [];
    const starCandidates = allItems.filter((it) => it.code || isLandmark(it)).slice(0, 120);
    starCandidates.forEach((it, si) => {
      const yr = (it.published || it.added_at || "2026").slice(0, 4);
      let yearIdx = out.findIndex((c) => c.label === yr);
      if (yearIdx < 0) yearIdx = si % Math.max(1, out.length);
      const baseA = out[yearIdx]?.angle ?? 0;
      const spread = (detHash(si + 1) - 0.5) * 0.42;
      const rad = 24 + detHash(si + 101) * (R0 - 38);
      coreStars.push({
        id: it.id,
        item: it,
        yearIdx,
        x: Math.cos(baseA + spread) * rad,
        y: Math.sin(baseA + spread) * rad,
        hot: Boolean(it.code) && isLandmark(it),
      });
    });

    return {
      clusters: out,
      edges: edgeList.slice(0, 48),
      maxWorldR,
      orbitRadii,
      orbitLabs,
      tickPapers,
      coreStars,
      openCodeTotal,
    };
  }, [allItems, lens]);

  const selectedIndex = useMemo(() => {
    if (!selectedClusterId) return null;
    const idx = graph.clusters.findIndex((c) => c.id === selectedClusterId);
    return idx >= 0 ? idx : null;
  }, [graph.clusters, selectedClusterId]);

  const activeCluster = selectedIndex !== null ? graph.clusters[selectedIndex] : null;
  const activeSubGroup =
    activeCluster && selectedSubIdx !== null && activeCluster.subgroups[selectedSubIdx]
      ? activeCluster.subgroups[selectedSubIdx]
      : null;

  const connectedNeighbors = useMemo(() => {
    if (selectedIndex === null) return [];
    const list: Array<{ cluster: ClusterNode; shared: number }> = [];
    for (const e of graph.edges) {
      const other = e.a === selectedIndex ? e.b : e.b === selectedIndex ? e.a : -1;
      if (other >= 0 && graph.clusters[other]) list.push({ cluster: graph.clusters[other], shared: e.weight });
    }
    return list.sort((a, b) => b.shared - a.shared).slice(0, 8);
  }, [graph.edges, graph.clusters, selectedIndex]);

  // Camera zoom + rotation targets (`00:11` rotated cluster on right fanning LEFT, `00:41` bloomed disc at 12 o'clock)
  useEffect(() => {
    const { w, h } = size;
    const isDesktop = w > 900;
    const hasDrawer = selectedIndex !== null;

    const bounds = isDesktop
      ? { x0: 0, x1: hasDrawer ? w - 430 : w, y0: 76, y1: h - (hasDrawer ? 24 : 92) }
      : { x0: 0, x1: w, y0: 184, y1: hasDrawer ? h * 0.48 : h - 150 };

    const ax = (bounds.x0 + bounds.x1) / 2;
    const ay = (bounds.y0 + bounds.y1) / 2;

    if (selectedIndex === null) {
      const padX = isDesktop ? (w >= 1200 ? 185 : 120) : 22;
      const padY = isDesktop ? 42 : 20;
      const s = Math.max(
        0.34,
        Math.min((bounds.x1 - bounds.x0 - padX * 2) / (2 * graph.maxWorldR), (bounds.y1 - bounds.y0 - padY * 2) / (2 * graph.maxWorldR))
      );
      targetCamRef.current = {
        x: 0,
        y: 0,
        s,
        rot: nearestAngle(camRef.current.rot, 0),
        ax,
        ay,
      };
      // Snap viewport center immediately if viewport dimensions changed while in overview
      camRef.current.ax = ax;
      camRef.current.ay = ay;
      if (Math.abs(camRef.current.s - s) > 0.25 && Math.abs(camRef.current.x) < 1) {
        camRef.current.s = s;
      }
    } else {
      const cls = graph.clusters[selectedIndex];
      const sub = selectedSubIdx !== null ? cls?.subgroups[selectedSubIdx] : null;
      if (!cls) return;

      if (sub) {
        // Screencast `00:41`: rotate selected sub-group to 12 o'clock top & zoom into Sunburst Bloom Disc!
        const rot = nearestAngle(camRef.current.rot, -Math.PI / 2 - sub.angle);
        const effAngle = sub.angle + rot;
        const targetS = isDesktop
          ? Math.min(2.65, Math.max(1.35, Math.min((bounds.x1 - bounds.x0 - 380) / (2 * sub.discR), (bounds.y1 - bounds.y0 - 150) / (2 * sub.discR))))
          : Math.min(1.85, (bounds.y1 - bounds.y0 - 68) / (2 * sub.discR));
        targetCamRef.current = {
          x: Math.cos(effAngle) * sub.discAt,
          y: Math.sin(effAngle) * sub.discAt,
          s: targetS,
          rot,
          ax,
          ay: ay + (isDesktop ? 16 : 6),
        };
      } else {
        // Screencast `00:11`: rotate selected cluster so it radiates LEFT (`Math.PI`) from hub on right (or TOP on phone)
        const targetAnchor = isDesktop ? Math.PI : -Math.PI / 2;
        const rot = nearestAngle(camRef.current.rot, targetAnchor - cls.angle);
        const effCenter = cls.angle + rot;
        const spanHalf = cls.span * 0.56;
        let minX = Infinity;
        let maxX = -Infinity;
        let minY = Infinity;
        let maxY = -Infinity;
        const includePt = (px: number, py: number) => {
          minX = Math.min(minX, px);
          maxX = Math.max(maxX, px);
          minY = Math.min(minY, py);
          maxY = Math.max(maxY, py);
        };
        const cxHub = Math.cos(effCenter) * R1;
        const cyHub = Math.sin(effCenter) * R1;
        includePt(cxHub - cls.r - 12, cyHub - cls.r - 12);
        includePt(cxHub + cls.r + 12, cyHub + cls.r + 12);
        for (const off of [-spanHalf, 0, spanHalf]) {
          includePt(Math.cos(effCenter + off) * (cls.tipR + 24), Math.sin(effCenter + off) * (cls.tipR + 24));
        }

        const innerBox = isDesktop
          ? { x0: bounds.x0 + 275, x1: bounds.x1 - 72, y0: bounds.y0 + 30, y1: bounds.y1 - 44 }
          : { x0: bounds.x0 + 18, x1: bounds.x1 - 18, y0: bounds.y0 + 24, y1: bounds.y1 - 24 };

        const fitS = Math.min(
          (innerBox.x1 - innerBox.x0) / Math.max(80, maxX - minX),
          (innerBox.y1 - innerBox.y0) / Math.max(80, maxY - minY),
          3.4
        );
        targetCamRef.current = {
          x: (minX + maxX) / 2,
          y: (minY + maxY) / 2,
          s: Math.max(0.75, fitS),
          rot,
          ax: (innerBox.x0 + innerBox.x1) / 2,
          ay: (innerBox.y0 + innerBox.y1) / 2,
        };
      }
    }
  }, [size, graph, selectedIndex, selectedSubIdx]);

  const initializedCamRef = useRef(false);
  useEffect(() => {
    if (!initializedCamRef.current && size.w > 0) {
      Object.assign(camRef.current, targetCamRef.current);
      initializedCamRef.current = true;
      introStartRef.current = performance.now();
    }
  }, [size.w]);

  // Main 60fps Canvas + Pooled SVG Vector Text Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    const svgEl = svgRef.current;
    if (!canvas || !svgEl) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = size.w;
    const H = size.h;
    canvas.width = W * dpr;
    canvas.height = H * dpr;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const fontFamily = getComputedStyle(document.body).fontFamily || "Recursive, sans-serif";
    const textPool: SVGTextElement[] = [];
    while (svgEl.firstChild) svgEl.removeChild(svgEl.firstChild);

    let raf = 0;

    const renderFrame = (now: number) => {
      if (!introStartRef.current) introStartRef.current = now;
      if (!lastFrameRef.current) lastFrameRef.current = now;
      const dt = Math.min(64, Math.max(0, now - lastFrameRef.current));
      lastFrameRef.current = now;
      const tSec = now / 1000;

      const ease = reducedMotion ? 1 : 1 - Math.exp(-dt / 185);
      const cam = camRef.current;
      const tgt = targetCamRef.current;
      cam.x += (tgt.x - cam.x) * ease;
      cam.y += (tgt.y - cam.y) * ease;
      cam.s += (tgt.s - cam.s) * ease;
      cam.rot += (tgt.rot - cam.rot) * ease;
      cam.ax += (tgt.ax - cam.ax) * ease;
      cam.ay += (tgt.ay - cam.ay) * ease;

      const bloomEase = reducedMotion ? 1 : 1 - Math.exp(-dt / 210);
      for (const c of graph.clusters) {
        for (let si = 0; si < c.subgroups.length; si++) {
          const sg = c.subgroups[si];
          const targetBloom = selectedClusterId === c.id && selectedSubIdx === si ? 1 : 0;
          if (Math.abs(targetBloom - sg.bloom) > 0.002) {
            sg.bloom += (targetBloom - sg.bloom) * bloomEase;
          } else {
            sg.bloom = targetBloom;
          }
        }
      }

      // 1.4s intro winding rotation (`effRot = cam.rot - (1 - smoothstep(Q)) * 0.45`)
      const Q = reducedMotion ? 1 : smoothstep((now - introStartRef.current) / 1400);
      const effRot = cam.rot - (1 - Q) * 0.45;
      const cosRot = Math.cos(effRot);
      const sinRot = Math.sin(effRot);

      const toScreen = (wx: number, wy: number): [number, number] => {
        const rx = wx * cosRot - wy * sinRot;
        const ry = wx * sinRot + wy * cosRot;
        return [(rx - cam.x) * cam.s + cam.ax, (ry - cam.y) * cam.s + cam.ay];
      };
      const polarToScreen = (rad: number, ang: number): [number, number] =>
        toScreen(Math.cos(ang) * rad, Math.sin(ang) * rad);
      const screenToWorld = (sx: number, sy: number): [number, number] => {
        const rx = (sx - cam.ax) / cam.s + cam.x;
        const ry = (sy - cam.ay) / cam.s + cam.y;
        return [rx * cosRot + ry * sinRot, -rx * sinRot + ry * cosRot];
      };

      const [originX, originY] = toScreen(0, 0);
      const ptr = pointerRef.current;
      const ptrDist = ptr.x >= 0 ? Math.hypot(ptr.x - originX, ptr.y - originY) : Infinity;

      if (!reducedMotion && !dragRef.current.active) {
        const outerR = graph.maxWorldR * cam.s + 132;
        if (!(ptr.x >= 0 && Math.abs(ptrDist - outerR) < 34)) {
          outerCarouselAngleRef.current = (outerCarouselAngleRef.current + (dt * TAU) / 140000) % TAU;
        }
        const tickR = graph.maxWorldR * cam.s + 15;
        if (!(ptr.x >= 0 && Math.abs(ptrDist - tickR) < 16)) {
          perimeterTickAngleRef.current = (perimeterTickAngleRef.current + (dt * TAU) / 240000) % TAU;
        }
        if (lens === "labs" && !(ptr.x >= 0 && ptrDist < R1 * cam.s)) {
          graph.orbitRadii.forEach((orbR, idx) => {
            const dir = idx % 2 === 0 ? 1 : -1;
            orbitRingAnglesRef.current[idx] =
              (orbitRingAnglesRef.current[idx] + dir * ((dt * 5.8) / 1000 / orbR)) % TAU;
          });
        }
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      const fadeAlpha = Math.min(1, 0.35 + Q * 0.65);
      const hovered = hoveredTargetRef.current;
      const hoverClusterIdx =
        hovered?.kind === "cluster"
          ? hovered.idx
          : hovered?.kind === "sub"
            ? hovered.clsIdx
            : hovered?.kind === "star"
              ? hovered.star.yearIdx
              : null;
      const focusClusterIdx = selectedIndex !== null ? selectedIndex : hoverClusterIdx;
      const activeLab =
        highlightedLabId
          ? graph.orbitLabs.find((l) => l.id === highlightedLabId) || null
          : hovered?.kind === "orbit"
            ? hovered.lab
            : null;
      const labItemSet = activeLab ? new Set(activeLab.items.map((x) => x.id)) : null;

      const clusterAlpha = (idx: number) => {
        if (selectedIndex !== null) {
          if (idx === selectedIndex) return 1;
          if (selectedSubIdx !== null) return 0.08;
          return idx === hoverClusterIdx ? 0.58 : 0.22;
        }
        if (focusClusterIdx !== null) {
          if (idx === focusClusterIdx) return 1;
          const isLinked = graph.edges.some(
            (e) => (e.a === focusClusterIdx && e.b === idx) || (e.b === focusClusterIdx && e.a === idx)
          );
          return isLinked ? 0.85 : 0.34;
        }
        return 1;
      };

      const isDesktop = W > 900;
      const hasZoom = selectedIndex !== null;

      // 1. Concentric dotted instrumentation rings (`R0`, `R1`, `R0_STRIP`, outer boundary)
      ctx.save();
      ctx.lineWidth = 1;
      ctx.setLineDash([1.5, 5.5]);
      ctx.strokeStyle = `rgba(${INK_RGB}, ${(0.12 * fadeAlpha * (hasZoom ? 0.42 : 1)).toFixed(3)})`;
      for (const r of [R0 * cam.s, R1 * cam.s, R0_STRIP * cam.s, graph.maxWorldR * cam.s]) {
        ctx.beginPath();
        ctx.arc(originX, originY, Math.max(0, r), 0, TAU);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.restore();

      // 2. Interior co-occurrence quadratic chords + traveling `#ff6a3d` pulses & arrival ripples
      const maxEdgeW = Math.max(1, ...graph.edges.map((e) => e.weight));
      graph.edges.forEach((edge, ei) => {
        const na = graph.clusters[edge.a];
        const nb = graph.clusters[edge.b];
        if (!na || !nb) return;
        const isHot = focusClusterIdx !== null && (edge.a === focusClusterIdx || edge.b === focusClusterIdx);
        const isDimmed = focusClusterIdx !== null && !isHot;
        if (hasZoom && !isHot) return;

        const [ax, ay] = polarToScreen(R1, na.angle);
        const [bx, by] = polarToScreen(R1, nb.angle);
        const [cxCtrl, cyCtrl] = toScreen(edge.ctrlX, edge.ctrlY);

        const baseA = isHot
          ? 0.56 + 0.2 * (edge.weight / maxEdgeW)
          : isDimmed
            ? 0.08
            : 0.08 + 0.19 * (edge.weight / maxEdgeW);
        ctx.strokeStyle = isHot
          ? `rgba(${HOT_RGB}, ${(baseA * fadeAlpha).toFixed(3)})`
          : `rgba(${DIM_RGB}, ${(baseA * fadeAlpha).toFixed(3)})`;
        ctx.lineWidth = isHot ? 1.35 : 0.85;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.quadraticCurveTo(cxCtrl, cyCtrl, bx, by);
        ctx.stroke();

        if (!reducedMotion && (isHot || (focusClusterIdx === null && ei < 18))) {
          const dur = edge.len / 115;
          const cyc = dur + (isHot ? 0.45 : 2.8 + 6 * detHash(ei + 11));
          const phase = (tSec + detHash(ei + 53) * cyc) % cyc;
          const forward = isHot ? edge.a === focusClusterIdx : detHash(ei + 9) > 0.5;
          if (phase < dur) {
            const u = phase / dur;
            const p = forward ? u : 1 - u;
            const inv = 1 - p;
            const px = inv * inv * ax + 2 * inv * p * cxCtrl + p * p * bx;
            const py = inv * inv * ay + 2 * inv * p * cyCtrl + p * p * by;
            const pulseAlpha = fadeAlpha * Math.min(1, 4.5 * Math.sin(Math.PI * u));
            ctx.fillStyle = `rgba(${HOT_RGB}, ${(0.26 * pulseAlpha).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(px, py, 4.6, 0, TAU);
            ctx.fill();
            ctx.fillStyle = `rgba(${HOT_RGB}, ${pulseAlpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(px, py, 2.0, 0, TAU);
            ctx.fill();
          } else if (phase < dur + 0.42) {
            const targetNode = forward ? nb : na;
            const [tx, ty] = polarToScreen(R1, targetNode.angle);
            const rip = (phase - dur) / 0.42;
            ctx.strokeStyle = `rgba(${HOT_RGB}, ${(fadeAlpha * (1 - rip) * 0.85).toFixed(3)})`;
            ctx.lineWidth = 1.25;
            ctx.beginPath();
            ctx.arc(tx, ty, Math.max(4, targetNode.r * cam.s) + 2 + 10 * rip, 0, TAU);
            ctx.stroke();
          }
        }
      });

      // 3. Sector Branches, Dot-Matrix Strips (when zoomed/close) & Barcode Wedges (overview) + Sunburst Discs
      const nextDots: Array<{ x: number; y: number; r: number; item: ResearchItem }> = [];
      const labels: LabelCandidate[] = [];
      const stackedZoomLabels: Array<{
        clsIdx: number;
        subIdx: number;
        sg: SubGroupNode;
        tipX: number;
        tipY: number;
        isHot: boolean;
      }> = [];

      graph.clusters.forEach((cls, cIdx) => {
        const cAlpha = fadeAlpha * clusterAlpha(cIdx);
        const [hx, hy] = polarToScreen(R1, cls.angle);
        const isClsSelected = selectedIndex === cIdx;
        const isClsHot = focusClusterIdx === cIdx;

        cls.subgroups.forEach((sg, sIdx) => {
          const isSubSelected = isClsSelected && selectedSubIdx === sIdx;
          const isSubHovered = hovered?.kind === "sub" && hovered.clsIdx === cIdx && hovered.subIdx === sIdx;
          const isSubHot = isSubSelected || isSubHovered;

          const [bx1, by1] = polarToScreen(R0_STRIP - 4, sg.angle);
          const [cx1, cy1] = polarToScreen(R1 + 26, cls.angle);
          const [cx2, cy2] = polarToScreen(R0_STRIP - 26, sg.angle);

          ctx.strokeStyle = isSubHot
            ? `rgba(${HOT_RGB}, ${cAlpha.toFixed(3)})`
            : `rgba(${INK_RGB}, ${(0.24 * cAlpha).toFixed(3)})`;
          ctx.lineWidth = isSubHot ? 1.45 : 0.85;
          ctx.beginPath();
          ctx.moveTo(hx, hy);
          ctx.bezierCurveTo(cx1, cy1, cx2, cy2, bx1, by1);
          ctx.stroke();

          if (!reducedMotion && cAlpha > 0.35 && sg.bloom < 0.1 && (isClsHot || detHash(cIdx * 13 + sIdx) > 0.55)) {
            const cyc = isClsHot ? 2.2 + detHash(sIdx + 3) * 1.4 : 7 + detHash(cIdx * 7 + sIdx) * 8;
            const ph = (tSec + detHash(cIdx * 19 + sIdx * 5) * cyc) % cyc;
            if (ph < 0.75) {
              const p = ph / 0.75;
              const inv = 1 - p;
              const px = inv ** 3 * hx + 3 * inv ** 2 * p * cx1 + 3 * inv * p ** 2 * cx2 + p ** 3 * bx1;
              const py = inv ** 3 * hy + 3 * inv ** 2 * p * cy1 + 3 * inv * p ** 2 * cy2 + p ** 3 * by1;
              ctx.fillStyle = `rgba(${HOT_RGB}, ${(0.9 * cAlpha * Math.sin(Math.PI * p)).toFixed(3)})`;
              ctx.beginPath();
              ctx.arc(px, py, 1.6, 0, TAU);
              ctx.fill();
            }
          }

          const effAng = sg.angle + effRot;
          const dirX = Math.cos(effAng);
          const dirY = Math.sin(effAng);
          const perpX = -dirY;
          const perpY = dirX;
          const pitchPx = PITCH * cam.s;

          if (sg.bloom > 0.02) {
            // BLOOMED SUNBURST FIBONACCI DISC FOR SELECTED SUBGROUP (`00:41-00:43`)
            const [dCx, dCy] = polarToScreen(sg.discAt, sg.angle);
            const discScreenR = sg.discR * cam.s;
            ctx.save();
            ctx.globalAlpha = sg.bloom;
            ctx.beginPath();
            ctx.arc(dCx, dCy, discScreenR, 0, TAU);
            ctx.fillStyle = "rgba(7, 7, 8, 0.90)";
            ctx.fill();
            ctx.strokeStyle = `rgba(${HOT_RGB}, 0.78)`;
            ctx.lineWidth = 1.3;
            ctx.stroke();

            ctx.setLineDash([2, 4]);
            ctx.beginPath();
            ctx.arc(dCx, dCy, discScreenR + 10, 0, TAU);
            ctx.strokeStyle = `rgba(${DIM_RGB}, 0.4)`;
            ctx.lineWidth = 1;
            ctx.stroke();
            ctx.setLineDash([]);

            const shownN = Math.min(sg.items.length, sg.leafCoords.length / 2);
            const dotR = Math.max(2.0, 2.3 * cam.s);
            for (let li = 0; li < shownN; li++) {
              const it = sg.items[li];
              const lx = sg.leafCoords[li * 2];
              const ly = sg.leafCoords[li * 2 + 1];
              const rlx = lx * cosRot - ly * sinRot;
              const rly = lx * sinRot + ly * cosRot;
              const sx = dCx + rlx * cam.s;
              const sy = dCy + rly * cam.s;
              const hotLeaf = isLandmark(it) || (labItemSet ? labItemSet.has(it.id) : false);
              const isLeafHover = hovered?.kind === "leaf" && hovered.item.id === it.id;

              ctx.fillStyle = isLeafHover
                ? `rgb(${RED_RGB})`
                : hotLeaf
                  ? `rgb(${HOT_RGB})`
                  : it.code
                    ? `rgba(${INK_RGB}, 0.9)`
                    : `rgba(${DIM_RGB}, 0.65)`;
              ctx.beginPath();
              ctx.arc(sx, sy, isLeafHover ? dotR + 2 : dotR, 0, TAU);
              ctx.fill();
              nextDots.push({ x: sx, y: sy, r: dotR + 3, item: it });
            }
            ctx.restore();

            if (!reducedMotion && sg.bloom > 0.9) {
              for (let k = 0; k < Math.min(shownN, 26); k++) {
                const ph = (tSec / 1.9 + detHash(k + 5)) % 1;
                const lx = sg.leafCoords[k * 2];
                const ly = sg.leafCoords[k * 2 + 1];
                const rlx = lx * cosRot - ly * sinRot;
                const rly = lx * sinRot + ly * cosRot;
                const ex = dCx + rlx * cam.s * ph;
                const ey = dCy + rly * cam.s * ph;
                ctx.fillStyle = `rgba(${HOT_RGB}, ${(0.88 * Math.sin(Math.PI * ph)).toFixed(3)})`;
                ctx.beginPath();
                ctx.arc(ex, ey, 1.6, 0, TAU);
                ctx.fill();
              }
            }

            if (sg.bloom > 0.85 && isDesktop) {
              labels.push({
                key: `disc-hdr-${sg.id}`,
                hitTarget: null,
                ax: dCx,
                ay: dCy - discScreenR - 14,
                idText: `${cls.label} · ${sg.shortTag}`,
                nameText: sg.label,
                subText: `${sg.items.length} works`,
                alpha: sg.bloom,
                subHot: true,
                px: 13,
                pr: 3e9,
                dir: 0,
                reach: 0,
                lead: false,
                fix: { x: dCx, y: dCy - discScreenR - 42, side: "center" },
              });

              const maxRows = Math.min(14, shownN);
              const half = Math.ceil(maxRows / 2);
              const leftSlice = sg.items.slice(0, half);
              const rightSlice = sg.items.slice(half, maxRows);
              [leftSlice, rightSlice].forEach((colItems, colSide) => {
                const startY = dCy - ((colItems.length - 1) * 30) / 2;
                colItems.forEach((it, rIdx) => {
                  const itemIdx = colSide === 0 ? rIdx : half + rIdx;
                  const lx = sg.leafCoords[itemIdx * 2];
                  const ly = sg.leafCoords[itemIdx * 2 + 1];
                  const rlx = lx * cosRot - ly * sinRot;
                  const rly = lx * sinRot + ly * cosRot;
                  labels.push({
                    key: `leaf-${it.id}`,
                    hitTarget: { kind: "leaf", item: it },
                    ax: dCx + rlx * cam.s,
                    ay: dCy + rly * cam.s,
                    idText: `${it.labs?.[0] || it.published || "arXiv"} · ${formatMetricBadge(it, "popular")}`,
                    nameText: clampText(formatDisplayTitle(it.title), 36),
                    alpha: sg.bloom,
                    hot: hovered?.kind === "leaf" && hovered.item.id === it.id,
                    px: 10.5,
                    pr: 1e8 - rIdx,
                    dir: 0,
                    reach: 0,
                    fix: {
                      x: colSide === 1 ? dCx + discScreenR + 40 : dCx - discScreenR - 40,
                      y: startY + rIdx * 30,
                      side: colSide === 1 ? "left" : "right",
                    },
                  });
                });
              });
            }
          } else {
            // SUBGROUP RENDERING: DISCRETE LED DOT MATRIX WHEN ZOOMED OR MINIMAL HAIRLINE BARCODE WEDGE IN OVERVIEW!
            const baseR = R0_STRIP;
            const [ox, oy] = polarToScreen(baseR, sg.angle);
            const useDotMatrix = isClsSelected || cam.s > 1.35;

            if (useDotMatrix) {
              const dotSize = Math.max(1.6, 0.46 * pitchPx);
              const zoomCols = Math.max(6, Math.min(14, sg.cols + 4));
              const shownN = Math.min(sg.items.length, zoomCols * sg.rows);
              const midCol = (zoomCols - 1) / 2;
              for (let di = 0; di < shownN; di++) {
                const it = sg.items[di];
                const r = Math.floor(di / zoomCols);
                const c = di % zoomCols - midCol;
                const dx = ox + dirX * (r * pitchPx) + perpX * (c * pitchPx);
                const dy = oy + dirY * (r * pitchPx) + perpY * (c * pitchPx);
                const tier = getImpactTier(it);
                const isLeafH = hovered?.kind === "leaf" && hovered.item.id === it.id;
                const dSize = isLeafH ? dotSize * 1.8 : dotSize * (0.85 + tier * 0.08);

                ctx.fillStyle = isLeafH
                  ? `rgb(${RED_RGB})`
                  : labItemSet && labItemSet.has(it.id)
                    ? `rgb(${HOT_RGB})`
                    : tier === 4
                      ? `rgba(${HOT_RGB}, ${(0.92 * cAlpha).toFixed(3)})`
                      : tier >= 2
                        ? `rgba(${INK_RGB}, ${((isSubHot ? 0.94 : 0.7) * cAlpha).toFixed(3)})`
                        : `rgba(${DIM_RGB}, ${((isSubHot ? 0.72 : 0.42) * cAlpha).toFixed(3)})`;
                ctx.fillRect(dx - dSize / 2, dy - dSize / 2, dSize, dSize);
                if (isClsSelected) nextDots.push({ x: dx, y: dy, r: dSize + 2, item: it });
              }

              // Crisp `[ bracket ]` accent framing highlighted strip (`00:17`–`00:21` screencast)
              if (isSubHot) {
                const endR = (Math.ceil(shownN / zoomCols) + 0.3) * pitchPx;
                const halfB = (zoomCols * 0.5 + 0.6) * pitchPx;
                ctx.strokeStyle = `rgb(${HOT_RGB})`;
                ctx.lineWidth = 1.25;
                ctx.beginPath();
                ctx.moveTo(ox - dirX * 3 - perpX * halfB, oy - dirY * 3 - perpY * halfB);
                ctx.lineTo(ox + dirX * endR - perpX * halfB, oy + dirY * endR - perpY * halfB);
                ctx.lineTo(ox + dirX * endR + perpX * halfB, oy + dirY * endR + perpY * halfB);
                ctx.lineTo(ox - dirX * 3 + perpX * halfB, oy - dirY * 3 + perpY * halfB);
                ctx.closePath();
                ctx.stroke();
              }
            } else {
              // Minimal Architectural Hairline Barcode Wedges matching original HexBrain (`00:00`)!
              const halfW = (sg.cols * pitchPx) / 2;
              const stepRow = Math.max(2, Math.ceil(2.6 / pitchPx));
              const mBoost = cam.s < 0.72 ? 1.42 : 1.15;
              ctx.lineWidth = Math.max(0.65, Math.min(0.9, 0.36 * pitchPx));
              for (let row = 0; row < sg.rows; row += stepRow) {
                const itSample = sg.items[row % sg.items.length];
                const isFlagship = itSample && ((itSample.citations || 0) >= 850 || (itSample.upvotes || 0) >= 48 || (itSample.stars || 0) >= 3500);
                const matchesLab = labItemSet && itSample && labItemSet.has(itSample.id);
                const rx = ox + dirX * (row * pitchPx);
                const ry = oy + dirY * (row * pitchPx);

                if (matchesLab) {
                  ctx.strokeStyle = `rgba(${HOT_RGB}, ${(0.95 * cAlpha).toFixed(3)})`;
                } else if (isFlagship) {
                  ctx.strokeStyle = `rgba(${RED_RGB}, ${(Math.min(1, (isSubHot ? 0.96 : 0.78) * cAlpha * mBoost)).toFixed(3)})`;
                } else if (itSample?.code) {
                  ctx.strokeStyle = `rgba(${INK_RGB}, ${(Math.min(1, (isSubHot ? 0.88 : 0.48) * cAlpha * mBoost)).toFixed(3)})`;
                } else {
                  ctx.strokeStyle = `rgba(${DIM_RGB}, ${(Math.min(1, (isSubHot ? 0.68 : 0.28) * cAlpha * mBoost)).toFixed(3)})`;
                }
                ctx.beginPath();
                ctx.moveTo(rx - perpX * halfW, ry - perpY * halfW);
                ctx.lineTo(rx + perpX * halfW, ry + perpY * halfW);
                ctx.stroke();
              }
            }

            if (isClsSelected && selectedSubIdx === null) {
              const zoomCols = Math.max(6, Math.min(14, sg.cols + 4));
              const tipRad = R0_STRIP + Math.min(sg.rows, Math.ceil(Math.min(180, sg.items.length) / zoomCols)) * PITCH;
              const [tipX, tipY] = polarToScreen(tipRad + 6, sg.angle);
              stackedZoomLabels.push({ clsIdx: cIdx, subIdx: sIdx, sg, tipX, tipY, isHot: isSubHot });
            }
          }
        });

        // Hub Circle Node on R1 + double-ring halo (`00:17–00:22`)
        const nodeR = Math.max(4, cls.r * (cam.s > 1.2 ? Math.min(1.42, cam.s * 0.74) : cam.s));
        ctx.save();
        ctx.globalAlpha = cAlpha;
        ctx.fillStyle = BG_HEX;
        ctx.beginPath();
        ctx.arc(hx, hy, nodeR, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = isClsHot ? `rgb(${HOT_RGB})` : `rgb(${INK_RGB})`;
        ctx.lineWidth = isClsHot ? 1.9 : 1.25;
        ctx.stroke();

        if (isClsSelected || isClsHot) {
          ctx.beginPath();
          ctx.arc(hx, hy, nodeR + 5.5, 0, TAU);
          ctx.strokeStyle = `rgba(${HOT_RGB}, 0.55)`;
          ctx.lineWidth = 1;
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(hx, hy, nodeR * 0.56, 0, TAU);
          ctx.strokeStyle = `rgba(${INK_RGB}, 0.45)`;
          ctx.lineWidth = 0.9;
          ctx.stroke();
        }

        if (nodeR >= 9) {
          ctx.fillStyle = isClsHot ? `rgb(${HOT_RGB})` : `rgb(${INK_RGB})`;
          ctx.font = `500 ${Math.min(11, nodeR * 0.62).toFixed(1)}px ${fontFamily}`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(cls.code.slice(0, 4), hx, hy + 0.5);
        } else {
          ctx.fillStyle = isClsHot ? `rgb(${HOT_RGB})` : `rgb(${INK_RGB})`;
          ctx.beginPath();
          ctx.arc(hx, hy, 1.7, 0, TAU);
          ctx.fill();
        }
        ctx.restore();

        // Cluster Title Below Zoomed Hub Circle (`00:12`, `00:17`, `00:38`!)
        if (isClsSelected && selectedSubIdx === null) {
          labels.push({
            key: `zoom-hub-cap-${cls.id}`,
            hitTarget: null,
            ax: hx,
            ay: hy + nodeR + 18,
            nameText: cls.label,
            subText: `${cls.items.length} works · ${cls.codeCount} code`,
            alpha: 1,
            subHot: true,
            px: 12.5,
            pr: 4e9,
            dir: Math.PI / 2,
            reach: 0,
            lead: false,
            fix: { x: hx, y: hy + nodeR + 22, side: "center" },
          });
        }

        // Overview Cluster Labels (ONLY when in Overview `selectedIndex === null` so ZERO labels overlap zoom!)
        if (selectedIndex === null) {
          const [perimX, perimY] = polarToScreen(graph.maxWorldR, cls.angle);
          const sharedCount =
            focusClusterIdx !== null && focusClusterIdx !== cIdx
              ? graph.edges.find(
                  (e) =>
                    (e.a === focusClusterIdx && e.b === cIdx) || (e.b === focusClusterIdx && e.a === cIdx)
                )?.weight || 0
              : 0;
          const labCount = labItemSet ? cls.items.filter((x) => labItemSet.has(x.id)).length : 0;

          labels.push({
            key: `cls-${cls.id}`,
            hitTarget: { kind: "cluster", idx: cIdx },
            ax: perimX,
            ay: perimY,
            nameText: !isDesktop ? clampText(cls.label, 14) : cls.short,
            subText: activeLab
              ? labCount
                ? `${labCount} from ${activeLab.code}`
                : "0 in this cluster"
              : sharedCount > 0
                ? `${sharedCount} shared`
                : `${cls.items.length} works`,
            alpha: cAlpha * (activeLab && labCount === 0 ? 0.45 : 1),
            hot: isClsHot,
            nameHot: isClsHot,
            subHot: activeLab ? labCount > 0 : sharedCount > 0 || isClsHot,
            px: isDesktop ? 12.2 : 10,
            pr: cls.items.length,
            dir: cls.angle + effRot,
            reach: isDesktop ? 42 : 16,
          });
        }
      });

      // Clean Left-Column Stacked Labels on Zoomed Cluster View (`00:12`, `00:22`, `00:38`!)
      if (stackedZoomLabels.length > 0 && selectedIndex !== null) {
        if (isDesktop) {
          stackedZoomLabels.sort((a, b) => a.tipY - b.tipY);
          const minYBound = 92;
          const maxYBound = H - 36;
          const stepH = Math.min(34, (maxYBound - minYBound) / Math.max(1, stackedZoomLabels.length));
          const midStartY = Math.max(
            minYBound,
            (H / 2) - ((stackedZoomLabels.length - 1) * stepH) / 2
          );
          const labelAnchorX = Math.min(252, W * 0.21);
          stackedZoomLabels.forEach((item, idx) => {
            const ly = midStartY + idx * stepH;
            labels.push({
              key: `sub-stack-${item.sg.id}`,
              hitTarget: { kind: "sub", clsIdx: item.clsIdx, subIdx: item.subIdx },
              ax: item.tipX,
              ay: item.tipY,
              idText: `${item.sg.items.length} works`,
              nameText: clampText(item.sg.label, 28),
              alpha: 1,
              hot: item.isHot,
              nameHot: item.isHot,
              px: 11.5,
              pr: 2e8 + idx,
              dir: Math.PI,
              reach: 0,
              fix: { x: labelAnchorX, y: ly, side: "right" },
            });
          });
        } else {
          stackedZoomLabels.forEach((item) => {
            labels.push({
              key: `sub-m-${item.sg.id}`,
              hitTarget: { kind: "sub", clsIdx: item.clsIdx, subIdx: item.subIdx },
              ax: item.tipX,
              ay: item.tipY,
              nameText: clampText(item.sg.label, 20),
              subText: `${item.sg.items.length}`,
              alpha: 1,
              hot: item.isHot,
              px: 10,
              pr: item.sg.items.length,
              dir: item.sg.angle + effRot,
              reach: 12,
            });
          });
        }
      }

      hitRegionsRef.current.dotItems = nextDots;

      // 4. LENS-SPECIFIC INNER CORE & OUTER CAROUSEL ANIMATIONS
      const nextOrbitHits: Array<{ x: number; y: number; r: number; lab: OrbitLab }> = [];
      const nextTickHits: Array<{ x: number; y: number; tick: TickPaper }> = [];
      const nextStarHits: Array<{ x: number; y: number; star: CoreStar }> = [];

      if (lens === "labs") {
        ctx.save();
        ctx.setLineDash([1.2, 4.8]);
        ctx.strokeStyle = `rgba(${INK_RGB}, ${(0.14 * fadeAlpha).toFixed(3)})`;
        ctx.lineWidth = 1;
        for (const r of graph.orbitRadii) {
          ctx.beginPath();
          ctx.arc(originX, originY, r * cam.s, 0, TAU);
          ctx.stroke();
        }
        ctx.setLineDash([]);

        graph.orbitLabs.forEach((lab) => {
          const rotOffset = orbitRingAnglesRef.current[lab.orbitIdx] || 0;
          const ang = lab.baseAngle + rotOffset;
          const [lx, ly] = polarToScreen(lab.r, ang);
          const rad = Math.max(7.5, Math.min(13, 8.5 * Math.min(cam.s, 1.35)));
          const isHot = activeLab?.id === lab.id;

          if (lx > -rad && lx < W + rad && ly > -rad && ly < H + rad) {
            ctx.fillStyle = isHot ? `rgb(${HOT_RGB})` : "#16161a";
            ctx.beginPath();
            ctx.arc(lx, ly, rad, 0, TAU);
            ctx.fill();
            ctx.strokeStyle = isHot ? `rgb(${HOT_RGB})` : `rgba(${INK_RGB}, ${(0.65 * fadeAlpha).toFixed(3)})`;
            ctx.lineWidth = isHot ? 1.8 : 1;
            ctx.stroke();

            ctx.fillStyle = isHot ? BG_HEX : `rgb(${INK_RGB})`;
            ctx.font = `500 ${Math.max(6.5, rad * 0.56).toFixed(1)}px ${fontFamily}`;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(lab.code.slice(0, 4), lx, ly + 0.5);

            nextOrbitHits.push({ x: lx, y: ly, r: rad + 3, lab });
            if (isHot) {
              labels.push({
                key: `orbit-in-${lab.id}`,
                hitTarget: { kind: "orbit", lab },
                ax: lx,
                ay: ly,
                idText: `${lab.region} Research`,
                nameText: lab.label,
                subText: `${lab.items.length} works · ${lab.codeCount} code`,
                alpha: 1,
                hot: true,
                subHot: true,
                px: 12,
                pr: 5e9,
                dir: Math.atan2(ly - originY, lx - originX),
                reach: rad + 12,
              });
            }
          }
        });
        ctx.restore();
      } else if (lens === "years") {
        ctx.save();
        graph.coreStars.forEach((star, si) => {
          const [sx, sy] = toScreen(star.x, star.y);
          if (sx < -8 || sx > W + 8 || sy < -8 || sy > H + 8) return;
          nextStarHits.push({ x: sx, y: sy, star });
          const isHot = hovered?.kind === "star" && hovered.star.id === star.id;
          const twinkle = reducedMotion ? 0.9 : 0.62 + 0.38 * Math.sin(tSec * (0.7 + 1.4 * detHash(si)) + detHash(si + 9) * TAU);
          const dotR = Math.max(1.3, 2.7 * Math.min(cam.s, 1.4));

          if (isHot) {
            const cls = graph.clusters[star.yearIdx];
            if (cls) {
              const [hx, hy] = polarToScreen(R1, cls.angle);
              ctx.strokeStyle = `rgba(${RED_RGB}, 0.85)`;
              ctx.lineWidth = 1.1;
              ctx.beginPath();
              ctx.moveTo(sx, sy);
              ctx.lineTo(hx, hy);
              ctx.stroke();
            }
            labels.push({
              key: `star-${star.id}`,
              hitTarget: { kind: "star", star },
              ax: sx,
              ay: sy,
              idText: `${star.item.labs?.[0] || star.item.published || "Paper"}`,
              nameText: clampText(formatDisplayTitle(star.item.title), 40),
              subText: "Click to inspect paper & code",
              alpha: 1,
              hot: true,
              subHot: true,
              px: 11.5,
              pr: 5e9,
              dir: Math.atan2(sy - originY, sx - originX) + Math.PI,
              reach: 16,
            });
          }

          ctx.fillStyle = star.hot
            ? `rgba(${RED_RGB}, ${(fadeAlpha * twinkle).toFixed(3)})`
            : `rgba(${HOT_RGB}, ${(fadeAlpha * twinkle * 0.85).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(sx, sy, isHot ? dotR + 2.2 : dotR, 0, TAU);
          ctx.fill();
        });
        ctx.restore();
      } else if (!hasZoom && W >= 1180) {
        const outerOrbR = graph.maxWorldR * cam.s + 166;
        ctx.save();
        ctx.strokeStyle = `rgba(${INK_RGB}, ${(0.22 * fadeAlpha).toFixed(3)})`;
        ctx.setLineDash([1.2, 5.2]);
        for (const base of [0, Math.PI]) {
          ctx.beginPath();
          ctx.arc(originX, originY, outerOrbR, base - 0.56, base + 0.56);
          ctx.stroke();
        }
        ctx.setLineDash([]);

        graph.orbitLabs.forEach((lab, idx) => {
          let r = (idx * (TAU / graph.orbitLabs.length) + outerCarouselAngleRef.current) % TAU;
          if (r > Math.PI) r -= TAU;
          const distSide = Math.min(Math.abs(r), Math.PI - Math.abs(r));
          if (distSide > 0.52) return;

          const lx = originX + Math.cos(r) * outerOrbR;
          const ly = originY + Math.sin(r) * outerOrbR;
          const edgeFade = Math.min(1, (0.52 - distSide) / 0.12);
          const isHot = activeLab?.id === lab.id;
          const rad = isHot ? 15 : 12.5;

          ctx.globalAlpha = fadeAlpha * edgeFade;
          ctx.fillStyle = isHot ? `rgb(${HOT_RGB})` : "#16161a";
          ctx.beginPath();
          ctx.arc(lx, ly, rad, 0, TAU);
          ctx.fill();
          ctx.strokeStyle = isHot ? `rgb(${HOT_RGB})` : `rgba(${INK_RGB}, 0.58)`;
          ctx.lineWidth = isHot ? 1.8 : 1.05;
          ctx.stroke();

          ctx.fillStyle = isHot ? BG_HEX : `rgb(${INK_RGB})`;
          ctx.font = `500 ${isHot ? 9 : 8}px ${fontFamily}`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(lab.code.slice(0, 4), lx, ly + 0.5);
          ctx.globalAlpha = 1;

          nextOrbitHits.push({ x: lx, y: ly, r: rad + 4, lab });
          if (isHot) {
            labels.push({
              key: `outer-orbit-${lab.id}`,
              hitTarget: { kind: "orbit", lab },
              ax: lx,
              ay: ly - rad,
              nameText: lab.label,
              nameHot: true,
              subText: `${lab.items.length} works · click to highlight footprint`,
              subHot: true,
              alpha: 1,
              hot: true,
              px: 11.5,
              pr: 5e9,
              dir: -Math.PI / 2,
              reach: 10,
            });
          }
        });
        ctx.restore();
      }

      // 5. CONTINUOUS ROTATING PERIMETER ID TICK RING (`topics` overview)
      if (lens === "topics" && !hasZoom && isDesktop && graph.tickPapers.length > 0) {
        const tickR = graph.maxWorldR * cam.s + 14;
        graph.tickPapers.forEach((tp, idx) => {
          const ang = -Math.PI / 2 + (idx * TAU) / graph.tickPapers.length + perimeterTickAngleRef.current + effRot;
          const tx = originX + Math.cos(ang) * tickR;
          const ty = originY + Math.sin(ang) * tickR;
          const isHot = hovered?.kind === "tick" && hovered.tick.id === tp.id;
          const deg = (ang * 180) / Math.PI + (Math.sin(ang) > 0 ? -90 : 90);

          labels.push({
            key: `tick-${tp.id}`,
            hitTarget: { kind: "tick", tick: tp },
            ax: tx,
            ay: ty,
            nameText: tp.shortLabel,
            alpha: fadeAlpha * (isHot ? 1 : tp.hot ? 0.56 : 0.34),
            hot: isHot,
            nameHot: isHot,
            px: 8.5,
            pr: -100,
            dir: ang,
            reach: 0,
            lead: false,
            fix: { x: tx, y: ty, side: "center" },
            rotateDeg: deg,
          });
          nextTickHits.push({ x: tx, y: ty, tick: tp });
        });
      }

      hitRegionsRef.current.orbitLabs = nextOrbitHits;
      hitRegionsRef.current.tickMarks = nextTickHits;
      hitRegionsRef.current.coreStars = nextStarHits;

      // 6. COLLISION-FREE SVG LABEL PLACEMENT ENGINE
      const occupiedRects: Array<[number, number, number, number]> = [];
      if (!hasZoom && isDesktop) {
        occupiedRects.push([16, H - 195, 360, H - 16]);
        occupiedRects.push([W - 580, H - 145, W - 20, H - 16]);
        // Reserve orbiting Lab carousel icon discs so cluster labels never collide with them
        for (const o of nextOrbitHits) {
          occupiedRects.push([o.x - o.r - 12, o.y - o.r - 12, o.x + o.r + 12, o.y + o.r + 12]);
        }
      }
      if (hasZoom && isDesktop) {
        occupiedRects.push([W - 436, 0, W, H]);
      }

      const rectOverlaps = (r: [number, number, number, number]) =>
        occupiedRects.some((o) => r[0] < o[2] && r[2] > o[0] && r[1] < o[3] && r[3] > o[1]);

      labels.sort((a, b) => Number(Boolean(b.hot)) - Number(Boolean(a.hot)) || b.pr - a.pr);

      const placed: Array<{
        L: LabelCandidate;
        ex: number;
        ey: number;
        rect: [number, number, number, number];
        side: "left" | "right" | "center";
        tx: number;
        y0: number;
      }> = [];

      const safeTop = isDesktop ? 76 : 168;
      const safeBottom = hasZoom && !isDesktop ? H * 0.48 - 6 : H - (isDesktop ? 18 : 155);
      const safeRight = hasZoom && isDesktop ? W - 438 : W - 10;

      for (let i = 0; i < labels.length && i < 240; i++) {
        const L = labels[i];
        ctx.font = `400 ${L.px}px ${fontFamily}`;
        const nameW = ctx.measureText(L.nameText).width + L.nameText.length * L.px * 0.02;
        const subW = L.subText ? ctx.measureText(L.subText).width * 0.85 : 0;
        const idW = L.idText ? ctx.measureText(L.idText).width * 0.82 : 0;
        const boxW = Math.max(nameW, subW, idW, 24);
        const boxH = L.px + (L.idText ? 11 : 0) + (L.subText ? 12 : 0);

        if (L.fix) {
          const left = L.fix.side === "center" ? L.fix.x - boxW / 2 : L.fix.side === "right" ? L.fix.x - boxW : L.fix.x;
          const top = L.fix.y - boxH / 2;
          const rect: [number, number, number, number] = [left - 2, top - 2, left + boxW + 2, top + boxH + 2];
          if (L.rotateDeg === undefined) occupiedRects.push(rect);
          placed.push({
            L,
            ex: L.fix.x + (L.fix.side === "left" ? -6 : L.fix.side === "right" ? 6 : 0),
            ey: L.fix.y,
            rect,
            side: L.fix.side,
            tx: L.fix.x,
            y0: top,
          });
          continue;
        }

        const tries = L.hot ? 1 : 9;
        for (let t = 0; t < tries; t++) {
          const radOffset = L.reach + [0, 18, 36, 56][Math.floor(t / 3)];
          const angOffset = L.dir + [0, 0.36, -0.36][t % 3];
          const ca = Math.cos(angOffset);
          const sa = Math.sin(angOffset);
          const dx = L.ax + ca * radOffset;
          const dy = L.ay + sa * radOffset;
          const side: "left" | "right" | "center" = ca > 0.28 ? "left" : ca < -0.28 ? "right" : "center";
          const left = side === "left" ? dx + 5 : side === "right" ? dx - 5 - boxW : dx - boxW / 2;
          const top = side === "center" ? (sa > 0 ? dy + 4 : dy - 4 - boxH) : dy - boxH / 2;
          const rect: [number, number, number, number] = [left - 4, top - 3, left + boxW + 4, top + boxH + 3];

          if (
            !L.hot &&
            (left < 6 || left + boxW > safeRight || top < safeTop || top + boxH > safeBottom || rectOverlaps(rect))
          ) {
            continue;
          }
          occupiedRects.push(rect);
          placed.push({
            L,
            ex: dx,
            ey: dy,
            rect,
            side,
            tx: side === "left" ? left : side === "right" ? left + boxW : left + boxW / 2,
            y0: top,
          });
          break;
        }
      }

      hitRegionsRef.current.labelRects = placed
        .filter((p) => p.L.hitTarget && p.L.rotateDeg === undefined)
        .map((p) => ({ rect: p.rect, target: p.L.hitTarget }));

      let textCursor = 0;
      const pushSvgText = (
        txt: string,
        x: number,
        y: number,
        alpha: number,
        px: number,
        align: "left" | "right" | "center",
        rgb: string,
        rotDeg?: number
      ) => {
        if (alpha < 0.03 || !txt) return;
        let el = textPool[textCursor];
        if (!el) {
          el = document.createElementNS("http://www.w3.org/2000/svg", "text");
          svgEl.appendChild(el);
          textPool.push(el);
        }
        textCursor++;
        const anchor = align === "center" ? "middle" : align === "right" ? "end" : "start";
        el.textContent = txt;
        el.setAttribute("x", x.toFixed(1));
        el.setAttribute("y", y.toFixed(1));
        el.setAttribute("font-size", px.toFixed(1));
        el.setAttribute("text-anchor", anchor);
        el.setAttribute("fill", `rgb(${rgb})`);
        el.setAttribute("opacity", Math.min(1, alpha).toFixed(2));
        if (rotDeg !== undefined) {
          el.setAttribute("transform", `rotate(${rotDeg.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)})`);
        } else if (el.hasAttribute("transform")) {
          el.removeAttribute("transform");
        }
      };

      for (const p of placed) {
        const L = p.L;
        if (L.lead !== false) {
          ctx.strokeStyle = L.hot ? `rgb(${HOT_RGB})` : `rgba(${INK_RGB}, ${(0.28 * L.alpha).toFixed(3)})`;
          ctx.setLineDash([3, 2]);
          ctx.beginPath();
          ctx.moveTo(L.ax, L.ay);
          ctx.lineTo(p.ex, p.ey);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        if (L.hot && !L.fix) {
          ctx.fillStyle = "rgba(7, 7, 8, 0.92)";
          ctx.fillRect(p.rect[0], p.rect[1], p.rect[2] - p.rect[0], p.rect[3] - p.rect[1]);
        }

        let cyPos = p.y0;
        if (L.idText) {
          pushSvgText(
            L.idText,
            p.tx,
            cyPos + 8,
            L.alpha * (L.hot ? 0.95 : 0.56),
            9.2,
            p.side,
            L.hot ? HOT_RGB : INK_RGB,
            L.rotateDeg
          );
          cyPos += 11;
        }
        pushSvgText(
          L.nameText,
          p.tx,
          cyPos + L.px - 1,
          L.alpha * (L.hot ? 1 : 0.9),
          L.px,
          p.side,
          L.nameHot || L.hot ? HOT_RGB : INK_RGB,
          L.rotateDeg
        );
        if (L.subText) {
          pushSvgText(
            L.subText,
            p.tx,
            cyPos + L.px + 11,
            L.alpha * (L.subHot || L.hot ? 0.95 : 0.54),
            9.5,
            p.side,
            L.subHot ? HOT_RGB : INK_RGB,
            L.rotateDeg
          );
        }
      }

      // 7. LIVE POINTER CROSSHAIRS + MONOSPACE COORDINATES (`00:08`, `00:09`)
      if (ptr.x > 0 && ptr.x < W && ptr.y > 0 && ptr.y < H && !dragRef.current.active) {
        ctx.fillStyle = `rgba(${INK_RGB}, 0.065)`;
        ctx.fillRect(ptr.x, 0, 1, H);
        ctx.fillRect(0, ptr.y, W, 1);

        if (!hovered && isDesktop) {
          const [wx, wy] = screenToWorld(ptr.x, ptr.y);
          const fmtCoord = (n: number) => `${n < 0 ? "-" : ""}${String(Math.abs(Math.round(n))).padStart(4, "0")}`;
          pushSvgText(
            `x ${fmtCoord(wx)} y ${fmtCoord(wy)}`,
            Math.min(ptr.x + 8, W - 108),
            Math.min(ptr.y + 14, H - 8),
            0.34,
            10,
            "left",
            INK_RGB
          );
        }
      }

      for (let k = textCursor; k < textPool.length; k++) {
        textPool[k].setAttribute("opacity", "0");
      }

      raf = window.requestAnimationFrame(renderFrame);
    };

    raf = window.requestAnimationFrame(renderFrame);
    return () => {
      window.cancelAnimationFrame(raf);
      while (svgEl.firstChild) svgEl.removeChild(svgEl.firstChild);
    };
  }, [size, graph, lens, selectedIndex, selectedClusterId, selectedSubIdx, highlightedLabId]);

  const hitTestPointer = (sx: number, sy: number): LabelCandidate["hitTarget"] => {
    const { dotItems, orbitLabs, labelRects, coreStars, tickMarks } = hitRegionsRef.current;

    for (const d of dotItems) {
      if (Math.hypot(sx - d.x, sy - d.y) < d.r + 3) return { kind: "leaf", item: d.item };
    }
    for (const o of orbitLabs) {
      if (Math.hypot(sx - o.x, sy - o.y) < o.r + 3) return { kind: "orbit", lab: o.lab };
    }
    for (const lr of labelRects) {
      if (sx >= lr.rect[0] && sx <= lr.rect[2] && sy >= lr.rect[1] && sy <= lr.rect[3]) return lr.target;
    }
    for (const st of coreStars) {
      if (Math.hypot(sx - st.x, sy - st.y) < 9) return { kind: "star", star: st.star };
    }
    for (const tk of tickMarks) {
      if (Math.hypot(sx - tk.x, sy - tk.y) < 14) return { kind: "tick", tick: tk.tick };
    }

    const cam = camRef.current;
    const Q = smoothstep((performance.now() - introStartRef.current) / 1400);
    const effRot = cam.rot - (1 - Q) * 0.45;
    const cosR = Math.cos(effRot);
    const sinR = Math.sin(effRot);
    const rx = (sx - cam.ax) / cam.s + cam.x;
    const ry = (sy - cam.ay) / cam.s + cam.y;
    const wx = rx * cosR + ry * sinR;
    const wy = -rx * sinR + ry * cosR;
    const dist = Math.hypot(wx, wy);
    const ang = Math.atan2(wy, wx);

    if (dist < R1 - 24 || dist > graph.maxWorldR + 30) return null;

    let bestCluster = -1;
    let minAngDiff = Infinity;
    graph.clusters.forEach((cls, idx) => {
      const d = Math.abs(angleDiff(ang, cls.angle));
      if (d <= cls.span * 0.56 && d < minAngDiff) {
        minAngDiff = d;
        bestCluster = idx;
      }
    });
    if (bestCluster < 0) return null;

    const cls = graph.clusters[bestCluster];
    if (selectedIndex === bestCluster && dist > R1 + 16) {
      let bestSub = -1;
      let bestD = Infinity;
      cls.subgroups.forEach((sg, si) => {
        const d = Math.abs(angleDiff(ang, sg.angle));
        if (d < bestD && d < 0.25) {
          bestD = d;
          bestSub = si;
        }
      });
      if (bestSub >= 0) return { kind: "sub", clsIdx: bestCluster, subIdx: bestSub };
    }

    return { kind: "cluster", idx: bestCluster };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    dragRef.current = {
      active: true,
      sx: e.clientX,
      sy: e.clientY,
      ox: targetCamRef.current.x,
      oy: targetCamRef.current.y,
      moved: false,
    };
    setCursorStyle("grabbing");
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    pointerRef.current = { x: mx, y: my };

    if (dragRef.current.active) {
      const dx = e.clientX - dragRef.current.sx;
      const dy = e.clientY - dragRef.current.sy;
      if (Math.hypot(dx, dy) > 4) dragRef.current.moved = true;
      if (dragRef.current.moved) {
        const panScale = targetCamRef.current.s;
        const rot = camRef.current.rot;
        const c = Math.cos(rot);
        const s = Math.sin(rot);
        const rdx = -dx / panScale;
        const rdy = -dy / panScale;
        targetCamRef.current.x = camRef.current.x = dragRef.current.ox + (rdx * c + rdy * s);
        targetCamRef.current.y = camRef.current.y = dragRef.current.oy + (-rdx * s + rdy * c);
      }
      return;
    }

    const hit = hitTestPointer(mx, my);
    hoveredTargetRef.current = hit;
    setCursorStyle(hit ? "pointer" : "grab");
    if (hit?.kind === "leaf") {
      setHoverInfo(formatDisplayTitle(hit.item.title));
      setHoveredDot({ item: hit.item, x: mx, y: my });
    } else if (hit?.kind === "star") {
      setHoverInfo(formatDisplayTitle(hit.star.item.title));
      setHoveredDot({ item: hit.star.item, x: mx, y: my });
    } else if (hit?.kind === "tick") {
      setHoverInfo(`${hit.tick.shortLabel} · ${formatDisplayTitle(hit.tick.item.title)}`);
      setHoveredDot({ item: hit.tick.item, x: mx, y: my });
    } else {
      setHoverInfo("");
      if (hoveredDot) setHoveredDot(null);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const wasMoved = dragRef.current.moved;
    dragRef.current.active = false;
    setCursorStyle(hoveredTargetRef.current ? "pointer" : "grab");

    if (wasMoved) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const hit = hitTestPointer(e.clientX - rect.left, e.clientY - rect.top);
    if (!hit) {
      if (selectedSubIdx !== null) setSelectedSubIdx(null);
      else if (selectedClusterId) onSelectCluster(null);
      else if (highlightedLabId) setHighlightedLabId(null);
      return;
    }

    if (hit.kind === "leaf") {
      onInspectItem(hit.item);
    } else if (hit.kind === "star") {
      onInspectItem(hit.star.item);
    } else if (hit.kind === "tick") {
      onInspectItem(hit.tick.item);
    } else if (hit.kind === "orbit") {
      setHighlightedLabId((cur) => (cur === hit.lab.id ? null : hit.lab.id));
    } else if (hit.kind === "sub") {
      onSelectCluster(graph.clusters[hit.clsIdx].id);
      setSelectedSubIdx((cur) => (cur === hit.subIdx ? null : hit.subIdx));
    } else if (hit.kind === "cluster") {
      const targetId = graph.clusters[hit.idx]?.id;
      if (targetId) {
        if (selectedClusterId === targetId && selectedSubIdx !== null) {
          setSelectedSubIdx(null);
        } else {
          onSelectCluster(selectedClusterId === targetId ? null : targetId);
        }
      }
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    targetCamRef.current.s = Math.max(0.35, Math.min(3.8, targetCamRef.current.s * factor));
  };

  const drawerItems = activeSubGroup ? activeSubGroup.items : activeCluster?.items || [];

  return (
    <div ref={containerRef} className="fixed inset-0 overflow-hidden bg-hb-bg select-none">
      {/* FULL-BLEED INTERACTIVE RADIAL CANVAS */}
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => {
          dragRef.current.active = false;
          pointerRef.current = { x: -1, y: -1 };
          hoveredTargetRef.current = null;
          setHoverInfo("");
          setHoveredDot(null);
        }}
        onWheel={handleWheel}
        className={cn(
          "block h-full w-full touch-none",
          cursorStyle === "pointer" ? "cursor-pointer" : cursorStyle === "grabbing" ? "cursor-grabbing" : "cursor-grab"
        )}
      />

      {/* POOLED VECTOR TEXT LAYER */}
      <svg
        ref={svgRef}
        width={size.w}
        height={size.h}
        viewBox={`0 0 ${size.w} ${size.h}`}
        className="pointer-events-none absolute inset-0"
      />

      {/* FLOATING PAPER TOOLTIP ON DOT / TICK / STAR HOVER */}
      {hoveredDot && (
        <div
          style={{
            left: Math.min(size.w - 280, Math.max(12, hoveredDot.x + 14)),
            top: Math.max(82, hoveredDot.y - 44),
          }}
          className="pointer-events-none fixed z-40 max-w-[265px] rounded-[7px] border border-hb-line bg-hb-inset px-3 py-2 shadow-[0_14px_34px_rgba(0,0,0,0.68)]"
        >
          <div className="text-[12px] text-hb-ink leading-snug line-clamp-2">
            {formatDisplayTitle(hoveredDot.item.title)}
          </div>
          <div className="mt-1 text-[10.5px] text-hb-hot hb-mono-half">
            {hoveredDot.item.labs?.[0] || hoveredDot.item.published || "arXiv"} · {formatMetricBadge(hoveredDot.item, "popular")}
          </div>
        </div>
      )}

      {/* TOP-LEFT LENS SWITCHER (`Topics | Policies | Frameworks | Labs | Years`) */}
      <div
        className={cn(
          "pointer-events-auto absolute z-20 inline-flex max-w-[calc(100vw-2rem)] overflow-x-auto items-center gap-0.5 rounded-[7px] bg-hb-raise p-[2px] transition-opacity duration-300",
          "left-1/2 -translate-x-1/2 top-[134px] lg:left-9 lg:translate-x-0 lg:top-[76px]",
          activeCluster && "opacity-0 pointer-events-none"
        )}
      >
        {(
          [
            { id: "topics", label: "Topics" },
            { id: "policies", label: "Policies" },
            { id: "frameworks", label: "Frameworks" },
            { id: "labs", label: "Labs" },
            { id: "years", label: "Years" },
          ] as const
        ).map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => {
              onSelectCluster(null);
              onChangeLens(opt.id);
            }}
            className={cn(
              "h-[25px] rounded-[5px] px-2.5 text-[11.5px] transition-colors whitespace-nowrap",
              lens === opt.id ? "bg-hb-ink text-hb-bg" : "text-hb-dim hover:text-hb-ink"
            )}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* BOTTOM-LEFT EDITORIAL OVERLAY — SMOOTH FADE OUT ON ZOOM */}
      <section
        className={cn(
          "pointer-events-auto absolute bottom-5 sm:bottom-7 left-4 right-4 sm:right-auto sm:left-9 z-20 sm:max-w-[330px] text-[12.5px] sm:text-[13px] leading-[1.38] transition-all duration-400",
          activeCluster && "opacity-0 pointer-events-none translate-y-2"
        )}
        style={{ background: "radial-gradient(ellipse at 30% 60%, #070708 48%, transparent 84%)" }}
      >
        <h1 className="text-[13px] font-normal text-hb-ink mb-1.5">
          Physical AI Research Intelligence
        </h1>
        <p className="text-[12.5px] text-hb-dim mb-2">
          {allItems.length} English papers &amp; repos across China, USA, Europe, RL, VLAs &amp; Sim-to-Real.{" "}
          <button
            type="button"
            onClick={() => {
              if (graph.clusters[0]) onSelectCluster(graph.clusters[0].id);
            }}
            className="text-hb-ink underline decoration-hb-dim underline-offset-[3px] hover:text-hb-hot hover:decoration-hb-hot"
          >
            Explore the map
          </button>{" "}
          or{" "}
          <button
            type="button"
            onClick={onOpenSearch}
            className="text-hb-ink underline decoration-hb-dim underline-offset-[3px] hover:text-hb-hot hover:decoration-hb-hot"
          >
            search the library
          </button>
          .
        </p>
        <div className="flex flex-wrap items-center gap-3 text-[11.5px] sm:text-[12px] hb-mono-half">
          <button type="button" onClick={() => onChangeView("dashboard")} className="text-hb-ink underline decoration-hb-dim underline-offset-[3px] hover:text-hb-hot">
            Dashboard
          </button>
          <button type="button" onClick={() => onChangeView("browse")} className="text-hb-ink underline decoration-hb-dim underline-offset-[3px] hover:text-hb-hot">
            Browse
          </button>
          <button type="button" onClick={() => onChangeView("global")} className="text-hb-ink underline decoration-hb-dim underline-offset-[3px] hover:text-hb-hot">
            Global
          </button>
          <button type="button" onClick={() => onChangeView("queue")} className="text-hb-ink underline decoration-hb-dim underline-offset-[3px] hover:text-hb-hot">
            Analytics
          </button>
        </div>
      </section>

      {/* BOTTOM-RIGHT 5-COLUMN STACKED STATS — SMOOTH FADE OUT ON ZOOM */}
      <div
        className={cn(
          "pointer-events-none fixed bottom-7 right-9 z-10 hidden lg:grid grid-cols-5 gap-x-5 gap-y-1 text-right hb-mono-half transition-all duration-400",
          activeCluster && "opacity-0 translate-y-2"
        )}
      >
        {[
          { label: "papers", value: allItems.length.toLocaleString() },
          { label: "global labs", value: "12+" },
          { label: "open code", value: graph.openCodeTotal.toLocaleString() },
          { label: "streams", value: "8" },
          { label: "this week", value: recentCount.toLocaleString() },
        ].map((st) => (
          <div key={st.label} className="flex flex-col-reverse">
            <span className="text-[11px] text-hb-dim">{st.label}</span>
            <b className="text-[17px] font-normal text-hb-ink hb-mono">{st.value}</b>
          </div>
        ))}
        <div className="col-span-5 text-[11px] text-hb-dim mt-1 truncate max-w-[460px] ml-auto">
          {hoverInfo || (highlightedLabId ? "Showing lab footprint across all sectors. Click empty space to clear." : "Each strip is a sub-topic and every dot is a paper. Click a cluster to rotate & zoom.")}
        </div>
      </div>

      {/* SLIDE-OVER INSPECTOR DRAWER (DESKTOP RIGHT / MOBILE BOTTOM SHEET) */}
      <aside
        aria-hidden={!activeCluster}
        className={cn(
          "fixed z-30 bg-hb-bg px-5 sm:px-8 py-5 pb-10 overflow-y-auto transition-transform duration-500 ease-[cubic-bezier(0.2,0.7,0.2,1)]",
          "inset-x-0 bottom-0 h-[52vh] border-t border-hb-line",
          "lg:left-auto lg:right-0 lg:top-[84px] lg:bottom-0 lg:h-auto lg:w-[430px] lg:border-t-0 lg:border-l lg:border-hb-line",
          activeCluster
            ? "translate-y-0 lg:translate-x-0"
            : "translate-y-full lg:translate-y-0 lg:translate-x-full pointer-events-none"
        )}
      >
        {activeCluster && (
          <>
            <div className="flex items-start justify-between gap-3 mb-2">
              <div className="hb-kicker flex-1">
                <span>
                  {activeCluster.code} · {activeCluster.groupTag}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (selectedSubIdx !== null) setSelectedSubIdx(null);
                  else onSelectCluster(null);
                }}
                className="rounded-[5px] bg-hb-raise p-1 text-hb-dim hover:bg-hb-line hover:text-hb-ink"
                aria-label="Close inspector"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {activeSubGroup && (
              <button
                type="button"
                onClick={() => setSelectedSubIdx(null)}
                className="mb-2 inline-flex items-center gap-1 text-[11.5px] text-hb-hot hover:underline hb-mono-half"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Back to {activeCluster.label}
              </button>
            )}

            <h2 className="text-[22px] sm:text-[24px] font-normal tracking-tight text-hb-ink leading-tight">
              {activeSubGroup ? activeSubGroup.label : activeCluster.label}
            </h2>
            <p className="mt-1 text-[12px] text-hb-hot hb-mono-half">
              {drawerItems.length} tracked items · {drawerItems.filter((x) => Boolean(x.code)).length} with open code
            </p>

            <div className="mt-4 mb-5 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onBrowseCluster(activeCluster.filterPatch)}
                className="inline-flex h-8 items-center gap-1.5 rounded-[7px] bg-hb-ink px-3.5 text-[12.5px] text-hb-bg hover:bg-hb-hot transition-colors"
              >
                <span>See all in Browse</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {!activeSubGroup && activeCluster.subgroups.length > 0 && (
              <div className="mb-6">
                <div className="hb-kicker mb-2">Sub-clusters in this sector</div>
                <div className="space-y-1">
                  {activeCluster.subgroups.map((sg, si) => (
                    <button
                      key={sg.id}
                      type="button"
                      onClick={() => setSelectedSubIdx(si)}
                      className="group flex w-full items-baseline gap-2 py-1 text-left text-[13px]"
                    >
                      <span className="text-hb-ink group-hover:text-hb-hot transition-colors truncate">{sg.label}</span>
                      <span className="hb-dotted-leader" />
                      <span className="text-[11.5px] text-hb-dim group-hover:text-hb-hot hb-mono">{sg.items.length}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="mb-6">
              <div className="hb-kicker mb-2">
                {activeSubGroup ? `Papers in ${activeSubGroup.label}` : "Notable papers & code"}
              </div>
              <div className="divide-y divide-hb-line border-t border-hb-line">
                {drawerItems.slice(0, activeSubGroup ? 14 : 7).map((it) => (
                  <button
                    key={it.id}
                    type="button"
                    onClick={() => onInspectItem(it)}
                    className="group flex w-full items-baseline justify-between gap-3 py-2.5 text-left transition-colors"
                  >
                    <span className="text-[13.5px] text-hb-ink group-hover:text-hb-hot line-clamp-2">
                      {formatDisplayTitle(it.title)}
                    </span>
                    <span className="shrink-0 text-[11.5px] text-hb-dim hb-mono">
                      {formatMetricBadge(it, "popular")}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {!activeSubGroup && connectedNeighbors.length > 0 && (
              <div>
                <div className="hb-kicker mb-2">Appears together with</div>
                <div className="space-y-1">
                  {connectedNeighbors.map(({ cluster, shared }) => (
                    <button
                      key={cluster.id}
                      type="button"
                      onClick={() => onSelectCluster(cluster.id)}
                      className="group flex w-full items-baseline gap-2 py-1 text-left text-[13px]"
                    >
                      <span className="text-hb-ink group-hover:text-hb-hot">{cluster.label}</span>
                      <span className="hb-dotted-leader" />
                      <span className="text-[11.5px] text-hb-dim hb-mono">{shared} shared</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </aside>
    </div>
  );
}
