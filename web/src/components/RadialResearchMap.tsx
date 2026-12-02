import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, X } from "lucide-react";
import { formatDisplayTitle, formatMetricBadge, matchesStream } from "@/lib/research";
import type { ResearchItem, UserItemMeta } from "@/lib/types";
import { cn } from "@/lib/utils";
import type { AppView } from "@/components/HexChrome";

export type MapLens = "topics" | "labs" | "methods";

interface ClusterNode {
  id: string;
  label: string;
  groupTag?: string;
  items: ResearchItem[];
  codeCount: number;
  filterPatch: { area?: string; topic?: string; method?: string; stream?: string; q?: string };
}

interface EdgeLink {
  a: number;
  b: number;
  weight: number;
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

const LAB_NODES: Array<{ id: string; label: string; region: string; rx: RegExp; q: string }> = [
  { id: "lab:unitree", label: "Unitree", region: "China", rx: /\bunitree\b/i, q: "Unitree" },
  { id: "lab:tsinghua", label: "Tsinghua", region: "China", rx: /\b(tsinghua|thu-ml|thu-air|rdt-1b)\b/i, q: "Tsinghua" },
  { id: "lab:shanghai", label: "Shanghai AI Lab", region: "China", rx: /\b(shanghai ai lab|opendrivelab|internrobotics|f1-vla|vlac)\b/i, q: "Shanghai AI Lab" },
  { id: "lab:baai", label: "BAAI", region: "China", rx: /\b(baai|robobrain|emu3|flagopen)\b/i, q: "BAAI" },
  { id: "lab:xiaomi", label: "Xiaomi", region: "China", rx: /\b(xiaomi[- ]robotics|cyberdog|cyberone)\b/i, q: "Xiaomi" },
  { id: "lab:nvidia", label: "NVIDIA", region: "USA", rx: /\b(nvidia|isaac ?lab|gr00t|cosmos)\b/i, q: "NVIDIA" },
  { id: "lab:pi", label: "Physical Intelligence", region: "USA", rx: /\b(physical intelligence|openpi|π_?0|pi0)\b/i, q: "Physical Intelligence" },
  { id: "lab:stanford", label: "Stanford", region: "USA", rx: /\b(stanford|real-stanford|aloha|droid)\b/i, q: "Stanford" },
  { id: "lab:deepmind", label: "Google DeepMind", region: "USA", rx: /\b(google deepmind|deepmind|mujoco|dm_control|gemini robotics|rt-2)\b/i, q: "DeepMind" },
  { id: "lab:eth", label: "ETH Zurich", region: "Europe", rx: /\b(eth zurich|leggedrobotics|rsl_rl|anymal)\b/i, q: "ETH Zurich" },
  { id: "lab:tum", label: "TU Munich", region: "Europe", rx: /\b(tu munich|technical university of munich|pianomime|mirmi)\b/i, q: "Munich" },
  { id: "lab:oxford", label: "Oxford", region: "Europe", rx: /\b(oxford|ori-arg|lfmc_gym)\b/i, q: "Oxford" },
];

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
  const [size, setSize] = useState({ w: 1200, h: 800 });
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const phaseRef = useRef(0);

  const { clusters, edges, totalOpenCode } = useMemo(() => {
    const out: ClusterNode[] = [];
    let codeTotal = 0;
    for (const it of allItems) {
      if (it.code) codeTotal++;
    }

    if (lens === "topics") {
      const buckets = new Map<string, { full: string; items: ResearchItem[] }>();
      for (const it of allItems) {
        for (const top of it.topics || []) {
          if (top.endsWith("General")) continue;
          const short = top.split(" > ")[1] || top;
          if (!buckets.has(short)) buckets.set(short, { full: top, items: [] });
          buckets.get(short)!.items.push(it);
        }
      }
      const top16 = [...buckets.entries()]
        .sort((a, b) => b[1].items.length - a[1].items.length)
        .slice(0, 16);
      for (const [label, rec] of top16) {
        out.push({
          id: `topic:${rec.full}`,
          label,
          groupTag: rec.full.split(" > ")[0],
          items: rec.items,
          codeCount: rec.items.filter((x) => Boolean(x.code)).length,
          filterPatch: { topic: rec.full },
        });
      }
    } else if (lens === "labs") {
      for (const def of LAB_NODES) {
        const matched = allItems.filter(
          (it) => (it.labs || []).includes(def.label) || def.rx.test(it._blob || it.title)
        );
        out.push({
          id: def.id,
          label: def.label,
          groupTag: `${def.region} Research`,
          items: matched,
          codeCount: matched.filter((x) => Boolean(x.code)).length,
          filterPatch: { q: def.q },
        });
      }
      // Also include key technical stream hubs so all 7 focus hubs connect naturally
      const simItems = allItems.filter((it) => matchesStream(it, "sim"));
      const vlaItems = allItems.filter((it) => matchesStream(it, "vla"));
      out.push({
        id: "stream:vla",
        label: "VLA & Foundation",
        groupTag: "Focus Stream",
        items: vlaItems,
        codeCount: vlaItems.filter((x) => Boolean(x.code)).length,
        filterPatch: { stream: "vla" },
      });
      out.push({
        id: "stream:sim",
        label: "Sim-to-Real",
        groupTag: "Focus Stream",
        items: simItems,
        codeCount: simItems.filter((x) => Boolean(x.code)).length,
        filterPatch: { stream: "sim" },
      });
    } else {
      const mBuckets = new Map<string, ResearchItem[]>();
      for (const it of allItems) {
        for (const m of it.methods || []) {
          if (!mBuckets.has(m)) mBuckets.set(m, []);
          mBuckets.get(m)!.push(it);
        }
      }
      const sorted = [...mBuckets.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, 14);
      for (const [label, items] of sorted) {
        out.push({
          id: `method:${label}`,
          label,
          groupTag: "Method",
          items,
          codeCount: items.filter((x) => Boolean(x.code)).length,
          filterPatch: { method: label },
        });
      }
    }

    // Build co-occurrence chord edges between clusters sharing papers
    const itemSets = out.map((c) => new Set(c.items.map((x) => x.id)));
    const edgeList: EdgeLink[] = [];
    for (let i = 0; i < out.length; i++) {
      for (let j = i + 1; j < out.length; j++) {
        let shared = 0;
        const small = itemSets[i].size <= itemSets[j].size ? itemSets[i] : itemSets[j];
        const big = itemSets[i].size <= itemSets[j].size ? itemSets[j] : itemSets[i];
        for (const id of small) {
          if (big.has(id)) shared++;
        }
        if (shared >= 2) {
          edgeList.push({ a: i, b: j, weight: shared });
        }
      }
    }
    edgeList.sort((x, y) => y.weight - x.weight);

    return { clusters: out, edges: edgeList.slice(0, 38), totalOpenCode: codeTotal };
  }, [allItems, lens]);

  const selectedIndex = useMemo(() => {
    if (!selectedClusterId) return null;
    const idx = clusters.findIndex((c) => c.id === selectedClusterId);
    return idx >= 0 ? idx : null;
  }, [clusters, selectedClusterId]);

  const activeIdx = selectedIndex !== null ? selectedIndex : hoveredIdx;

  // Measure viewport container
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Compute radial geometry
  const geometry = useMemo(() => {
    const { w, h } = size;
    const hasDrawer = selectedIndex !== null && w > 900;
    const cx = hasDrawer ? (w - 430) * 0.5 : w * 0.5;
    const cy = h * 0.505;
    const minDim = Math.min(hasDrawer ? w - 430 : w, h);
    const outerRing = Math.max(150, minDim * 0.34);
    const stripInner = outerRing * 0.58;
    const hubRadius = outerRing * 0.43;
    const labelRadius = outerRing + 24;
    const maxItemsInCluster = Math.max(12, ...clusters.map((c) => c.items.length));

    const nodes = clusters.map((c, idx) => {
      const angle = -Math.PI / 2 + (idx / Math.max(1, clusters.length)) * Math.PI * 2;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      return {
        idx,
        angle,
        cos,
        sin,
        hx: cx + cos * hubRadius,
        hy: cy + sin * hubRadius,
        lx: cx + cos * labelRadius,
        ly: cy + sin * labelRadius,
        maxStripLen: Math.min(outerRing - stripInner, 26 + ((c.items.length / maxItemsInCluster) * (outerRing - stripInner - 18))),
      };
    });

    return { w, h, cx, cy, outerRing, stripInner, hubRadius, labelRadius, nodes };
  }, [size, clusters, selectedIndex]);

  // Animate canvas radial chart + chords + vermilion signal dots
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = geometry.w * dpr;
    canvas.height = geometry.h * dpr;

    const render = () => {
      phaseRef.current = (phaseRef.current + 0.0042) % 1;
      const t = phaseRef.current;

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, geometry.w, geometry.h);

      const { cx, cy, outerRing, stripInner, nodes } = geometry;

      // Subtle concentric reference circles
      ctx.strokeStyle = "#262319";
      ctx.lineWidth = 1;
      for (const r of [outerRing * 0.25, outerRing * 0.43, stripInner, outerRing + 4]) {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Outer faint dashed orbital ring
      ctx.save();
      ctx.setLineDash([2, 6]);
      ctx.strokeStyle = "#322f25";
      ctx.beginPath();
      ctx.arc(cx, cy, outerRing + 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Center crosshair
      ctx.strokeStyle = "#4a4536";
      ctx.beginPath();
      ctx.moveTo(cx - 5, cy);
      ctx.lineTo(cx + 5, cy);
      ctx.moveTo(cx, cy - 5);
      ctx.lineTo(cx, cy + 5);
      ctx.stroke();

      // 1. Co-occurrence interior Bézier chords + traveling #ff6a3d pulses
      const maxWeight = Math.max(1, ...edges.map((e) => e.weight));
      edges.forEach((edge, ei) => {
        const na = nodes[edge.a];
        const nb = nodes[edge.b];
        if (!na || !nb) return;
        const isHighlighted = activeIdx === edge.a || activeIdx === edge.b;
        const isDimmed = activeIdx !== null && !isHighlighted;

        const ctrlX = cx + ((na.hx + nb.hx) / 2 - cx) * 0.12;
        const ctrlY = cy + ((na.hy + nb.hy) / 2 - cy) * 0.12;

        ctx.beginPath();
        ctx.moveTo(na.hx, na.hy);
        ctx.quadraticCurveTo(ctrlX, ctrlY, nb.hx, nb.hy);
        ctx.strokeStyle = isHighlighted
          ? "rgba(255, 106, 61, 0.55)"
          : isDimmed
            ? "rgba(50, 47, 37, 0.28)"
            : `rgba(143, 136, 116, ${(0.12 + (edge.weight / maxWeight) * 0.28).toFixed(2)})`;
        ctx.lineWidth = isHighlighted ? 1.4 : 0.9;
        ctx.stroke();

        // Traveling signal dot along top chords & active edges
        if (isHighlighted || (activeIdx === null && ei < 12)) {
          const prog = (t + ei * 0.17) % 1;
          const inv = 1 - prog;
          const px = inv * inv * na.hx + 2 * inv * prog * ctrlX + prog * prog * nb.hx;
          const py = inv * inv * na.hy + 2 * inv * prog * ctrlY + prog * prog * nb.hy;
          ctx.beginPath();
          ctx.arc(px, py, isHighlighted ? 2.6 : 2.0, 0, Math.PI * 2);
          ctx.fillStyle = "#ff6a3d";
          ctx.fill();
        }
      });

      // 2. Radial dot-matrix paper strips per cluster
      const sliceStep = (Math.PI * 2) / Math.max(1, nodes.length);
      nodes.forEach((n, idx) => {
        const c = clusters[idx];
        const isSelf = activeIdx === idx;
        const isConnected =
          activeIdx !== null &&
          edges.some((e) => (e.a === activeIdx && e.b === idx) || (e.b === activeIdx && e.a === idx));
        const isDimmed = activeIdx !== null && !isSelf && !isConnected;

        // Fan sub-spokes connecting hub node to radial strip
        const arcSpan = Math.min(0.16, sliceStep * 0.62);
        const rows = Math.max(2, Math.min(5, Math.ceil(c.items.length / 28)));
        for (let rIdx = 0; rIdx < rows; rIdx++) {
          const frac = rows === 1 ? 0 : rIdx / (rows - 1) - 0.5;
          const spokeAngle = n.angle + frac * arcSpan;
          const sCos = Math.cos(spokeAngle);
          const sSin = Math.sin(spokeAngle);
          const sx = cx + sCos * stripInner;
          const sy = cy + sSin * stripInner;

          ctx.beginPath();
          ctx.moveTo(n.hx, n.hy);
          ctx.quadraticCurveTo(
            cx + (n.cos + sCos) * 0.5 * (geometry.hubRadius + 18),
            cy + (n.sin + sSin) * 0.5 * (geometry.hubRadius + 18),
            sx,
            sy
          );
          ctx.strokeStyle = isSelf
            ? "rgba(255, 106, 61, 0.55)"
            : isDimmed
              ? "rgba(50, 47, 37, 0.25)"
              : "rgba(143, 136, 116, 0.28)";
          ctx.lineWidth = 0.85;
          ctx.stroke();

          // Individual paper pixel ticks along this spoke
          const ticksCount = Math.min(34, Math.max(4, Math.ceil(c.items.length / rows)));
          for (let k = 0; k < ticksCount; k++) {
            const dist = stripInner + 3 + (k / Math.max(1, ticksCount)) * (outerRing - stripInner - 6);
            const tx = cx + sCos * dist;
            const ty = cy + sSin * dist;
            ctx.save();
            ctx.translate(tx, ty);
            ctx.rotate(spokeAngle);
            ctx.fillStyle = isSelf
              ? k % 5 === 0
                ? "#ff6a3d"
                : "#efe6d0"
              : isDimmed
                ? "rgba(143, 136, 116, 0.2)"
                : k < 3 && c.codeCount > 0
                  ? "#efe6d0"
                  : "#8f8874";
            ctx.fillRect(-1.2, -0.8, 2.2, 1.5);
            ctx.restore();
          }
        }

        // Hub ring node
        ctx.beginPath();
        ctx.arc(n.hx, n.hy, isSelf ? 9.5 : 7.5, 0, Math.PI * 2);
        ctx.fillStyle = "#13120e";
        ctx.fill();
        ctx.strokeStyle = isSelf ? "#ff6a3d" : isConnected ? "#efe6d0" : isDimmed ? "#322f25" : "#8f8874";
        ctx.lineWidth = isSelf ? 1.5 : 1.1;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(n.hx, n.hy, isSelf ? 3 : 2.1, 0, Math.PI * 2);
        ctx.fillStyle = isSelf ? "#ff6a3d" : isDimmed ? "#4a4536" : "#efe6d0";
        ctx.fill();
      });

      ctx.restore();
      raf = window.requestAnimationFrame(render);
    };

    raf = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(raf);
  }, [geometry, clusters, edges, activeIdx]);

  const activeCluster = selectedIndex !== null ? clusters[selectedIndex] : null;
  const connectedNeighbors = useMemo(() => {
    if (selectedIndex === null) return [];
    const list: Array<{ cluster: ClusterNode; shared: number }> = [];
    for (const e of edges) {
      const other = e.a === selectedIndex ? e.b : e.b === selectedIndex ? e.a : -1;
      if (other >= 0 && clusters[other]) {
        list.push({ cluster: clusters[other], shared: e.weight });
      }
    }
    return list.sort((a, b) => b.shared - a.shared).slice(0, 8);
  }, [edges, selectedIndex, clusters]);

  return (
    <div ref={containerRef} className="fixed inset-0 overflow-hidden bg-hb-bg select-none">
      {/* FULL-BLEED INTERACTIVE RADIAL CANVAS */}
      <canvas ref={canvasRef} className="block h-full w-full" />

      {/* INTERACTIVE SVG PERIMETER LABELS & HIT TARGETS */}
      <svg
        width={geometry.w}
        height={geometry.h}
        viewBox={`0 0 ${geometry.w} ${geometry.h}`}
        className="pointer-events-none absolute inset-0"
      >
        {geometry.nodes.map((n, idx) => {
          const c = clusters[idx];
          const isSelf = activeIdx === idx;
          const isConnected =
            activeIdx !== null &&
            edges.some((e) => (e.a === activeIdx && e.b === idx) || (e.b === activeIdx && e.a === idx));
          const isDimmed = activeIdx !== null && !isSelf && !isConnected;
          const isLeft = Math.cos(n.angle) < -0.15;
          const isRight = Math.cos(n.angle) > 0.15;
          const anchor = isLeft ? "end" : isRight ? "start" : "middle";

          return (
            <g
              key={c.id}
              className="pointer-events-auto cursor-pointer"
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx((cur) => (cur === idx ? null : cur))}
              onClick={() => onSelectCluster(selectedClusterId === c.id ? null : c.id)}
            >
              {/* Invisible hit circle around hub node */}
              <circle cx={n.hx} cy={n.hy} r={22} fill="transparent" />
              {/* Perimeter Label with --bg Halo */}
              <text
                x={n.lx}
                y={n.ly}
                textAnchor={anchor}
                dominantBaseline="central"
                style={{
                  paintOrder: "stroke",
                  stroke: "#13120e",
                  strokeWidth: "4px",
                  fontSize: "12.5px",
                  fontVariationSettings: '"MONO" 0',
                }}
                fill={isSelf ? "#ff6a3d" : isDimmed ? "#4a4536" : "#efe6d0"}
              >
                {c.label}
              </text>
              <text
                x={n.lx}
                y={n.ly + 14}
                textAnchor={anchor}
                dominantBaseline="central"
                style={{
                  paintOrder: "stroke",
                  stroke: "#13120e",
                  strokeWidth: "3.5px",
                  fontSize: "10.5px",
                  fontVariationSettings: '"MONO" 0.5',
                }}
                fill={isSelf ? "#ff6a3d" : isDimmed ? "#322f25" : "#8f8874"}
              >
                {c.items.length} items
              </text>
            </g>
          );
        })}
      </svg>

      {/* LENS SWITCHER (UNDER HEADER LEFT) */}
      <div className="pointer-events-auto absolute left-5 sm:left-9 top-[72px] z-20 inline-flex items-center gap-0.5 rounded-[7px] bg-hb-raise p-[2px]">
        {(
          [
            { id: "topics", label: "Topics" },
            { id: "labs", label: "Global Labs" },
            { id: "methods", label: "Methods" },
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
              "h-[24px] rounded-[5px] px-2.5 text-[11.5px] transition-colors",
              lens === opt.id ? "bg-hb-ink text-hb-bg" : "text-hb-dim hover:text-hb-ink"
            )}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* BOTTOM-LEFT EDITORIAL OVERLAY */}
      <section
        className="pointer-events-auto absolute bottom-7 left-5 sm:left-9 z-20 max-w-[308px] text-[13px] leading-[1.38]"
        style={{ background: "radial-gradient(ellipse at 30% 60%, #13120e 42%, transparent 80%)" }}
      >
        <h1 className="text-[13px] font-normal text-hb-ink mb-2">
          Physical AI Research Intelligence
        </h1>
        <p className="text-[13px] text-hb-dim mb-2.5">
          {allItems.length} English papers &amp; repositories mapped across China, USA, Europe, RL, VLAs, Simulation and
          open implementations. Click any sector to inspect, or{" "}
          <button
            type="button"
            onClick={onOpenSearch}
            className="text-hb-ink underline decoration-hb-dim underline-offset-[3px] hover:text-hb-hot hover:decoration-hb-hot"
          >
            search the library
          </button>
          .
        </p>
        <div className="flex flex-wrap items-center gap-3.5 text-[12px] hb-mono-half">
          <button
            type="button"
            onClick={() => onChangeView("dashboard")}
            className="text-hb-ink underline decoration-hb-dim underline-offset-[3px] hover:text-hb-hot"
          >
            Dashboard
          </button>
          <button
            type="button"
            onClick={() => onChangeView("browse")}
            className="text-hb-ink underline decoration-hb-dim underline-offset-[3px] hover:text-hb-hot"
          >
            Browse
          </button>
          <button
            type="button"
            onClick={() => onChangeView("global")}
            className="text-hb-ink underline decoration-hb-dim underline-offset-[3px] hover:text-hb-hot"
          >
            Global
          </button>
          <button
            type="button"
            onClick={() => onChangeView("queue")}
            className="text-hb-ink underline decoration-hb-dim underline-offset-[3px] hover:text-hb-hot"
          >
            Analytics
          </button>
        </div>
      </section>

      {/* BOTTOM-RIGHT 5-COLUMN STACKED STATS */}
      <div
        className={cn(
          "pointer-events-none fixed bottom-7 right-5 sm:right-9 z-10 hidden sm:grid grid-cols-5 gap-x-6 gap-y-1 text-right hb-mono-half transition-opacity",
          activeCluster && "md:opacity-0"
        )}
      >
        {[
          { label: "papers", value: allItems.length.toLocaleString() },
          { label: "global labs", value: "12+" },
          { label: "open code", value: totalOpenCode.toLocaleString() },
          { label: "streams", value: "7" },
          { label: "this week", value: recentCount.toLocaleString() },
        ].map((st) => (
          <div key={st.label} className="flex flex-col-reverse">
            <span className="text-[11px] text-hb-dim">{st.label}</span>
            <b className="text-[17px] font-normal text-hb-ink hb-mono">{st.value}</b>
          </div>
        ))}
        <div className="col-span-5 text-[11px] text-hb-dim mt-1">
          Each radial strip is a cluster and every tick a paper. Chords join co-occurring work.
        </div>
      </div>

      {/* RIGHT SLIDE-OVER INSPECTOR DRAWER (WHEN CLUSTER SELECTED) */}
      {activeCluster && (
        <aside className="fixed md:top-[84px] md:bottom-0 md:right-0 md:w-[430px] inset-x-0 bottom-0 h-[55vh] md:h-auto z-30 border-t md:border-t-0 md:border-l border-hb-line bg-hb-bg px-6 sm:px-8 py-5 pb-10 overflow-y-auto">
          <div className="flex items-start justify-between gap-3 mb-2">
            <div className="hb-kicker flex-1">
              <span>{activeCluster.groupTag || "Research Cluster"}</span>
            </div>
            <button
              type="button"
              onClick={() => onSelectCluster(null)}
              className="rounded-[5px] bg-hb-raise p-1 text-hb-dim hover:bg-hb-line hover:text-hb-ink"
              aria-label="Close inspector"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <h2 className="text-[24px] font-normal tracking-tight text-hb-ink leading-tight">
            {activeCluster.label}
          </h2>
          <p className="mt-1 text-[12px] text-hb-hot hb-mono-half">
            {activeCluster.items.length} tracked items · {activeCluster.codeCount} with open code
          </p>

          <div className="mt-4 mb-6">
            <button
              type="button"
              onClick={() => onBrowseCluster(activeCluster.filterPatch)}
              className="inline-flex h-8 items-center gap-1.5 rounded-[7px] bg-hb-ink px-3.5 text-[13px] text-hb-bg hover:bg-hb-hot transition-colors"
            >
              <span>See all in Browse</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* TOP PAPERS IN THIS CLUSTER */}
          <div className="mb-6">
            <div className="hb-kicker mb-2">Notable papers &amp; code</div>
            <div className="divide-y divide-hb-line border-t border-hb-line">
              {activeCluster.items.slice(0, 8).map((it) => (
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

          {/* CONNECTED / CO-OCCURRING CLUSTERS */}
          {connectedNeighbors.length > 0 && (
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
        </aside>
      )}
    </div>
  );
}
