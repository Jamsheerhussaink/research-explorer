import type { FilterState, MetaData, ResearchItem, UserItemMeta, UserState } from "./types";

export const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export const STATUS_LABELS: Record<string, string> = {
  "": "Inbox",
  to_read: "To Read",
  reading: "Reading",
  read: "Read",
  implemented: "Implemented",
};

export const DOMAIN_OPTIONS = [
  "Physical AI",
  "AI and ML",
  "Robotics",
  "Reinforcement Learning",
  "Agentic AI",
  "Books",
] as const;

export const ENTITY_OPTIONS = [
  "Policy / Model",
  "Framework / Tool",
  "Research Finding",
] as const;

export const REGION_OPTIONS = [
  "China Research",
  "USA Research",
  "Europe Research",
] as const;

export interface ResearchStream {
  id: string;
  group: "region" | "policy" | "framework";
  title: string;
  subtitle: string;
}

export const RESEARCH_STREAMS: ResearchStream[] = [
  {
    id: "china",
    group: "region",
    title: "China Research",
    subtitle: "Tsinghua · Shanghai AI Lab · BAAI · Xiaomi · Unitree",
  },
  {
    id: "usa",
    group: "region",
    title: "USA Research",
    subtitle: "Google DeepMind · NVIDIA · Physical Intelligence · Stanford",
  },
  {
    id: "europe",
    group: "region",
    title: "Europe Research",
    subtitle: "ETH Zurich · TU Munich · Oxford · other labs",
  },
  {
    id: "rl",
    group: "policy",
    title: "Reinforcement Learning Policies",
    subtitle: "PPO · SAC · Offline RL (CQL, IQL, Decision Transformer) · Model-based RL",
  },
  {
    id: "vla",
    group: "policy",
    title: "VLA & Foundation Policies",
    subtitle: "RDT · X-VLA · OpenVLA · π0 · GR00T · Diffusion & IMLE Policies",
  },
  {
    id: "agentic",
    group: "policy",
    title: "Agentic AI & Robotic Agents",
    subtitle: "Multi-agent planning · Tool use · ReAct · SayCan · VoxPoser",
  },
  {
    id: "sim",
    group: "framework",
    title: "Simulation & Physics Frameworks",
    subtitle: "MuJoCo · Isaac Lab · rsl_rl · legged_gym · domain randomisation",
  },
  {
    id: "implementations",
    group: "framework",
    title: "Frameworks, SDKs & Benchmarks",
    subtitle: "LeRobot · d3rlpy · D4RL · Minari · AutoGen · LangGraph · Checkpoints",
  },
];

const NON_ENGLISH_RE = /[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af\u0400-\u04ff\u0600-\u06ff\u0e00-\u0e7f\u0900-\u097f]/;

export function isEnglishItemText(item: ResearchItem): boolean {
  const txt = `${item.title || ""} ${item.abstract || ""} ${item.venue || ""}`;
  return !NON_ENGLISH_RE.test(txt);
}

export function formatDisplayTitle(raw: string): string {
  return (raw || "")
    .replace(/\$\\?pi_\{?0\.5\}?\$/gi, "π0.5")
    .replace(/\$π_\{?0\.5\}?\$/g, "π0.5")
    .replace(/\$\\?pi_\{?0\}?\$/gi, "π0")
    .replace(/\$π_\{?0\}?\$/g, "π0")
    .replace(/\$\\cdot\$/g, "·")
    .replace(/\$([^$]{1,30})\$/g, "$1")
    .replace(/\\text\{([^}]*)\}/g, "$1")
    .trim();
}

export function matchesStream(item: ResearchItem, streamId: string): boolean {
  if (!streamId) return true;
  const blob = item._blob || `${item.title || ""} ${item.abstract || ""}`.toLowerCase();
  const regions = item.regions || [];
  const domains = item.domains || [];
  const tags = item.tags || [];
  const topics = item.topics || [];
  const methods = item.methods || [];

  switch (streamId) {
    case "china":
      return (
        regions.includes("China Research") ||
        /\b(tsinghua|shanghai ai lab|opendrivelab|internrobotics|baai|robobrain|emu3|xiaomi[- ]robotics|unitree|peking university|zhejiang university|cuhk)\b/i.test(blob)
      );
    case "usa":
      return (
        regions.includes("USA Research") ||
        /\b(google deepmind|deepmind|gemini robotics|nvidia|isaac|gr00t|physical intelligence|openpi|stanford|berkeley|mit|carnegie mellon|openvla|diffusion_policy)\b/i.test(blob)
      );
    case "europe":
      return (
        regions.includes("Europe Research") ||
        /\b(eth zurich|leggedrobotics|rsl_rl|tu munich|technical university of munich|pianomime|oxford|ori-arg|epfl|imperial college|cambridge|max planck|inria|tu delft)\b/i.test(blob)
      );
    case "rl":
      return (
        domains.includes("Reinforcement Learning") ||
        methods.includes("Reinforcement Learning") ||
        /\b(ppo|sac|td3|grpo|offline rl|offline reinforcement|model[- ]based rl|reinforcement learning|actor[- ]critic|conservative q[- ]learning|cql|implicit q[- ]learning|iql|decision transformer|cal[- ]ql|d4rl|d3rlpy)\b/i.test(blob)
      );
    case "agentic":
      return (
        methods.includes("Agentic / Multi-Agent") ||
        tags.some((t) => t === "Agentic AI" || t === "Embodied Agent") ||
        /\b(agentic|ai agents?|autonomous agents?|multi[- ]?agent|embodied agents?|robot(?:ic)? agents?|tool[- ]use|function calling|code as policies|saycan|voxposer|tidybot|voyager|inner monologue|reflexion|autogen|langgraph)\b/i.test(blob)
      );
    case "vla":
      return (
        (item.policies || []).includes("VLA Policy") ||
        topics.some((t) => t.includes("VLA") || t.includes("VLMs")) ||
        /\b(rdt[- ]?1b|robotics diffusion transformer|x-?vla|openvla|openpi|π_?0(?:\.5)?|pi0(?:\.5)?|rt-2|gr00t|gemini robotics|vision-language-action|\bvla\b)\b/i.test(blob)
      );
    case "sim":
      return (
        (item.frameworks || []).some((f) => f.includes("Isaac") || f.includes("MuJoCo") || f.includes("ROS")) ||
        topics.some((t) => t.includes("Sim-to-Real") || t.includes("Physics Sim")) ||
        methods.includes("Sim-to-Real") ||
        tags.some((t) => t === "MuJoCo" || t === "Isaac Lab" || t === "Sim2Real") ||
        /\b(mujoco|dm_control|isaac\s?(?:lab|sim|gym)|domain randomi[zs]ation|sim[- ]?to[- ]?real|sim2real|system identification)\b/i.test(blob)
      );
    case "implementations":
      return (
        item.kind === "repo" ||
        Boolean(item.code) ||
        (item.frameworks || []).length > 0 ||
        tags.some((t) => ["Dataset", "Checkpoints", "Reproduction", "LeRobot"].includes(t)) ||
        /\b(github|dataset|datasets|checkpoint|checkpoints|weights|reproduc|lerobot|openpi|openvla|d3rlpy|d4rl|minari|autogen|langgraph)\b/i.test(blob)
      );
    default:
      return true;
  }
}

export const RANK_VIEW_KEYS = new Set([
  "monthly_top",
  "yearly_top",
  "all_time",
  "trending",
  "popular",
  "rated",
]);

export function safeUrl(url?: string): string {
  const s = String(url || "").trim();
  return /^https?:\/\//i.test(s) ? s : "";
}

export function isRecentDate(dateStr: string | undefined, days: number, refDate?: string): boolean {
  if (!dateStr) return false;
  const ref = refDate ? new Date(`${refDate}T00:00:00Z`) : new Date();
  const dt = new Date(`${dateStr.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(dt.getTime())) return false;
  const diff = (ref.getTime() - dt.getTime()) / (1000 * 60 * 60 * 24);
  return diff >= -1 && diff <= days;
}

export function osaDistance(a: string, b: string, maxD: number): number {
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > maxD) return maxD + 1;
  const dp: number[][] = Array.from({ length: la + 1 }, () => new Array(lb + 1).fill(0));
  for (let i = 0; i <= la; i++) dp[i][0] = i;
  for (let j = 0; j <= lb; j++) dp[0][j] = j;
  for (let i = 1; i <= la; i++) {
    for (let j = 1; j <= lb; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, dp[i - 2][j - 2] + 1);
      }
      dp[i][j] = val;
    }
  }
  return dp[la][lb];
}

export function buildVocabulary(items: ResearchItem[]): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>();
  for (const item of items) {
    const tokens = (item._blob || "").match(/[a-z0-9]{4,}/g) || [];
    for (const tok of tokens) {
      const ch = tok[0];
      if (!map.has(ch)) map.set(ch, new Set());
      map.get(ch)!.add(tok);
    }
  }
  return map;
}

export function expandSearchWords(query: string, vocab: Map<string, Set<string>>): string[][] {
  const rawTokens = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  return rawTokens.map((word) => {
    const variants = [word];
    if (/^[a-z0-9]{4,}$/.test(word)) {
      const maxD = word.length >= 8 ? 2 : 1;
      const pool = vocab.get(word[0]);
      if (pool) {
        for (const cand of pool) {
          if (cand === word) continue;
          if (cand.startsWith(word) || osaDistance(word, cand, maxD) <= maxD) {
            variants.push(cand);
          }
          if (variants.length >= 16) break;
        }
      }
    }
    return variants;
  });
}

export function getHighlightTerms(queries: string[], vocab: Map<string, Set<string>>): string[] {
  const out: string[] = [];
  for (const rawQ of queries) {
    const cleaned = rawQ
      .replace(/-\"[^\"]+\"|-\S+/g, " ")
      .replace(/\bOR\b|\|/g, " ")
      .replace(/\"/g, " ")
      .trim();
    if (!cleaned) continue;
    for (const variants of expandSearchWords(cleaned, vocab)) {
      for (const v of variants.slice(0, 4)) out.push(v);
    }
  }
  return [...new Set(out)];
}

export function matchesSmartQuery(query: string, haystack: string, vocab: Map<string, Set<string>>): boolean {
  const trimmed = query.trim();
  if (!trimmed) return true;
  const branches = trimmed.split(/\s+(?:OR|\|)\s+|\s*\|\s*/i).map((b) => b.trim()).filter(Boolean);
  if (!branches.length) return true;

  return branches.some((branch) => {
    const negPhrases: string[] = [];
    const posPhrases: string[] = [];
    const rest = branch.replace(/(-?)"([^"]+)"/g, (_m, neg, phrase) => {
      const p = phrase.trim().toLowerCase();
      if (p) (neg ? negPhrases : posPhrases).push(p);
      return " ";
    });

    const negWords: string[] = [];
    const posWords: string[] = [];
    for (const tok of rest.split(/\s+/).filter(Boolean)) {
      if (tok.startsWith("-") && tok.length > 1) negWords.push(tok.slice(1).toLowerCase());
      else posWords.push(tok.toLowerCase());
    }

    for (const np of negPhrases) {
      if (haystack.includes(np)) return false;
    }
    for (const nw of negWords) {
      if (haystack.includes(nw)) return false;
    }
    for (const pp of posPhrases) {
      if (!haystack.includes(pp)) return false;
    }
    if (posWords.length) {
      const expanded = expandSearchWords(posWords.join(" "), vocab);
      if (!expanded.every((variants) => variants.some((v) => haystack.includes(v)))) return false;
    }
    return true;
  });
}

export function classifyClientItem(raw: ResearchItem, meta: MetaData): ResearchItem {
  const text = `${raw.title || ""} ${raw.abstract || ""} ${(raw.tags || []).join(" ")}`.toLowerCase();
  const areas: string[] = [];
  const topics: string[] = [];
  const methods: string[] = [];

  if (/manipulat|grasp|bimanual|dexter|tactile/.test(text)) {
    areas.push("Manipulation & Dexterity");
    topics.push("Manipulation & Dexterity > Grasping & Pick-and-Place");
  }
  if (/vla|diffusion|flow matching|imle|imitation|action chunk|teleop/.test(text)) {
    areas.push("Policy Learning & Imitation");
    topics.push(
      /vla|vision-language-action/.test(text)
        ? "Policy Learning & Imitation > VLA & Action Models"
        : "Policy Learning & Imitation > Diffusion & Flow Policies"
    );
  }
  if (/reinforcement|ppo|grpo|sac|td3|humanoid|quadruped|mpc/.test(text)) {
    areas.push("RL, Control & Locomotion");
    topics.push("RL, Control & Locomotion > Reinforcement Learning");
  }
  if (/sim-to-real|sim2real|isaac|mujoco|world model|gaussian|digital twin/.test(text)) {
    areas.push("Simulation & World Models");
    topics.push("Simulation & World Models > Sim-to-Real Transfer");
  }
  if (/vlm|multimodal|reasoning|post-training|memory|agent|transformer|attention/.test(text)) {
    areas.push("Foundation Models & Reasoning");
    topics.push("Foundation Models & Reasoning > VLMs & Spatial Reasoning");
  }
  if (!areas.length) {
    areas.push("Data, Benchmarks & Systems");
    topics.push("Data, Benchmarks & Systems > Datasets & Scaling");
  }

  if (/diffusion|flow/.test(text)) methods.push("Diffusion / Flow");
  if (/vla|vlm/.test(text)) methods.push("VLA / VLM");
  if (/reinforcement|ppo|grpo|sac|td3/.test(text)) methods.push("Reinforcement Learning");
  if (/imitation|behavior cloning/.test(text)) methods.push("Imitation / BC");
  if (/world model/.test(text)) methods.push("World Model");
  if (/sim-to-real|sim2real/.test(text)) methods.push("Sim-to-Real");

  const tracks: string[] = [];
  for (const tr of meta.tracks || []) {
    if ((tr.keywords || []).some((kw) => text.includes(kw.toLowerCase()))) {
      tracks.push(tr.name);
    }
  }
  if (!tracks.length) tracks.push("Manual & Custom");

  const domains: string[] = [];
  if (/physical ai|embodied|vla|vision-language-action|world model|sim2real|sim-to-real|digital twin|isaac|mujoco|visuomotor/.test(text)) {
    domains.push("Physical AI");
  }
  if (/transformer|attention|llm|vlm|vision-language|diffusion|flow|multimodal|reasoning|bert|gpt|clip|lora|foundation model|generative/.test(text)) {
    domains.push("AI and ML");
  }
  if (/robot|manipulat|humanoid|bimanual|dexterous|tactile|grasp|lerobot|imitation|behavior cloning|imle policy/.test(text)) {
    domains.push("Robotics");
  }
  if (/reinforcement|ppo|sac|grpo|rlhf|dpo|offline rl|actor-critic|dreamer|policy gradient|q-learning/.test(text)) {
    domains.push("Reinforcement Learning");
  }
  if (/agentic|ai agent|autonomous agent|embodied agent|multi-agent|saycan|voxposer|react|langgraph|autogen|tool-use/.test(text)) {
    domains.push("Agentic AI");
  }
  if ((raw.kind || "").toLowerCase() === "book") {
    domains.push("Books");
  }
  if (!domains.length) domains.push("AI and ML");

  return {
    ...raw,
    areas: raw.areas?.length ? raw.areas : areas,
    topics: raw.topics?.length ? raw.topics : topics,
    methods: raw.methods?.length ? raw.methods : methods,
    policies: raw.policies?.length ? raw.policies : [],
    frameworks: raw.frameworks?.length ? raw.frameworks : [],
    entity_type:
      raw.entity_type ||
      (raw.kind === "repo"
        ? "Framework / Tool"
        : raw.kind === "book" || /benchmark|survey|study|analysis/i.test(raw.title || "")
          ? "Research Finding"
          : "Policy / Model"),
    tracks: raw.tracks?.length ? raw.tracks : tracks,
    domains: raw.domains?.length ? raw.domains : domains,
    sources: raw.sources?.length ? raw.sources : ["Manual"],
    isCustom: true,
  };
}

export function prepareCorpus(baseItems: ResearchItem[], userState: UserState, meta: MetaData): ResearchItem[] {
  const newDays = Number(meta.site?.new_days || 7);
  const custom = (userState.customItems || []).map((it) => classifyClientItem(it, meta));
  const seen = new Set<string>();
  const out: ResearchItem[] = [];

  for (const item of [...custom, ...baseItems]) {
    if (!item || !item.id || seen.has(item.id) || !isEnglishItemText(item)) continue;
    seen.add(item.id);
    const blob = [
      item.title,
      (item.authors || []).join(" "),
      (item.institutions || []).join(" "),
      (item.labs || []).join(" "),
      (item.regions || []).join(" "),
      item.abstract,
      item.venue,
      (item.categories || []).join(" "),
      (item.tags || []).join(" "),
      (item.topics || []).join(" "),
      (item.methods || []).join(" "),
      (item.policies || []).join(" "),
      (item.frameworks || []).join(" "),
      item.entity_type,
      (item.tracks || []).join(" "),
      (item.domains || []).join(" "),
      (item.sources || []).join(" "),
      item.url,
      item.code,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    out.push({
      ...item,
      _blob: blob,
      _isNew: isRecentDate(item.published || item.added_at, newDays, meta.generated_date),
    });
  }
  return out;
}

export function rankingScores(item: ResearchItem, u: UserItemMeta, refDate?: string) {
  const up = Number(item.upvotes) || 0;
  const st = Number(item.stars) || 0;
  const ci = Number(item.citations) || 0;
  const starBoost = u.starred ? 1 : 0;
  const dt = item.published || item.added_at;
  const recBoost = isRecentDate(dt, 14, refDate) ? 120 : isRecentDate(dt, 45, refDate) ? 40 : 0;
  return {
    monthly_top: up * 12 + ci * 20 + Math.round(Math.sqrt(st) * 4) + starBoost * 50,
    yearly_top: ci * 25 + up * 15 + Math.round(st / 15) + starBoost * 100,
    all_time: ci * 25 + up * 12 + Math.round(st / 25) + starBoost * 100,
    trending: up * 20 + Math.round(Math.sqrt(st) * 6) + recBoost + starBoost * 50,
    popular: st + ci * 15 + up * 25 + starBoost * 500,
    rated: up * 100 + starBoost * 50000 + Math.round(st / 10),
  };
}

export function formatMetricBadge(item: ResearchItem, mode: string): string {
  const up = Number(item.upvotes) || 0;
  const st = Number(item.stars) || 0;
  const ci = Number(item.citations) || 0;
  if (mode === "rated" && up > 0) return `▲ ${up}`;
  if (mode === "all_time" && ci > 0) return `${ci.toLocaleString()} cites`;
  if (mode === "popular" && st > 0 && st >= ci * 5) return `★ ${st.toLocaleString()}`;
  if (mode === "trending" && up > 0) return `▲ ${up}`;
  if (ci >= 10) return `${ci.toLocaleString()} cites`;
  if (up > 0) return `▲ ${up}`;
  if (st > 0) return `★ ${st.toLocaleString()}`;
  return (item.published || "").slice(0, 7);
}

export function filterAndSortItems(
  allItems: ResearchItem[],
  state: FilterState,
  getItemMeta: (id: string) => UserItemMeta,
  vocab: Map<string, Set<string>>,
  meta: MetaData,
  ignoreTagCloud = false
): ResearchItem[] {
  const defaultYear = (meta.generated_date || "2026").slice(0, 4);
  const queries = [state.q, state.q2, state.q3].map((s) => s.trim()).filter(Boolean);

  const out: ResearchItem[] = [];
  for (const item of allItems) {
    const u = getItemMeta(item.id);
    if (state.domain && !(item.domains || []).includes(state.domain)) continue;
    if (state.region && !(item.regions || []).includes(state.region)) continue;
    if (state.stream && !matchesStream(item, state.stream)) continue;
    if (state.scope && !(item.tracks || []).includes(state.scope)) continue;
    if (state.kind && item.kind !== state.kind) continue;
    if (state.source && !(item.sources || []).includes(state.source)) continue;
    if (state.year && !(item.published || "").startsWith(state.year)) continue;
    if (state.month && (item.published || "").slice(5, 7) !== state.month) continue;
    if (state.area && !(item.areas || []).includes(state.area)) continue;
    if (state.topic && !(item.topics || []).includes(state.topic)) continue;
    if (state.method && !(item.methods || []).includes(state.method)) continue;
    if (state.entity && (item.entity_type || "Research Finding") !== state.entity) continue;
    if (state.policy && !(item.policies || []).includes(state.policy)) continue;
    if (state.framework && !(item.frameworks || []).includes(state.framework)) continue;

    if (state.status === "new" && !item._isNew) continue;
    if (state.status === "unreviewed" && u.status) continue;
    if (state.status && state.status !== "new" && state.status !== "unreviewed" && u.status !== state.status) continue;

    if (state.collection && !(u.collections || []).includes(state.collection)) continue;

    const scores = rankingScores(item, u, meta.generated_date);
    if (state.link === "monthly_top" || state.link === "trending") {
      const winDays = state.link === "trending" ? 45 : 31;
      if (!state.year && !state.month && !isRecentDate(item.published || item.added_at, winDays, meta.generated_date)) continue;
      if (!state.year && !state.month && scores[state.link] <= 0) continue;
    }
    if (state.link === "yearly_top" && !state.year) {
      if (!(item.published || "").startsWith(defaultYear)) continue;
    }
    if (state.link === "all_time" && !state.year) {
      if (!((item.citations || 0) > 0 || (item.stars || 0) >= 50 || (item.upvotes || 0) >= 15 || u.starred)) continue;
    }
    if (state.link === "popular" && !state.year && scores.popular <= 0) continue;
    if (state.link === "rated" && !((item.upvotes || 0) > 0 || u.starred)) continue;
    if (state.link === "code" && !item.code) continue;
    if (state.link === "project" && !item.project) continue;
    if (state.link === "pdf" && !item.pdf) continue;
    if (state.link === "notes" && !(u.notes || "").trim()) continue;
    if (state.link === "starred" && !u.starred) continue;

    if (state.author && !(item.authors || []).includes(state.author)) continue;

    if (!ignoreTagCloud && state.tags.length) {
      const itemTags = new Set([...(item.tags || []), ...(item.sources || []), item.venue].filter(Boolean));
      if (!state.tags.every((t) => itemTags.has(t))) continue;
    }

    if (queries.length) {
      const haystack = u.notes ? `${item._blob} ${u.notes.toLowerCase()}` : item._blob || "";
      const hits = queries.map((q) => matchesSmartQuery(q, haystack, vocab));
      const ok = state.mode === "or" ? hits.some(Boolean) : hits.every(Boolean);
      if (!ok) continue;
    }

    out.push(item);
  }

  const statusWeight: Record<string, number> = { implemented: 4, reading: 3, to_read: 2, read: 1, "": 0 };
  out.sort((a, b) => {
    const ua = getItemMeta(a.id);
    const ub = getItemMeta(b.id);
    switch (state.sort) {
      case "oldest":
        return (a.published || "").localeCompare(b.published || "");
      case "priority": {
        const sa = (ua.starred ? 10 : 0) + (statusWeight[ua.status] || 0);
        const sb = (ub.starred ? 10 : 0) + (statusWeight[ub.status] || 0);
        return sb - sa || (b.published || "").localeCompare(a.published || "");
      }
      case "monthly_top":
      case "yearly_top":
      case "all_time":
      case "trending":
      case "popular":
      case "rated": {
        const sa = rankingScores(a, ua, meta.generated_date)[state.sort];
        const sb = rankingScores(b, ub, meta.generated_date)[state.sort];
        return sb - sa || (b.published || "").localeCompare(a.published || "");
      }
      case "title_az":
        return (a.title || "").localeCompare(b.title || "");
      case "title_za":
        return (b.title || "").localeCompare(a.title || "");
      case "authors_desc":
        return (b.authors || []).length - (a.authors || []).length;
      case "newest":
      default:
        return (b.published || "").localeCompare(a.published || "") || (Number(b.upvotes) || 0) - (Number(a.upvotes) || 0);
    }
  });

  return out;
}

export function makeBibtex(item: ResearchItem): string {
  const authors = (item.authors || ["Unknown"]).join(" and ");
  const year = (item.published || "2026").slice(0, 4);
  const firstAuth = ((item.authors || ["item"])[0].split(" ").pop() || "item").toLowerCase().replace(/[^a-z0-9]/g, "");
  const keyWord = (item.title || "work").toLowerCase().replace(/[^a-z0-9\s]/g, "").trim().split(/\s+/)[0] || "paper";
  const key = `${firstAuth}${year}${keyWord}`;
  if (item.arxiv_id) {
    return `@article{${key},\n  title={${item.title}},\n  author={${authors}},\n  journal={arXiv preprint arXiv:${item.arxiv_id}},\n  year={${year}}\n}`;
  }
  return `@misc{${key},\n  title={${item.title}},\n  author={${authors}},\n  howpublished={\\url{${item.url || ""}}},\n  year={${year}}\n}`;
}

export function downloadBlob(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
