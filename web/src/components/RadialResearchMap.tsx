import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, X } from "lucide-react";
import { formatDisplayTitle, formatMetricBadge, matchesStream } from "@/lib/research";
import type { ResearchItem, UserItemMeta } from "@/lib/types";
import { cn } from "@/lib/utils";
import type { AppView } from "@/components/HexChrome";

export type MapLens = "topics" | "labs" | "methods";

interface SubGroupBlock {
  label: string;
  items: ResearchItem[];
}

interface ClusterNode {
  id: string;
  label: string;
  code: string;
  groupTag?: string;
  items: ResearchItem[];
  subgroups: SubGroupBlock[];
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

const LAB_NODES: Array<{ id: string; label: string; code: string; region: string; rx: RegExp; q: string }> = [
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
  "VLA / VLM": "VLA",
  "Transformer / ACT": "TRF",
  "Imitation / BC": "BC",
  "Diffusion / Flow": "DIFF",
  "Sim-to-Real": "S2R",
  "World Model": "WLD",
  "3D / Point Cloud / 3DGS": "3D",
  "Tactile / Force": "TAC",
  "MPC / Optimal Control": "MPC",
};

function buildSubGroups(items: ResearchItem[], byField: "method" | "topic" | "tag"): SubGroupBlock[] {
  const map = new Map<string, ResearchItem[]>();
  for (const it of items) {
    const keys =
      byField === "method"
        ? it.methods?.length
          ? it.methods
          : ["General"]
        : byField === "topic"
          ? (it.topics || []).filter((t) => !t.endsWith("General")).map((t) => t.split(" > ")[1] || t)
          : it.tags?.length
            ? it.tags.slice(0, 2)
            : ["Core"];
    const picked = keys.length ? keys.slice(0, 2) : ["Core"];
    for (const k of picked) {
      if (!map.has(k)) map.set(k, []);
      map.get(k)!.push(it);
    }
  }
  return [...map.entries()]
    .sort((a, b) => b[1].length - a[1].length)
    .slice(0, 6)
    .map(([label, list]) => ({ label, items: list }));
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
  const [size, setSize] = useState({ w: 1200, h: 800 });
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [hoveredPixel, setHoveredPixel] = useState<{ item: ResearchItem; x: number; y: number } | null>(null);
  const phaseRef = useRef(0);

  // Damped spring camera state for smooth HexBrain zoom + pan animation
  const camRef = useRef({ scale: 1, panX: 0, panY: 0, zoomMix: 0 });
  const targetCamRef = useRef({ scale: 1, panX: 0, panY: 0, zoomMix: 0 });
  const dragRef = useRef<{ active: boolean; sx: number; sy: number; ox: number; oy: number; moved: boolean }>({
    active: false,
    sx: 0,
    sy: 0,
    ox: 0,
    oy: 0,
    moved: false,
  });
  // Cached hit targets for zoomed sub-block paper pixels
  const pixelHitsRef = useRef<Array<{ x: number; y: number; r: number; item: ResearchItem }>>([]);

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
          code: SHORT_CODE_MAP[label] || label.slice(0, 3).toUpperCase(),
          groupTag: rec.full.split(" > ")[0],
          items: rec.items,
          subgroups: buildSubGroups(rec.items, "method"),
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
          code: def.code,
          groupTag: `${def.region} Research`,
          items: matched,
          subgroups: buildSubGroups(matched, "topic"),
          codeCount: matched.filter((x) => Boolean(x.code)).length,
          filterPatch: { q: def.q },
        });
      }
      const vlaItems = allItems.filter((it) => matchesStream(it, "vla"));
      const simItems = allItems.filter((it) => matchesStream(it, "sim"));
      out.push({
        id: "stream:vla",
        label: "VLA & Foundation",
        code: "VLA",
        groupTag: "Focus Stream",
        items: vlaItems,
        subgroups: buildSubGroups(vlaItems, "tag"),
        codeCount: vlaItems.filter((x) => Boolean(x.code)).length,
        filterPatch: { stream: "vla" },
      });
      out.push({
        id: "stream:sim",
        label: "Sim-to-Real",
        code: "SIM",
        groupTag: "Focus Stream",
        items: simItems,
        subgroups: buildSubGroups(simItems, "tag"),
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
          code: SHORT_CODE_MAP[label] || label.slice(0, 3).toUpperCase(),
          groupTag: "Method",
          items,
          subgroups: buildSubGroups(items, "topic"),
          codeCount: items.filter((x) => Boolean(x.code)).length,
          filterPatch: { method: label },
        });
      }
    }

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
        if (shared >= 2) edgeList.push({ a: i, b: j, weight: shared });
      }
    }
    edgeList.sort((x, y) => y.weight - x.weight);

    return { clusters: out, edges: edgeList.slice(0, 42), totalOpenCode: codeTotal };
  }, [allItems, lens]);

  const selectedIndex = useMemo(() => {
    if (!selectedClusterId) return null;
    const idx = clusters.findIndex((c) => c.id === selectedClusterId);
    return idx >= 0 ? idx : null;
  }, [clusters, selectedClusterId]);

  const activeIdx = selectedIndex !== null ? selectedIndex : hoveredIdx;

  // Measure viewport cleanly
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Base geometry (untransformed world coords centered cleanly in viewport)
  const geometry = useMemo(() => {
    const { w, h } = size;
    const isPhone = w < 640;
    const isNarrow = w < 900;
    const cx = w * 0.5;
    const cy = isPhone ? h * 0.44 : h * 0.505;
    const minDim = Math.min(w * (isPhone ? 0.9 : 0.78), h * (isPhone ? 0.62 : 0.86));
    const outerRing = Math.max(115, Math.min(340, minDim * 0.42));
    const stripInner = outerRing * 0.56;
    const hubRadius = outerRing * 0.41;
    const labelRadius = outerRing + (isPhone ? 16 : 24);

    const sliceStep = (Math.PI * 2) / Math.max(1, clusters.length);
    const nodes = clusters.map((c, idx) => {
      const angle = -Math.PI / 2 + idx * sliceStep;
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
        c,
      };
    });

    return { w, h, cx, cy, isPhone, isNarrow, outerRing, stripInner, hubRadius, labelRadius, sliceStep, nodes };
  }, [size, clusters]);

  // Smoothly animate camera target whenever selectedIndex or viewport changes
  useEffect(() => {
    if (selectedIndex === null) {
      targetCamRef.current = { scale: 1, panX: 0, panY: 0, zoomMix: 0 };
    } else {
      const { w, h, isNarrow, nodes } = geometry;
      const node = nodes[selectedIndex];
      if (!node) return;
      // Place zoomed node at ~60% of the open area left of the 430px desktop drawer (or center-top above mobile sheet)
      const destX = isNarrow ? w * 0.64 : (w - 430) * 0.66;
      const destY = isNarrow ? h * 0.30 : h * 0.52;
      const zScale = isNarrow ? 1.25 : 1.55;
      targetCamRef.current = {
        scale: zScale,
        panX: destX - geometry.cx - (node.hx - geometry.cx) * zScale,
        panY: destY - geometry.cy - (node.hy - geometry.cy) * zScale,
        zoomMix: 1,
      };
    }
    setHoveredPixel(null);
  }, [selectedIndex, geometry]);

  // SVG overlay state synced during camera glide for crisp vector labels
  const [svgOverlay, setSvgOverlay] = useState<{ scale: number; panX: number; panY: number; zoomMix: number }>({
    scale: 1,
    panX: 0,
    panY: 0,
    zoomMix: 0,
  });

  // Main 60fps Canvas Render & Spring Physics Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    let tickCount = 0;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = geometry.w * dpr;
    canvas.height = geometry.h * dpr;

    const render = () => {
      phaseRef.current = (phaseRef.current + 0.004) % 1;
      const t = phaseRef.current;

      // Damped exponential spring step toward camera target
      const cam = camRef.current;
      const tgt = targetCamRef.current;
      const lerp = 0.11;
      cam.scale += (tgt.scale - cam.scale) * lerp;
      cam.panX += (tgt.panX - cam.panX) * lerp;
      cam.panY += (tgt.panY - cam.panY) * lerp;
      cam.zoomMix += (tgt.zoomMix - cam.zoomMix) * lerp;

      tickCount++;
      if (
        tickCount % 2 === 0 &&
        (Math.abs(tgt.scale - cam.scale) > 0.001 ||
          Math.abs(tgt.panX - cam.panX) > 0.2 ||
          Math.abs(tgt.panY - cam.panY) > 0.2 ||
          Math.abs(tgt.zoomMix - cam.zoomMix) > 0.005)
      ) {
        setSvgOverlay({ scale: cam.scale, panX: cam.panX, panY: cam.panY, zoomMix: cam.zoomMix });
      } else if (tickCount === 1) {
        setSvgOverlay({ scale: cam.scale, panX: cam.panX, panY: cam.panY, zoomMix: cam.zoomMix });
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, geometry.w, geometry.h);

      const { cx, cy, outerRing, stripInner, hubRadius, sliceStep, nodes, isNarrow } = geometry;
      const zoomMix = cam.zoomMix;

      // Apply camera pan+zoom transform centered on (cx, cy)
      ctx.save();
      ctx.translate(cx + cam.panX, cy + cam.panY);
      ctx.scale(cam.scale, cam.scale);
      ctx.translate(-cx, -cy);

      // 1. Concentric instrument rings
      const overviewAlpha = 1 - zoomMix * 0.72;
      ctx.strokeStyle = `rgba(38, 35, 25, ${overviewAlpha.toFixed(2)})`;
      ctx.lineWidth = 1 / cam.scale;
      for (const r of [hubRadius * 0.58, hubRadius, stripInner, outerRing + 6]) {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Outer dashed dial ring & slowly rotating orbital lab pins
      ctx.save();
      ctx.setLineDash([2 / cam.scale, 6 / cam.scale]);
      ctx.strokeStyle = `rgba(50, 47, 37, ${overviewAlpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(cx, cy, outerRing + 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Center registration crosshair
      ctx.strokeStyle = `rgba(74, 69, 54, ${overviewAlpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.moveTo(cx - 5, cy);
      ctx.lineTo(cx + 5, cy);
      ctx.moveTo(cx, cy - 5);
      ctx.lineTo(cx, cy + 5);
      ctx.stroke();

      // 2. Co-occurrence interior Bézier chords + glowing animated #ff6a3d pulses
      const maxWeight = Math.max(1, ...edges.map((e) => e.weight));
      edges.forEach((edge, ei) => {
        const na = nodes[edge.a];
        const nb = nodes[edge.b];
        if (!na || !nb) return;
        const isHighlighted = activeIdx === edge.a || activeIdx === edge.b;
        const isDimmed = activeIdx !== null && !isHighlighted;

        const ctrlX = cx + ((na.hx + nb.hx) / 2 - cx) * 0.14;
        const ctrlY = cy + ((na.hy + nb.hy) / 2 - cy) * 0.14;

        ctx.beginPath();
        ctx.moveTo(na.hx, na.hy);
        ctx.quadraticCurveTo(ctrlX, ctrlY, nb.hx, nb.hy);

        if (isHighlighted && zoomMix > 0.3) {
          ctx.strokeStyle = ei % 3 === 0 ? "rgba(255, 106, 61, 0.72)" : "rgba(239, 230, 208, 0.55)";
          ctx.lineWidth = (1.5 / cam.scale);
        } else if (isHighlighted) {
          ctx.strokeStyle = "rgba(255, 106, 61, 0.58)";
          ctx.lineWidth = 1.35 / cam.scale;
        } else if (isDimmed) {
          ctx.strokeStyle = `rgba(50, 47, 37, ${(0.22 * (1 - zoomMix * 0.55)).toFixed(2)})`;
          ctx.lineWidth = 0.8 / cam.scale;
        } else {
          ctx.strokeStyle = `rgba(143, 136, 116, ${(0.12 + (edge.weight / maxWeight) * 0.24).toFixed(2)})`;
          ctx.lineWidth = 0.85 / cam.scale;
        }
        ctx.stroke();

        // Luminous #ff6a3d pulse bead + soft halo gliding smoothly along chords
        if (isHighlighted || (activeIdx === null && ei < 14)) {
          const prog = (t + ei * 0.13) % 1;
          const inv = 1 - prog;
          const px = inv * inv * na.hx + 2 * inv * prog * ctrlX + prog * prog * nb.hx;
          const py = inv * inv * na.hy + 2 * inv * prog * ctrlY + prog * prog * nb.hy;

          ctx.beginPath();
          ctx.arc(px, py, (isHighlighted ? 5 : 4) / cam.scale, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(255, 106, 61, 0.22)";
          ctx.fill();

          ctx.beginPath();
          ctx.arc(px, py, (isHighlighted ? 2.3 : 1.8) / cam.scale, 0, Math.PI * 2);
          ctx.fillStyle = "#ff6a3d";
          ctx.fill();
        }
      });

      // 3. Dense Trapezoidal Pixel-Matrix Wedges & Hub Rings (Overview layer)
      const maxCount = Math.max(20, ...clusters.map((c) => c.items.length));
      nodes.forEach((n, idx) => {
        const c = clusters[idx];
        const isSelf = activeIdx === idx;
        const isConnected =
          activeIdx !== null &&
          edges.some((e) => (e.a === activeIdx && e.b === idx) || (e.b === activeIdx && e.a === idx));
        const isDimmed = activeIdx !== null && !isSelf && !isConnected;
        const fadeOutSelected = selectedIndex === idx ? 1 - zoomMix * 0.85 : 1 - zoomMix * 0.72;

        // Draw dense wedge grid if not zoomed fully into this node's sub-explosion
        if (fadeOutSelected > 0.04) {
          const arcSpan = Math.min(sliceStep * 0.76, 0.28);
          const colsArc = 7;
          // 6 curved root splines flowing from hub ring node into base of wedge
          for (let s = 0; s < colsArc; s++) {
            const frac = s / (colsArc - 1) - 0.5;
            const spokeAng = n.angle + frac * arcSpan * 0.86;
            const sx = cx + Math.cos(spokeAng) * stripInner;
            const sy = cy + Math.sin(spokeAng) * stripInner;
            ctx.beginPath();
            ctx.moveTo(n.hx, n.hy);
            ctx.quadraticCurveTo(
              cx + (n.cos + Math.cos(spokeAng)) * 0.5 * (hubRadius + 16),
              cy + (n.sin + Math.sin(spokeAng)) * 0.5 * (hubRadius + 16),
              sx,
              sy
            );
            ctx.strokeStyle = isSelf
              ? `rgba(255, 106, 61, ${(0.55 * fadeOutSelected).toFixed(2)})`
              : isDimmed
                ? `rgba(50, 47, 37, ${(0.22 * fadeOutSelected).toFixed(2)})`
                : `rgba(143, 136, 116, ${(0.24 * fadeOutSelected).toFixed(2)})`;
            ctx.lineWidth = 0.75 / cam.scale;
            ctx.stroke();
          }

          // Tightly packed tangential dot-matrix paper pixels inside the wedge!
          const availDepth = outerRing - stripInner - 4;
          const depthSteps = Math.max(4, Math.min(22, Math.round(4 + (c.items.length / maxCount) * 18)));
          const ringStep = availDepth / 22;
          const dotSize = Math.max(1.4, (outerRing < 180 ? 1.5 : 2.1));

          for (let row = 0; row < depthSteps; row++) {
            const rDist = stripInner + 3 + row * ringStep;
            const colsInRow = Math.max(4, Math.min(11, Math.floor((rDist * arcSpan) / (dotSize + 1.6))));
            for (let col = 0; col < colsInRow; col++) {
              const frac = colsInRow === 1 ? 0 : col / (colsInRow - 1) - 0.5;
              const pxAng = n.angle + frac * arcSpan;
              const tx = cx + Math.cos(pxAng) * rDist;
              const ty = cy + Math.sin(pxAng) * rDist;

              const hash = ((idx * 31 + row * 17 + col * 13) % 19);
              let fill = "#5a5443";
              if (isSelf) {
                fill = hash === 0 ? "#ff6a3d" : hash < 6 ? "#efe6d0" : "#8f8874";
              } else if (isDimmed) {
                fill = "#262319";
              } else {
                fill = hash === 0 && c.codeCount > 0 ? "#ff6a3d" : hash < 5 ? "#efe6d0" : "#8f8874";
              }

              ctx.save();
              ctx.globalAlpha = fadeOutSelected;
              ctx.translate(tx, ty);
              ctx.rotate(pxAng);
              ctx.fillStyle = fill;
              ctx.fillRect(-dotSize * 0.5, -dotSize * 0.5, dotSize, dotSize);
              ctx.restore();
            }
          }
        }

        // Hub Circle Node + Monogram inside circle (`VLA`, `RL`, `THU`, etc.)
        const nodeR = isSelf ? 16 : 11;
        const nodeAlpha = selectedIndex !== null && !isSelf && !isConnected ? 0.25 : 1;
        ctx.save();
        ctx.globalAlpha = nodeAlpha;
        ctx.beginPath();
        ctx.arc(n.hx, n.hy, nodeR / (cam.scale > 1.2 ? 1.15 : 1), 0, Math.PI * 2);
        ctx.fillStyle = "#13120e";
        ctx.fill();
        ctx.strokeStyle = isSelf ? "#ff6a3d" : isConnected ? "#efe6d0" : isDimmed ? "#322f25" : "#8f8874";
        ctx.lineWidth = (isSelf ? 1.6 : 1) / cam.scale;
        ctx.stroke();

        if (isSelf && zoomMix > 0.2) {
          // HexBrain double outer coral ring around zoomed hub!
          ctx.beginPath();
          ctx.arc(n.hx, n.hy, (nodeR + 6) / 1.15, 0, Math.PI * 2);
          ctx.strokeStyle = "rgba(255, 106, 61, 0.35)";
          ctx.lineWidth = 1 / cam.scale;
          ctx.stroke();
        }

        // Short crisp monospace label inside hub circle
        ctx.fillStyle = isSelf ? "#ff6a3d" : isDimmed ? "#4a4536" : "#efe6d0";
        ctx.font = `${isSelf ? 8.5 : 7}px Recursive, monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(c.code.slice(0, 4), n.hx, n.hy + 0.5);
        ctx.restore();
      });

      // 4. ZOOMED SUB-CLUSTER PIXEL MATRIX EXPLOSION (Matches `46/media_0.png`!)
      const nextHits: Array<{ x: number; y: number; r: number; item: ResearchItem }> = [];
      if (selectedIndex !== null && zoomMix > 0.08 && nodes[selectedIndex]) {
        const selNode = nodes[selectedIndex];
        const subgroups = selNode.c.subgroups;
        const nSub = Math.max(1, subgroups.length);
        const fanCenter = Math.PI; // Fan dramatically toward the left side!
        const fanSpan = Math.min(1.55, 0.42 * nSub);
        const blockInnerR = isNarrow ? 90 : 128;
        const blockOuterR = isNarrow ? 215 : 300;
        const pxSize = isNarrow ? 2.4 : 2.9;
        const pxGap = isNarrow ? 4.4 : 5.4;

        ctx.save();
        ctx.globalAlpha = zoomMix;

        // Outer coral bracket arc framing all sub-blocks (`46/media_0.png`)
        const bracketR = blockOuterR + 18;
        const bStart = fanCenter - fanSpan * 0.54;
        const bEnd = fanCenter + fanSpan * 0.54;
        ctx.beginPath();
        ctx.arc(selNode.hx, selNode.hy, bracketR, bStart, bEnd);
        ctx.strokeStyle = "#ff6a3d";
        ctx.lineWidth = 1.4 / cam.scale;
        ctx.stroke();
        // End-cap serifs on coral arc
        for (const a of [bStart, bEnd]) {
          ctx.beginPath();
          ctx.moveTo(selNode.hx + Math.cos(a) * bracketR, selNode.hy + Math.sin(a) * bracketR);
          ctx.lineTo(selNode.hx + Math.cos(a) * (bracketR - 8), selNode.hy + Math.sin(a) * (bracketR - 8));
          ctx.stroke();
        }

        subgroups.forEach((sg, si) => {
          const sFrac = nSub === 1 ? 0 : si / (nSub - 1) - 0.5;
          const sgAngle = fanCenter + sFrac * fanSpan;
          const sgArcWidth = Math.min(0.24, (fanSpan * 0.78) / nSub);

          // Delicate S-curve root from hub center into inner edge of sub-block
          const midR = (blockInnerR + 22) * 0.5;
          const inX = selNode.hx + Math.cos(sgAngle) * blockInnerR;
          const inY = selNode.hy + Math.sin(sgAngle) * blockInnerR;
          ctx.beginPath();
          ctx.moveTo(selNode.hx, selNode.hy);
          ctx.quadraticCurveTo(
            selNode.hx + Math.cos(fanCenter + sFrac * fanSpan * 0.35) * midR,
            selNode.hy + Math.sin(fanCenter + sFrac * fanSpan * 0.35) * midR,
            inX,
            inY
          );
          ctx.strokeStyle = "rgba(143, 136, 116, 0.55)";
          ctx.lineWidth = 0.9 / cam.scale;
          ctx.stroke();

          // Render actual individual paper pixels in dense rectangular fan block
          const shownCount = Math.min(sg.items.length, 140);
          const colsPerRow = Math.max(4, Math.min(18, Math.ceil(shownCount / 7)));
          const totalRows = Math.max(2, Math.ceil(shownCount / colsPerRow));
          const rowStep = Math.min(pxGap, (blockOuterR - blockInnerR) / Math.max(2, totalRows));

          for (let pIdx = 0; pIdx < shownCount; pIdx++) {
            const it = sg.items[pIdx];
            const rIdx = Math.floor(pIdx / colsPerRow);
            const cIdx = pIdx % colsPerRow;
            const r = blockInnerR + 6 + rIdx * rowStep;
            const cFrac = colsPerRow === 1 ? 0 : cIdx / (colsPerRow - 1) - 0.5;
            const a = sgAngle + cFrac * sgArcWidth;
            const wx = selNode.hx + Math.cos(a) * r;
            const wy = selNode.hy + Math.sin(a) * r;

            const isLandmark = (it.citations || 0) >= 500 || (it.upvotes || 0) >= 35 || (it.stars || 0) >= 3000;
            ctx.save();
            ctx.translate(wx, wy);
            ctx.rotate(a);
            ctx.fillStyle = isLandmark ? "#ff6a3d" : it.code ? "#efe6d0" : "#8f8874";
            ctx.fillRect(-pxSize * 0.5, -pxSize * 0.5, pxSize, pxSize);
            ctx.restore();

            // Record screen coordinate hit target for interactive hover tooltip / click
            const sx = (wx - cx) * cam.scale + cx + cam.panX;
            const sy = (wy - cy) * cam.scale + cy + cam.panY;
            nextHits.push({ x: sx, y: sy, r: (pxSize * cam.scale) * 0.9 + 2, item: it });
          }

          // Dotted leader line + sub-group callout label outside bracket arc
          const edgeStartX = selNode.hx + Math.cos(sgAngle) * (bracketR + 4);
          const edgeStartY = selNode.hy + Math.sin(sgAngle) * (bracketR + 4);
          const labelX = selNode.hx + Math.cos(sgAngle) * (bracketR + 34);
          const labelY = selNode.hy + Math.sin(sgAngle) * (bracketR + 34);

          ctx.save();
          ctx.setLineDash([2 / cam.scale, 2 / cam.scale]);
          ctx.strokeStyle = "#4a4536";
          ctx.beginPath();
          ctx.moveTo(edgeStartX, edgeStartY);
          ctx.lineTo(labelX, labelY);
          ctx.stroke();
          ctx.restore();

          ctx.fillStyle = "#8f8874";
          ctx.font = `${9 / (cam.scale > 1.2 ? 1.1 : 1)}px Recursive, monospace`;
          ctx.textAlign = "right";
          ctx.textBaseline = "bottom";
          ctx.fillText(`${sg.items.length} works`, labelX - 4, labelY - 1);

          ctx.fillStyle = "#efe6d0";
          ctx.font = `${10.5 / (cam.scale > 1.2 ? 1.1 : 1)}px Recursive, sans-serif`;
          ctx.textAlign = "right";
          ctx.textBaseline = "top";
          ctx.fillText(sg.label, labelX - 4, labelY + 1);
        });

        ctx.restore();
      }
      pixelHitsRef.current = nextHits;

      ctx.restore();
      ctx.restore();
      raf = window.requestAnimationFrame(render);
    };

    raf = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(raf);
  }, [geometry, clusters, edges, activeIdx, selectedIndex]);

  // Pointer drag-to-pan, mouse-wheel zoom & zoomed pixel hover tooltip
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    dragRef.current = {
      active: true,
      sx: e.clientX,
      sy: e.clientY,
      ox: targetCamRef.current.panX,
      oy: targetCamRef.current.panY,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;

    if (dragRef.current.active) {
      const dx = e.clientX - dragRef.current.sx;
      const dy = e.clientY - dragRef.current.sy;
      if (Math.hypot(dx, dy) > 4) dragRef.current.moved = true;
      targetCamRef.current.panX = dragRef.current.ox + dx;
      targetCamRef.current.panY = dragRef.current.oy + dy;
      return;
    }

    if (selectedIndex !== null && pixelHitsRef.current.length) {
      let best: { item: ResearchItem; x: number; y: number } | null = null;
      let bestD = 12;
      for (const h of pixelHitsRef.current) {
        const d = Math.hypot(mx - h.x, my - h.y);
        if (d < bestD) {
          bestD = d;
          best = { item: h.item, x: h.x, y: h.y };
        }
      }
      setHoveredPixel(best);
    } else if (hoveredPixel) {
      setHoveredPixel(null);
    }
  };

  const handlePointerUp = () => {
    if (dragRef.current.active && !dragRef.current.moved && hoveredPixel) {
      onInspectItem(hoveredPixel.item);
    }
    dragRef.current.active = false;
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const factor = e.deltaY < 0 ? 1.12 : 0.9;
    const next = Math.max(0.68, Math.min(2.8, targetCamRef.current.scale * factor));
    targetCamRef.current.scale = next;
  };

  const activeCluster = selectedIndex !== null ? clusters[selectedIndex] : null;
  const connectedNeighbors = useMemo(() => {
    if (selectedIndex === null) return [];
    const list: Array<{ cluster: ClusterNode; shared: number }> = [];
    for (const e of edges) {
      const other = e.a === selectedIndex ? e.b : e.b === selectedIndex ? e.a : -1;
      if (other >= 0 && clusters[other]) list.push({ cluster: clusters[other], shared: e.weight });
    }
    return list.sort((a, b) => b.shared - a.shared).slice(0, 8);
  }, [edges, selectedIndex, clusters]);

  return (
    <div ref={containerRef} className="fixed inset-0 overflow-hidden bg-hb-bg select-none">
      {/* FULL-BLEED INTERACTIVE RADIAL CANVAS WITH DRAG + WHEEL ZOOM */}
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => {
          dragRef.current.active = false;
          setHoveredPixel(null);
        }}
        onWheel={handleWheel}
        className={cn("block h-full w-full", hoveredPixel ? "cursor-pointer" : "cursor-grab active:cursor-grabbing")}
      />

      {/* INTERACTIVE SVG LABELS & HUB TARGETS SYNCED WITH CAMERA SPRING */}
      <svg
        width={geometry.w}
        height={geometry.h}
        viewBox={`0 0 ${geometry.w} ${geometry.h}`}
        className="pointer-events-none absolute inset-0"
      >
        <g
          transform={`translate(${geometry.cx + svgOverlay.panX} ${geometry.cy + svgOverlay.panY}) scale(${svgOverlay.scale}) translate(${-geometry.cx} ${-geometry.cy})`}
        >
          {geometry.nodes.map((n, idx) => {
            const c = clusters[idx];
            const isSelf = activeIdx === idx;
            const isConnected =
              activeIdx !== null &&
              edges.some((e) => (e.a === activeIdx && e.b === idx) || (e.b === activeIdx && e.a === idx));
            const isDimmed = activeIdx !== null && !isSelf && !isConnected;
            const hideOverviewLabel = selectedIndex !== null && idx === selectedIndex && svgOverlay.zoomMix > 0.35;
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
                <circle cx={n.hx} cy={n.hy} r={22} fill="transparent" />
                {!hideOverviewLabel && (
                  <>
                    <text
                      x={n.lx}
                      y={n.ly}
                      textAnchor={anchor}
                      dominantBaseline="central"
                      style={{
                        paintOrder: "stroke",
                        stroke: "#13120e",
                        strokeWidth: "4px",
                        fontSize: geometry.isPhone ? "10px" : "12px",
                        fontVariationSettings: '"MONO" 0',
                        opacity: selectedIndex !== null ? Math.max(0.22, 1 - svgOverlay.zoomMix * 0.65) : 1,
                      }}
                      fill={isSelf ? "#ff6a3d" : isDimmed ? "#4a4536" : "#efe6d0"}
                    >
                      {c.label}
                    </text>
                    <text
                      x={n.lx}
                      y={n.ly + (geometry.isPhone ? 11 : 13)}
                      textAnchor={anchor}
                      dominantBaseline="central"
                      style={{
                        paintOrder: "stroke",
                        stroke: "#13120e",
                        strokeWidth: "3.5px",
                        fontSize: geometry.isPhone ? "9px" : "10.5px",
                        fontVariationSettings: '"MONO" 0.5',
                        opacity: selectedIndex !== null ? Math.max(0.18, 1 - svgOverlay.zoomMix * 0.7) : 1,
                      }}
                      fill={isSelf ? "#ff6a3d" : isDimmed ? "#322f25" : "#8f8874"}
                    >
                      {c.items.length} items
                    </text>
                  </>
                )}
              </g>
            );
          })}
        </g>
      </svg>

      {/* FLOATING PAPER TOOLTIP ON ZOOMED PIXEL HOVER */}
      {hoveredPixel && (
        <div
          style={{
            left: Math.min(geometry.w - 280, Math.max(16, hoveredPixel.x + 14)),
            top: Math.max(76, hoveredPixel.y - 36),
          }}
          className="pointer-events-none fixed z-40 max-w-[270px] rounded-[7px] border border-hb-line bg-hb-inset px-3 py-2 shadow-[0_14px_34px_rgba(0,0,0,0.65)]"
        >
          <div className="text-[12px] text-hb-ink leading-snug line-clamp-2">
            {formatDisplayTitle(hoveredPixel.item.title)}
          </div>
          <div className="mt-1 text-[10.5px] text-hb-hot hb-mono-half">
            {hoveredPixel.item.labs?.[0] || hoveredPixel.item.published} · {formatMetricBadge(hoveredPixel.item, "popular")}
          </div>
        </div>
      )}

      {/* LENS SWITCHER — RESPONSIVE POSITION BELOW HEADER */}
      <div className="pointer-events-auto absolute left-1/2 -translate-x-1/2 md:left-9 md:translate-x-0 top-[118px] md:top-[76px] z-20 inline-flex items-center gap-0.5 rounded-[7px] bg-hb-raise p-[2px]">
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
              "h-[24px] rounded-[5px] px-2.5 text-[11.5px] transition-colors whitespace-nowrap",
              lens === opt.id ? "bg-hb-ink text-hb-bg" : "text-hb-dim hover:text-hb-ink"
            )}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* BOTTOM-LEFT EDITORIAL OVERLAY — CLEAN & READABLE ON ALL SCREENS */}
      <section
        className={cn(
          "pointer-events-auto absolute bottom-5 sm:bottom-7 left-4 right-4 sm:right-auto sm:left-9 z-20 sm:max-w-[312px] text-[12.5px] sm:text-[13px] leading-[1.38] transition-opacity duration-300",
          activeCluster && "hidden lg:block"
        )}
        style={{ background: "radial-gradient(ellipse at 30% 60%, #13120e 45%, transparent 82%)" }}
      >
        <h1 className="text-[13px] font-normal text-hb-ink mb-1.5">
          Physical AI Research Intelligence
        </h1>
        <p className="text-[12.5px] text-hb-dim mb-2">
          {allItems.length} English papers &amp; repos across China, USA, Europe, RL, VLAs, Simulation &amp; open code.
          Click any sector or{" "}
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

      {/* BOTTOM-RIGHT 5-COLUMN STACKED STATS */}
      <div
        className={cn(
          "pointer-events-none fixed bottom-7 right-9 z-10 hidden md:grid grid-cols-5 gap-x-6 gap-y-1 text-right hb-mono-half transition-opacity duration-300",
          activeCluster && "opacity-0"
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
          Each wedge is a research cluster and every pixel a paper. Scroll or click to zoom.
        </div>
      </div>

      {/* RIGHT SLIDE-OVER INSPECTOR DRAWER (DESKTOP RIGHT / MOBILE BOTTOM SHEET) */}
      <aside
        aria-hidden={!activeCluster}
        className={cn(
          "fixed z-30 bg-hb-bg px-6 sm:px-8 py-5 pb-10 overflow-y-auto transition-transform duration-500 ease-[cubic-bezier(0.2,0.7,0.2,1)]",
          // Mobile & Tablet (< 900px / lg): crisp bottom sheet
          "inset-x-0 bottom-0 h-[52vh] border-t border-hb-line",
          // Desktop (>= lg): anchored strictly to RIGHT (`lg:left-auto lg:right-0`), matching hexbrainai.com!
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
                  {activeCluster.code} · {activeCluster.groupTag || "Research Cluster"}
                </span>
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

            {activeCluster.subgroups.length > 0 && (
              <div className="mb-6">
                <div className="hb-kicker mb-2">Breakdown in this cluster</div>
                <div className="space-y-1">
                  {activeCluster.subgroups.map((sg) => (
                    <div key={sg.label} className="flex items-baseline gap-2 py-0.5 text-[13px]">
                      <span className="text-hb-ink truncate">{sg.label}</span>
                      <span className="hb-dotted-leader" />
                      <span className="text-[11.5px] text-hb-dim hb-mono">{sg.items.length}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="mb-6">
              <div className="hb-kicker mb-2">Notable papers &amp; code</div>
              <div className="divide-y divide-hb-line border-t border-hb-line">
                {activeCluster.items.slice(0, 7).map((it) => (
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
          </>
        )}
      </aside>
    </div>
  );
}
