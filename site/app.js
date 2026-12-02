(function () {
  'use strict';

  const STORAGE_KEY = 'rr-user-state-v1';
  const THEME_KEY = 'rr-theme';

  const RAW_DATA = JSON.parse(document.getElementById('app-data').textContent || '{}');
  const META = RAW_DATA.meta || {};
  const BASE_ITEMS = Array.isArray(RAW_DATA.items) ? RAW_DATA.items : [];
  const SITE_CFG = META.site || {};
  const NEW_DAYS = Number(SITE_CFG.new_days || 7);

  const STATUS_LABELS = {
    '': 'Unreviewed',
    to_read: 'To Read',
    reading: 'Reading',
    read: 'Read',
    implemented: 'Implemented',
  };

  // ---------- Utilities ----------
  function escHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeUrl(url) {
    const s = String(url || '').trim();
    return /^https?:\/\//i.test(s) ? s : '';
  }

  function isRecentDate(dateStr, days) {
    if (!dateStr) return false;
    const ref = META.generated_date ? new Date(META.generated_date + 'T00:00:00Z') : new Date();
    const dt = new Date(dateStr + 'T00:00:00Z');
    if (Number.isNaN(dt.getTime())) return false;
    const diff = (ref.getTime() - dt.getTime()) / (1000 * 60 * 60 * 24);
    return diff >= -1 && diff <= days;
  }

  function osaDistance(a, b, maxD) {
    const la = a.length;
    const lb = b.length;
    if (Math.abs(la - lb) > maxD) return maxD + 1;
    const dp = Array.from({ length: la + 1 }, () => new Array(lb + 1).fill(0));
    for (let i = 0; i <= la; i++) dp[i][0] = i;
    for (let j = 0; j <= lb; j++) dp[0][j] = j;
    for (let i = 1; i <= la; i++) {
      let rowMin = maxD + 1;
      for (let j = 1; j <= lb; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        let val = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
          val = Math.min(val, dp[i - 2][j - 2] + 1);
        }
        dp[i][j] = val;
        if (val < rowMin) rowMin = val;
      }
      if (rowMin > maxD && i < la) {
        // Still allow transpositions on next row; keep simple guard
      }
    }
    return dp[la][lb];
  }

  function downloadBlob(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  // ---------- User State (localStorage) ----------
  function loadUserState() {
    const defaults = {
      itemsMeta: {},
      collections: Array.isArray(META.default_collections) && META.default_collections.length
        ? [...META.default_collections]
        : ['Core Reading', 'Policy Architectures', 'Sim-to-Real & Lab', 'Implement Next'],
      customItems: [],
    };
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw);
      return {
        itemsMeta: parsed.itemsMeta && typeof parsed.itemsMeta === 'object' ? parsed.itemsMeta : {},
        collections: Array.isArray(parsed.collections) && parsed.collections.length
          ? parsed.collections
          : defaults.collections,
        customItems: Array.isArray(parsed.customItems) ? parsed.customItems : [],
      };
    } catch (e) {
      return defaults;
    }
  }

  let userState = loadUserState();

  function saveUserState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(userState));
    } catch (e) {
      // ignore quota errors
    }
  }

  function getItemMeta(id) {
    return userState.itemsMeta[id] || { status: '', starred: false, notes: '', collections: [] };
  }

  function updateItemMeta(id, patch) {
    const prev = getItemMeta(id);
    userState.itemsMeta[id] = {
      status: patch.status !== undefined ? patch.status : prev.status || '',
      starred: patch.starred !== undefined ? patch.starred : !!prev.starred,
      notes: patch.notes !== undefined ? patch.notes : prev.notes || '',
      collections: patch.collections !== undefined ? patch.collections : [...(prev.collections || [])],
    };
    saveUserState();
  }

  // ---------- Client-side light auto-classifier for browser-added items ----------
  function classifyClientItem(raw) {
    const text = `${raw.title || ''} ${raw.abstract || ''} ${(raw.tags || []).join(' ')}`.toLowerCase();
    const areas = [];
    const topics = [];
    const methods = [];
    if (/manipulat|grasp|bimanual|dexter|tactile/.test(text)) {
      areas.push('Manipulation & Dexterity');
      topics.push('Manipulation & Dexterity > Grasping & Pick-and-Place');
    }
    if (/vla|diffusion|flow matching|imle|imitation|action chunk|teleop/.test(text)) {
      areas.push('Policy Learning & Imitation');
      topics.push(
        /vla|vision-language-action/.test(text)
          ? 'Policy Learning & Imitation > VLA & Action Models'
          : 'Policy Learning & Imitation > Diffusion & Flow Policies'
      );
    }
    if (/reinforcement|ppo|grpo|humanoid|quadruped|mpc/.test(text)) {
      areas.push('RL, Control & Locomotion');
      topics.push('RL, Control & Locomotion > Reinforcement Learning');
    }
    if (/sim-to-real|sim2real|isaac|mujoco|world model|gaussian|digital twin/.test(text)) {
      areas.push('Simulation & World Models');
      topics.push('Simulation & World Models > Sim-to-Real Transfer');
    }
    if (/vlm|multimodal|reasoning|post-training|memory|agent/.test(text)) {
      areas.push('Foundation Models & Reasoning');
      topics.push('Foundation Models & Reasoning > VLMs & Spatial Reasoning');
    }
    if (!areas.length) {
      areas.push('Data, Benchmarks & Systems');
      topics.push('Data, Benchmarks & Systems > Datasets & Scaling');
    }
    if (/diffusion|flow/.test(text)) methods.push('Diffusion / Flow');
    if (/vla|vlm/.test(text)) methods.push('VLA / VLM');
    if (/reinforcement|ppo|grpo/.test(text)) methods.push('Reinforcement Learning');
    if (/imitation|behavior cloning/.test(text)) methods.push('Imitation / BC');
    if (/world model/.test(text)) methods.push('World Model');
    if (/sim-to-real|sim2real/.test(text)) methods.push('Sim-to-Real');

    const tracks = [];
    for (const tr of META.tracks || []) {
      if ((tr.keywords || []).some((kw) => text.includes(kw.toLowerCase()))) {
        tracks.push(tr.name);
      }
    }
    if (!tracks.length) tracks.push('Manual & Custom');

    const domains = [];
    if (/physical ai|embodied|vla|vision-language-action|world model|sim2real|sim-to-real|digital twin|isaac|mujoco|visuomotor/.test(text)) {
      domains.push('Physical AI');
    }
    if (/transformer|attention|llm|vlm|vision-language|diffusion|flow|multimodal|reasoning|bert|gpt|clip|lora|foundation model|generative/.test(text)) {
      domains.push('AI and ML');
    }
    if (/robot|manipulat|humanoid|bimanual|dexterous|tactile|grasp|lerobot|imitation|behavior cloning|imle policy/.test(text)) {
      domains.push('Robotics');
    }
    if (/reinforcement|ppo|sac|grpo|rlhf|dpo|offline rl|actor-critic|dreamer|policy gradient|q-learning/.test(text)) {
      domains.push('Reinforcement Learning');
    }
    if (!domains.length) domains.push('AI and ML');

    return {
      ...raw,
      areas: raw.areas && raw.areas.length ? raw.areas : areas,
      topics: raw.topics && raw.topics.length ? raw.topics : topics,
      methods: raw.methods && raw.methods.length ? raw.methods : methods,
      tracks: raw.tracks && raw.tracks.length ? raw.tracks : tracks,
      domains: raw.domains && raw.domains.length ? raw.domains : domains,
      sources: raw.sources && raw.sources.length ? raw.sources : ['Manual'],
      isCustom: true,
    };
  }

  let ALL_ITEMS = [];
  let VOCAB_BY_FIRST = new Map();

  function rebuildCorpus() {
    const custom = (userState.customItems || []).map(classifyClientItem);
    const seen = new Set();
    ALL_ITEMS = [];
    for (const item of [...custom, ...BASE_ITEMS]) {
      if (!item || !item.id || seen.has(item.id)) continue;
      seen.add(item.id);
      const blob = [
        item.title,
        (item.authors || []).join(' '),
        item.abstract,
        item.venue,
        (item.categories || []).join(' '),
        (item.tags || []).join(' '),
        (item.topics || []).join(' '),
        (item.methods || []).join(' '),
        (item.tracks || []).join(' '),
        (item.domains || []).join(' '),
        (item.sources || []).join(' '),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      ALL_ITEMS.push({
        ...item,
        _blob: blob,
        _isNew: isRecentDate(item.published || item.added_at, NEW_DAYS),
      });
    }

    VOCAB_BY_FIRST = new Map();
    for (const item of ALL_ITEMS) {
      const tokens = item._blob.match(/[a-z0-9]{4,}/g) || [];
      for (const tok of tokens) {
        const ch = tok[0];
        if (!VOCAB_BY_FIRST.has(ch)) VOCAB_BY_FIRST.set(ch, new Set());
        VOCAB_BY_FIRST.get(ch).add(tok);
      }
    }
  }

  // ---------- Filter State & URL Sync ----------
  const state = {
    q: '',
    q2: '',
    q3: '',
    mode: 'and',
    domain: '',
    scope: '',
    kind: '',
    source: '',
    year: '',
    month: '',
    area: '',
    topic: '',
    method: '',
    status: '',
    collection: '',
    link: '',
    author: '',
    tags: [],
    sort: 'newest',
    pageSize: 25,
    page: 1,
    selectedArea: '',
    expandedIds: new Set(),
    expandedAuthors: new Set(),
  };

  function readQueryParams() {
    const p = new URLSearchParams(window.location.search);
    state.q = p.get('q') || '';
    state.q2 = p.get('q2') || '';
    state.q3 = p.get('q3') || '';
    state.mode = p.get('mode') === 'or' ? 'or' : 'and';
    state.domain = p.get('domain') || '';
    state.scope = p.get('scope') || '';
    state.kind = p.get('kind') || '';
    state.source = p.get('source') || '';
    state.year = p.get('year') || '';
    state.month = p.get('month') || '';
    state.area = p.get('area') || '';
    state.topic = p.get('topic') || '';
    state.method = p.get('method') || '';
    state.status = p.get('status') || '';
    state.collection = p.get('collection') || '';
    state.link = p.get('link') || '';
    state.author = p.get('author') || '';
    state.tags = p.get('tags') ? p.get('tags').split('|').filter(Boolean) : [];
    state.sort = p.get('sort') || 'newest';
    state.pageSize = Number(p.get('size')) || 25;
    state.page = Math.max(1, Number(p.get('page')) || 1);
  }

  function syncQueryParams() {
    const p = new URLSearchParams();
    if (state.q) p.set('q', state.q);
    if (state.q2) p.set('q2', state.q2);
    if (state.q3) p.set('q3', state.q3);
    if (state.mode !== 'and') p.set('mode', state.mode);
    if (state.domain) p.set('domain', state.domain);
    if (state.scope) p.set('scope', state.scope);
    if (state.kind) p.set('kind', state.kind);
    if (state.source) p.set('source', state.source);
    if (state.year) p.set('year', state.year);
    if (state.month) p.set('month', state.month);
    if (state.area) p.set('area', state.area);
    if (state.topic) p.set('topic', state.topic);
    if (state.method) p.set('method', state.method);
    if (state.status) p.set('status', state.status);
    if (state.collection) p.set('collection', state.collection);
    if (state.link) p.set('link', state.link);
    if (state.author) p.set('author', state.author);
    if (state.tags.length) p.set('tags', state.tags.join('|'));
    if (state.sort !== 'newest') p.set('sort', state.sort);
    if (state.pageSize !== 25) p.set('size', String(state.pageSize));
    if (state.page > 1) p.set('page', String(state.page));
    const qs = p.toString();
    const target = window.location.pathname + (qs ? '?' + qs : '') + window.location.hash;
    window.history.replaceState(null, '', target);
  }

  // ---------- Fuzzy / Highlight Matching ----------
  function expandSearchWords(query) {
    const rawTokens = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
    return rawTokens.map((word) => {
      const variants = [word];
      if (/^[a-z0-9]{4,}$/.test(word)) {
        const maxD = word.length >= 8 ? 2 : 1;
        const pool = VOCAB_BY_FIRST.get(word[0]);
        if (pool) {
          for (const cand of pool) {
            if (cand === word) continue;
            if (cand.startsWith(word)) {
              variants.push(cand);
            } else if (osaDistance(word, cand, maxD) <= maxD) {
              variants.push(cand);
            }
            if (variants.length >= 16) break;
          }
        }
      }
      return variants;
    });
  }

  function itemMatchesQuery(item, notesText, wordVariantsList) {
    const haystack = notesText ? `${item._blob} ${notesText.toLowerCase()}` : item._blob;
    return wordVariantsList.every((variants) => variants.some((v) => haystack.includes(v)));
  }

  function highlightText(text, terms) {
    const safe = escHtml(text);
    if (!terms.length) return safe;
    const escaped = terms
      .filter((t) => t.length >= 2)
      .sort((a, b) => b.length - a.length)
      .slice(0, 18)
      .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    if (!escaped.length) return safe;
    const re = new RegExp(`(${escaped.join('|')})`, 'gi');
    return safe.replace(re, '<mark>$1</mark>');
  }

  function getActiveSearchTerms() {
    const boxes = [state.q, state.q2, state.q3].filter((s) => s.trim());
    const out = [];
    for (const box of boxes) {
      for (const variants of expandSearchWords(box)) {
        for (const v of variants.slice(0, 4)) out.push(v);
      }
    }
    return [...new Set(out)];
  }

  // ---------- Ranking Scores, Filtering & Sorting ----------
  const MONTH_NAMES = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];

  function rankingScores(item, u) {
    const up = Number(item.upvotes) || 0;
    const st = Number(item.stars) || 0;
    const ci = Number(item.citations) || 0;
    const starBoost = u && u.starred ? 1 : 0;
    const recBoost = isRecentDate(item.published || item.added_at, 14)
      ? 120
      : isRecentDate(item.published || item.added_at, 45)
        ? 40
        : 0;
    return {
      monthly_top: up * 12 + ci * 20 + Math.round(Math.sqrt(st) * 4) + starBoost * 50,
      yearly_top: ci * 25 + up * 15 + Math.round(st / 15) + starBoost * 100,
      all_time: ci * 25 + up * 12 + Math.round(st / 25) + starBoost * 100,
      trending: up * 20 + Math.round(Math.sqrt(st) * 6) + recBoost + starBoost * 50,
      popular: st + ci * 15 + up * 25 + starBoost * 500,
      rated: up * 100 + starBoost * 50000 + Math.round(st / 10),
    };
  }

  function formatMetricBadge(item, mode) {
    const up = Number(item.upvotes) || 0;
    const st = Number(item.stars) || 0;
    const ci = Number(item.citations) || 0;
    if (mode === 'rated' && up > 0) return `▲ ${up}`;
    if (mode === 'all_time' && ci > 0) return `${ci.toLocaleString()} cites`;
    if (mode === 'popular' && st > 0 && st >= ci * 5) return `★ ${st.toLocaleString()}`;
    if (mode === 'trending' && up > 0) return `▲ ${up}`;
    if (ci >= 10) return `${ci.toLocaleString()} cites`;
    if (up > 0) return `▲ ${up}`;
    if (st > 0) return `★ ${st.toLocaleString()}`;
    return (item.published || '').slice(0, 7);
  }

  const RANK_VIEW_KEYS = new Set(['monthly_top', 'yearly_top', 'all_time', 'trending', 'popular', 'rated']);
  const DEFAULT_YEAR = (META.generated_date || '2026').slice(0, 4);

  function filterItems(ignoreTagCloud) {
    const queries = [state.q, state.q2, state.q3].map((s) => s.trim()).filter(Boolean);
    const expandedQueries = queries.map(expandSearchWords);

    const out = [];
    for (const item of ALL_ITEMS) {
      const u = getItemMeta(item.id);
      if (state.domain && !(item.domains || []).includes(state.domain)) continue;
      if (state.scope && !(item.tracks || []).includes(state.scope)) continue;
      if (state.kind && item.kind !== state.kind) continue;
      if (state.source && !(item.sources || []).includes(state.source)) continue;
      if (state.year && !(item.published || '').startsWith(state.year)) continue;
      if (state.month && (item.published || '').slice(5, 7) !== state.month) continue;
      if (state.area && !(item.areas || []).includes(state.area)) continue;
      if (state.topic && !(item.topics || []).includes(state.topic)) continue;
      if (state.method && !(item.methods || []).includes(state.method)) continue;

      if (state.status === 'new' && !item._isNew) continue;
      if (state.status === 'unreviewed' && u.status) continue;
      if (state.status && state.status !== 'new' && state.status !== 'unreviewed' && u.status !== state.status) continue;

      if (state.collection && !(u.collections || []).includes(state.collection)) continue;

      const scores = rankingScores(item, u);
      if (state.link === 'monthly_top' || state.link === 'trending') {
        const winDays = state.link === 'trending' ? 45 : 31;
        if (!state.year && !state.month && !isRecentDate(item.published || item.added_at, winDays)) continue;
        if (!state.year && !state.month && scores[state.link] <= 0) continue;
      }
      if (state.link === 'yearly_top' && !state.year) {
        if (!(item.published || '').startsWith(DEFAULT_YEAR)) continue;
      }
      if (state.link === 'all_time' && !state.year) {
        if (!((item.citations || 0) > 0 || (item.stars || 0) >= 50 || (item.upvotes || 0) >= 15 || u.starred)) continue;
      }
      if (state.link === 'popular' && !state.year && scores.popular <= 0) continue;
      if (state.link === 'rated' && !((item.upvotes || 0) > 0 || u.starred)) continue;
      if (state.link === 'code' && !item.code) continue;
      if (state.link === 'project' && !item.project) continue;
      if (state.link === 'pdf' && !item.pdf) continue;
      if (state.link === 'notes' && !(u.notes || '').trim()) continue;
      if (state.link === 'starred' && !u.starred) continue;

      if (state.author && !(item.authors || []).includes(state.author)) continue;

      if (!ignoreTagCloud && state.tags.length) {
        const itemTags = new Set([...(item.tags || []), ...(item.sources || []), item.venue].filter(Boolean));
        if (!state.tags.every((t) => itemTags.has(t))) continue;
      }

      if (expandedQueries.length) {
        const hits = expandedQueries.map((wv) => itemMatchesQuery(item, u.notes, wv));
        const ok = state.mode === 'or' ? hits.some(Boolean) : hits.every(Boolean);
        if (!ok) continue;
      }

      out.push(item);
    }

    const statusWeight = { implemented: 4, reading: 3, to_read: 2, read: 1, '': 0 };
    out.sort((a, b) => {
      const ua = getItemMeta(a.id);
      const ub = getItemMeta(b.id);
      switch (state.sort) {
        case 'oldest':
          return (a.published || '').localeCompare(b.published || '');
        case 'priority': {
          const sa = (ua.starred ? 10 : 0) + (statusWeight[ua.status] || 0);
          const sb = (ub.starred ? 10 : 0) + (statusWeight[ub.status] || 0);
          if (sb !== sa) return sb - sa;
          return (b.published || '').localeCompare(a.published || '');
        }
        case 'monthly_top':
        case 'yearly_top':
        case 'all_time':
        case 'trending':
        case 'popular':
        case 'rated': {
          const sa = rankingScores(a, ua)[state.sort];
          const sb = rankingScores(b, ub)[state.sort];
          if (sb !== sa) return sb - sa;
          return (b.published || '').localeCompare(a.published || '');
        }
        case 'title_az':
          return (a.title || '').localeCompare(b.title || '');
        case 'title_za':
          return (b.title || '').localeCompare(a.title || '');
        case 'authors_desc':
          return (b.authors || []).length - (a.authors || []).length;
        case 'newest':
        default:
          return (b.published || '').localeCompare(a.published || '') ||
            (Number(b.upvotes) || 0) - (Number(a.upvotes) || 0);
      }
    });

    return out;
  }

  // ---------- Populate Dropdowns & Overview ----------
  function populateSelects() {
    const tracks = [...new Set(ALL_ITEMS.flatMap((i) => i.tracks || []))];
    const sources = [...new Set(ALL_ITEMS.flatMap((i) => i.sources || []))];
    const areas = [...new Set(ALL_ITEMS.flatMap((i) => i.areas || []))];
    const methods = [...new Set(ALL_ITEMS.flatMap((i) => i.methods || []))].sort();

    const scopeEl = document.getElementById('scopeFilter');
    scopeEl.innerHTML = `<option value="">All tracks (${ALL_ITEMS.length})</option>` +
      tracks.map((t) => `<option value="${escHtml(t)}">${escHtml(t)}</option>`).join('');
    scopeEl.value = state.scope;

    const srcEl = document.getElementById('sourceFilter');
    srcEl.innerHTML = '<option value="">All sources</option>' +
      sources.map((s) => `<option value="${escHtml(s)}">${escHtml(s)}</option>`).join('');
    srcEl.value = state.source;

    const yearCounts = new Map();
    const monthCounts = new Map();
    for (const item of ALL_ITEMS) {
      const pub = item.published || '';
      if (/^\d{4}/.test(pub)) {
        const y = pub.slice(0, 4);
        yearCounts.set(y, (yearCounts.get(y) || 0) + 1);
      }
      if (/^\d{4}-\d{2}/.test(pub)) {
        const m = pub.slice(5, 7);
        monthCounts.set(m, (monthCounts.get(m) || 0) + 1);
      }
    }
    const yearOptionsHtml = '<option value="">All years</option>' +
      [...yearCounts.entries()]
        .sort((a, b) => b[0].localeCompare(a[0]))
        .map(([y, cnt]) => `<option value="${y}">${y} (${cnt})</option>`)
        .join('');
    const yearEl = document.getElementById('yearFilter');
    yearEl.innerHTML = yearOptionsHtml;
    yearEl.value = state.year;

    const dashYearEl = document.getElementById('dashYearSelect');
    if (dashYearEl) {
      dashYearEl.innerHTML = yearOptionsHtml;
      dashYearEl.value = state.year;
    }

    const monthOptionsHtml = '<option value="">All months</option>' +
      MONTH_NAMES.map((name, idx) => {
        const code = String(idx + 1).padStart(2, '0');
        const cnt = monthCounts.get(code) || 0;
        return `<option value="${code}">${code} · ${name}${cnt ? ` (${cnt})` : ''}</option>`;
      }).join('');
    const monthEl = document.getElementById('monthFilter');
    monthEl.innerHTML = monthOptionsHtml;
    monthEl.value = state.month;

    const dashMonthEl = document.getElementById('dashMonthSelect');
    if (dashMonthEl) {
      dashMonthEl.innerHTML = monthOptionsHtml;
      dashMonthEl.value = state.month;
    }

    const areaEl = document.getElementById('areaFilter');
    areaEl.innerHTML = '<option value="">All areas</option>' +
      areas.sort().map((a) => `<option value="${escHtml(a)}">${escHtml(a)}</option>`).join('');
    areaEl.value = state.area;

    const topicMap = new Map();
    for (const item of ALL_ITEMS) {
      for (const top of item.topics || []) {
        const [a] = top.split(' > ');
        if (!topicMap.has(a)) topicMap.set(a, new Set());
        topicMap.get(a).add(top);
      }
    }
    const topicEl = document.getElementById('topicFilter');
    let topicHtml = '<option value="">All subtopics</option>';
    for (const [a, set] of [...topicMap.entries()].sort()) {
      topicHtml += `<optgroup label="${escHtml(a)}">`;
      for (const full of [...set].sort()) {
        const sub = full.split(' > ')[1] || full;
        topicHtml += `<option value="${escHtml(full)}">${escHtml(sub)}</option>`;
      }
      topicHtml += '</optgroup>';
    }
    topicEl.innerHTML = topicHtml;
    topicEl.value = state.topic;

    const methodEl = document.getElementById('methodFilter');
    methodEl.innerHTML = '<option value="">All methods</option>' +
      methods.map((m) => `<option value="${escHtml(m)}">${escHtml(m)}</option>`).join('');
    methodEl.value = state.method;

    const collEl = document.getElementById('collectionFilter');
    collEl.innerHTML = '<option value="">All collections</option>' +
      userState.collections.map((c) => `<option value="${escHtml(c)}">${escHtml(c)}</option>`).join('');
    collEl.value = state.collection;
  }

  function renderHeaderAndOverview() {
    document.getElementById('topbarMeta').textContent =
      META.generated_at ? `Updated ${META.generated_at}` : 'Local Mode';
    document.getElementById('footerMeta').textContent =
      `Generated ${META.generated_at || 'locally'} · ${ALL_ITEMS.length} tracked items`;

    let newCount = 0;
    let queueCount = 0;
    let ratedCount = 0;
    let codeCount = 0;

    for (const item of ALL_ITEMS) {
      if (item._isNew) newCount++;
      if (item.code) codeCount++;
      if ((item.upvotes || 0) > 0) ratedCount++;
      const u = getItemMeta(item.id);
      if (u.status === 'to_read' || u.status === 'reading') queueCount++;
    }

    document.getElementById('heroSubtitle').textContent =
      `${ALL_ITEMS.length} tracked · ${ratedCount} rated · ${codeCount} with open code · ${newCount} new this week`;

    document.getElementById('topbarPills').innerHTML = `
      <span class="pill-stat">${ALL_ITEMS.length} tracked</span>
      <span class="pill-stat">${newCount} new</span>
      <span class="pill-stat">${queueCount} queue</span>
    `;
  }

  function renderDomainAndQueueBars() {
    const domainList = [
      { key: '', label: 'All' },
      { key: 'Physical AI', label: 'Physical AI' },
      { key: 'AI and ML', label: 'AI and ML' },
      { key: 'Robotics', label: 'Robotics' },
      { key: 'Reinforcement Learning', label: 'Reinforcement Learning' },
    ];

    const domainBar = document.getElementById('domainBar');
    if (domainBar) {
      domainBar.innerHTML = domainList
        .map((d) => {
          const cnt = d.key
            ? ALL_ITEMS.filter((it) => (it.domains || []).includes(d.key)).length
            : ALL_ITEMS.length;
          return `<button class="domain-pill ${state.domain === d.key ? 'active' : ''}" data-domain="${escHtml(d.key)}" type="button">${escHtml(d.label)} <span class="cnt">${cnt}</span></button>`;
        })
        .join('');

      domainBar.querySelectorAll('.domain-pill').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.domain = btn.getAttribute('data-domain') || '';
          state.page = 1;
          renderAll(true);
        });
      });
    }

    // Update feed heading
    const viewLabels = {
      popular: 'Most Popular',
      monthly_top: 'Monthly Top',
      yearly_top: `Yearly Top (${state.year || DEFAULT_YEAR})`,
      all_time: 'All-Time Best',
      trending: 'Monthly Trending',
      rated: 'Most Rated',
    };
    const catName = state.domain || 'All Research';
    const viewName = viewLabels[state.link] || (state.status ? STATUS_LABELS[state.status] || state.status : 'Latest Feed');
    const headEl = document.getElementById('feedHeading');
    if (headEl) headEl.textContent = `${catName} · ${viewName}`;

    // Permanent Top 10 Lists: Dynamic Selection + All-Time Best + Monthly Trending
    const top10El = document.getElementById('top10Grid');
    if (top10El) {
      const catItems = ALL_ITEMS.filter((it) => !state.domain || (it.domains || []).includes(state.domain));

      // 1. Dynamic list reacting to Category + Feed dropdown + Year + Month
      const activeMode = ['popular', 'monthly_top', 'yearly_top', 'rated'].includes(state.link) ? state.link : 'newest';
      const dynPool = catItems.filter((it) => {
        if (state.year && !(it.published || '').startsWith(state.year)) return false;
        if (state.month && (it.published || '').slice(5, 7) !== state.month) return false;
        if (activeMode === 'monthly_top' && !state.year && !state.month && !isRecentDate(it.published || it.added_at, 31)) {
          return false;
        }
        if (activeMode === 'yearly_top' && !state.year && !(it.published || '').startsWith(DEFAULT_YEAR)) {
          return false;
        }
        if (activeMode === 'rated' && !((it.upvotes || 0) > 0 || getItemMeta(it.id).starred)) {
          return false;
        }
        return true;
      });
      const dynList = [...dynPool]
        .sort((a, b) => {
          if (activeMode === 'newest') {
            return (b.published || '').localeCompare(a.published || '') ||
              (Number(b.upvotes) || 0) - (Number(a.upvotes) || 0);
          }
          const sa = rankingScores(a, getItemMeta(a.id))[activeMode];
          const sb = rankingScores(b, getItemMeta(b.id))[activeMode];
          return sb - sa || (b.published || '').localeCompare(a.published || '');
        })
        .slice(0, 10);

      // 2. Permanent All-Time Best (by active Category)
      const allTimeRaw = catItems
        .filter((it) => (it.citations || 0) > 0 || (it.stars || 0) >= 50 || (it.upvotes || 0) >= 15 || getItemMeta(it.id).starred)
        .sort((a, b) => rankingScores(b, getItemMeta(b.id)).all_time - rankingScores(a, getItemMeta(a.id)).all_time)
        .slice(0, 10);
      const allTime10 = allTimeRaw.length >= 10
        ? allTimeRaw
        : [...catItems]
            .sort((a, b) => rankingScores(b, getItemMeta(b.id)).all_time - rankingScores(a, getItemMeta(a.id)).all_time)
            .slice(0, 10);

      // 3. Permanent Monthly Trending (by active Category)
      const trendPool = catItems.filter((it) => isRecentDate(it.published || it.added_at, 45));
      const monthlyTrending10 = (trendPool.length >= 10 ? trendPool : catItems)
        .sort((a, b) => rankingScores(b, getItemMeta(b.id)).trending - rankingScores(a, getItemMeta(a.id)).trending)
        .slice(0, 10);

      const selPeriod = [
        state.domain || 'All categories',
        state.year || (activeMode === 'yearly_top' ? DEFAULT_YEAR : 'All years'),
        state.month ? MONTH_NAMES[Number(state.month) - 1] : '',
      ].filter(Boolean).join(' · ');

      const dynTitle = activeMode === 'newest'
        ? 'Filtered Selection · Top 10'
        : `${viewLabels[activeMode]} · Top 10`;

      const cards = [
        {
          mode: activeMode === 'newest' ? '' : activeMode,
          metricMode: activeMode === 'newest' ? 'newest' : activeMode,
          featured: true,
          title: dynTitle,
          sub: selPeriod,
          list: dynList,
        },
        {
          mode: 'all_time',
          metricMode: 'all_time',
          featured: false,
          title: 'All-Time Best · Top 10',
          sub: `${state.domain || 'All categories'} · Citations & landmark impact`,
          list: allTime10,
        },
        {
          mode: 'trending',
          metricMode: 'trending',
          featured: false,
          title: 'Monthly Trending · Top 10',
          sub: `${state.domain || 'All categories'} · Last 30–45 days`,
          list: monthlyTrending10,
        },
      ];

      top10El.innerHTML = cards
        .map(
          (card) => `
        <div class="top10-card ${card.featured ? 'top10-card-featured' : ''}">
          <div class="top10-head">
            <div>
              <h3 class="top10-title">${escHtml(card.title)}</h3>
              <div class="top10-sub">${escHtml(card.sub)}</div>
            </div>
            <button type="button" class="btn-link" data-top10-all="${escHtml(card.mode)}">View all →</button>
          </div>
          <div class="top10-list">
            ${
              card.list.length
                ? card.list
                    .map(
                      (it, idx) => `
              <button type="button" class="top10-row" data-top10-item="${escHtml(it.id)}">
                <span class="top10-num">${String(idx + 1).padStart(2, '0')}</span>
                <span class="top10-name">${escHtml(it.title)}</span>
                <span class="top10-metric">${escHtml(formatMetricBadge(it, card.metricMode))}</span>
              </button>`
                    )
                    .join('')
                : '<div class="modal-note">No matching items in this category / year / month slice.</div>'
            }
          </div>
        </div>`
        )
        .join('');

      top10El.querySelectorAll('[data-top10-all]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const mode = btn.getAttribute('data-top10-all');
          state.link = mode;
          state.sort = mode || 'newest';
          state.status = '';
          state.page = 1;
          applyStateToControls();
          renderAll();
          document.getElementById('search').scrollIntoView({ behavior: 'smooth' });
        });
      });

      top10El.querySelectorAll('[data-top10-item]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-top10-item');
          const item = ALL_ITEMS.find((x) => x.id === id);
          if (!item) return;
          clearAllFilters(true);
          state.q = item.title;
          state.expandedIds.add(item.id);
          applyStateToControls();
          renderAll();
          document.getElementById('search').scrollIntoView({ behavior: 'smooth' });
        });
      });
    }

    const queueDefs = [
      { key: '', label: 'Latest' },
      { key: 'status:new', label: 'New' },
      { key: 'link:popular', label: 'Most Popular' },
      { key: 'link:monthly_top', label: 'Monthly Top' },
      { key: 'link:yearly_top', label: 'Yearly Top' },
      { key: 'link:rated', label: 'Most Rated' },
      { key: 'status:to_read', label: 'To Read' },
      { key: 'status:reading', label: 'Reading' },
      { key: 'status:read', label: 'Read' },
      { key: 'status:implemented', label: 'Implemented' },
      { key: 'link:starred', label: 'Starred ★' },
      { key: 'link:notes', label: 'Has Notes' },
    ];
    const rankLinks = new Set(['monthly_top', 'yearly_top', 'all_time', 'trending', 'popular', 'rated', 'starred', 'notes']);
    const currentQuick = state.status
      ? `status:${state.status}`
      : rankLinks.has(state.link)
        ? `link:${state.link}`
        : '';

    const queueBar = document.getElementById('queueBar');
    queueBar.innerHTML = queueDefs
      .map(
        (q) =>
          `<button class="queue-pill ${currentQuick === q.key ? 'active' : ''}" data-quick="${q.key}" type="button">${q.label}</button>`
      )
      .join('');

    queueBar.querySelectorAll('.queue-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = btn.getAttribute('data-quick') || '';
        state.status = '';
        if (rankLinks.has(state.link)) state.link = '';
        if (val.startsWith('status:')) {
          state.status = val.slice(7);
        } else if (val.startsWith('link:')) {
          const lk = val.slice(5);
          state.link = lk;
          if (RANK_VIEW_KEYS.has(lk)) {
            state.sort = lk;
          }
        } else {
          state.sort = 'newest';
        }
        state.page = 1;
        applyStateToControls();
        renderAll();
      });
    });
  }

  function renderTagCloud(baseForTags) {
    const topicCounts = new Map();
    const sourceCounts = new Map();
    for (const item of ALL_ITEMS) {
      for (const t of item.tags || []) topicCounts.set(t, 0);
      for (const s of [...(item.sources || []), item.venue].filter(Boolean)) sourceCounts.set(s, 0);
    }
    for (const item of baseForTags) {
      for (const t of item.tags || []) topicCounts.set(t, (topicCounts.get(t) || 0) + 1);
      for (const s of [...(item.sources || []), item.venue].filter(Boolean)) {
        sourceCounts.set(s, (sourceCounts.get(s) || 0) + 1);
      }
    }

    const sortedTopics = [...topicCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 28);
    const sortedSources = [...sourceCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 12);

    const cloud = document.getElementById('tagCloud');
    const mkBtn = ([name, cnt], isSource) => {
      const on = state.tags.includes(name);
      return `<button type="button" class="cloud-tag ${isSource ? 'source-tag' : ''} ${on ? 'on' : ''} ${cnt === 0 && !on ? 'zero' : ''}" data-tag="${escHtml(name)}"><span>${escHtml(name)}</span><span class="n">${cnt}</span></button>`;
    };

    cloud.innerHTML = sortedTopics.map((e) => mkBtn(e, false)).join('') +
      sortedSources.map((e) => mkBtn(e, true)).join('');

    cloud.querySelectorAll('.cloud-tag').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tag = btn.getAttribute('data-tag');
        if (!tag) return;
        const idx = state.tags.indexOf(tag);
        if (idx >= 0) state.tags.splice(idx, 1);
        else state.tags.push(tag);
        state.page = 1;
        renderAll();
      });
    });
  }

  function renderActiveChips() {
    const chips = [];
    if (state.q) chips.push({ k: 'q', label: `Search 1: ${state.q}` });
    if (state.q2) chips.push({ k: 'q2', label: `Search 2: ${state.q2}` });
    if (state.q3) chips.push({ k: 'q3', label: `Search 3: ${state.q3}` });
    if (state.domain) chips.push({ k: 'domain', label: `Category: ${state.domain}` });
    if (state.scope) chips.push({ k: 'scope', label: `Track: ${state.scope}` });
    if (state.kind) chips.push({ k: 'kind', label: `Kind: ${state.kind}` });
    if (state.source) chips.push({ k: 'source', label: `Source: ${state.source}` });
    if (state.year) chips.push({ k: 'year', label: `Year: ${state.year}` });
    if (state.month) chips.push({ k: 'month', label: `Month: ${MONTH_NAMES[Number(state.month) - 1] || state.month}` });
    if (state.area) chips.push({ k: 'area', label: `Area: ${state.area}` });
    if (state.topic) chips.push({ k: 'topic', label: `Subtopic: ${state.topic.split(' > ').pop()}` });
    if (state.method) chips.push({ k: 'method', label: `Method: ${state.method}` });
    if (state.status) chips.push({ k: 'status', label: `Status: ${state.status === 'new' ? 'New' : STATUS_LABELS[state.status] || state.status}` });
    if (state.collection) chips.push({ k: 'collection', label: `Collection: ${state.collection}` });
    if (state.link) chips.push({ k: 'link', label: `Filter: ${state.link}` });
    if (state.author) chips.push({ k: 'author', label: `Author: ${state.author}` });
    for (const t of state.tags) chips.push({ k: 'tag', val: t, label: `Tag: ${t}` });

    const wrap = document.getElementById('activeFilters');
    wrap.innerHTML = chips
      .map(
        (c) =>
          `<button class="chip" type="button" data-k="${escHtml(c.k)}" data-val="${escHtml(c.val || '')}">${escHtml(c.label)} ✕</button>`
      )
      .join('');

    wrap.querySelectorAll('.chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        const k = btn.getAttribute('data-k');
        const val = btn.getAttribute('data-val');
        if (k === 'tag') state.tags = state.tags.filter((t) => t !== val);
        else state[k] = '';
        state.page = 1;
        applyStateToControls();
        renderAll(k === 'scope');
      });
    });
  }

  function renderPagination(total) {
    const pages = Math.max(1, Math.ceil(total / state.pageSize));
    if (state.page > pages) state.page = pages;
    const start = total === 0 ? 0 : (state.page - 1) * state.pageSize + 1;
    const end = Math.min(total, state.page * state.pageSize);
    const summary = `${start}–${end} of ${total} items`;
    document.getElementById('resultCount').textContent = `${total} matching`;
    document.getElementById('pagerSummary').textContent = summary;
    document.getElementById('pagerSummaryBottom').textContent = summary;

    const buildButtons = () => {
      if (pages <= 1) return '';
      const nums = [];
      for (let i = 1; i <= pages; i++) {
        if (i === 1 || i === pages || Math.abs(i - state.page) <= 1) nums.push(i);
        else if (nums[nums.length - 1] !== '…') nums.push('…');
      }
      let html = `<button class="page-btn" data-p="${state.page - 1}" ${state.page <= 1 ? 'disabled' : ''} type="button">‹</button>`;
      for (const n of nums) {
        if (n === '…') html += '<span class="page-ellipsis">…</span>';
        else html += `<button class="page-btn ${n === state.page ? 'active' : ''}" data-p="${n}" type="button">${n}</button>`;
      }
      html += `<button class="page-btn" data-p="${state.page + 1}" ${state.page >= pages ? 'disabled' : ''} type="button">›</button>`;
      return html;
    };

    const html = buildButtons();
    for (const id of ['pagerTop', 'pagerBottom']) {
      const el = document.getElementById(id);
      el.innerHTML = html;
      el.querySelectorAll('.page-btn').forEach((b) => {
        b.addEventListener('click', () => {
          const p = Number(b.getAttribute('data-p'));
          if (!p || p < 1 || p > pages || p === state.page) return;
          state.page = p;
          syncQueryParams();
          renderPapers(LAST_FILTERED);
          document.getElementById('search').scrollIntoView({ behavior: 'smooth' });
        });
      });
    }
  }

  function makeBibtex(item) {
    const authors = (item.authors || ['Unknown']).join(' and ');
    const year = (item.published || '2026').slice(0, 4);
    const firstAuth = ((item.authors || ['item'])[0].split(' ').pop() || 'item').toLowerCase().replace(/[^a-z0-9]/g, '');
    const keyWord = (item.title || 'work').toLowerCase().replace(/[^a-z0-9\s]/g, '').trim().split(/\s+/)[0] || 'paper';
    const key = `${firstAuth}${year}${keyWord}`;
    if (item.arxiv_id) {
      return `@article{${key},\n  title={${item.title}},\n  author={${authors}},\n  journal={arXiv preprint arXiv:${item.arxiv_id}},\n  year={${year}}\n}`;
    }
    return `@misc{${key},\n  title={${item.title}},\n  author={${authors}},\n  howpublished={\\url{${item.url || ''}}},\n  year={${year}}\n}`;
  }

  let LAST_FILTERED = [];

  function renderPapers(items) {
    LAST_FILTERED = items;
    renderPagination(items.length);

    const listEl = document.getElementById('paperList');
    if (!items.length) {
      listEl.innerHTML = '<div class="empty-state">No tracked items match your active filters. Try clearing one or broadening your search.</div>';
      return;
    }

    const startIdx = (state.page - 1) * state.pageSize;
    const slice = items.slice(startIdx, startIdx + state.pageSize);
    const terms = getActiveSearchTerms();

    listEl.innerHTML = slice
      .map((item, idx) => {
        const num = String(startIdx + idx + 1).padStart(3, '0');
        const u = getItemMeta(item.id);
        const isOpen = state.expandedIds.has(item.id);
        const allAuthors = item.authors || [];
        const expAuth = state.expandedAuthors.has(item.id);
        const shownAuthors = expAuth || allAuthors.length <= 12 ? allAuthors : allAuthors.slice(0, 10);

        const authorsHtml = allAuthors.length
          ? shownAuthors
              .map((a) => `<button type="button" class="author-btn" data-author="${escHtml(a)}">${escHtml(a)}</button>`)
              .join(', ') +
            (!expAuth && allAuthors.length > 12
              ? ` <button type="button" class="more-authors" data-more-auth="${escHtml(item.id)}">+${allAuthors.length - 10} more</button>`
              : '')
          : '<span class="author-btn">No author listed</span>';

        const badges = [];
        if (item._isNew) badges.push('<span class="badge-solid">NEW</span>');
        if (u.status === 'implemented') badges.push('<span class="badge-solid">IMPLEMENTED</span>');
        badges.push(`<span class="badge-box">${escHtml((item.kind || 'paper').toUpperCase())}</span>`);
        for (const s of item.sources || []) {
          badges.push(`<span class="badge-muted">${escHtml(s)}</span>`);
        }
        if (item.venue) badges.push(`<span class="badge-box">${escHtml(item.venue)}</span>`);

        const topicPills = (item.topics || [])
          .filter((t) => !t.endsWith('General'))
          .map((t) => `<button type="button" class="tag" data-topic="${escHtml(t)}" title="${escHtml(t)}">${escHtml(t.split(' > ')[1] || t)}</button>`)
          .join('');
        const tagPills = (item.tags || [])
          .map((t) => `<button type="button" class="tag flat" data-tag-pill="${escHtml(t)}">${escHtml(t)}</button>`)
          .join('');

        const links = [];
        const mainUrl = safeUrl(item.url);
        const pdfUrl = safeUrl(item.pdf);
        const projUrl = safeUrl(item.project);
        const codeUrl = safeUrl(item.code);
        const hfUrl = safeUrl(item.hf_url);

        if (item.arxiv_id && mainUrl) links.push(`<a href="${escHtml(mainUrl)}" target="_blank" rel="noopener">arXiv:${escHtml(item.arxiv_id)}</a>`);
        else if (mainUrl) links.push(`<a href="${escHtml(mainUrl)}" target="_blank" rel="noopener">Source</a>`);
        if (pdfUrl) links.push(`<a href="${escHtml(pdfUrl)}" target="_blank" rel="noopener">PDF</a>`);
        if (hfUrl) links.push(`<a href="${escHtml(hfUrl)}" target="_blank" rel="noopener">HF Daily</a>`);
        if (projUrl) links.push(`<a href="${escHtml(projUrl)}" target="_blank" rel="noopener">Project</a>`);
        if (codeUrl) links.push(`<a href="${escHtml(codeUrl)}" target="_blank" rel="noopener">Code</a>`);

        const metaMetrics = [item.published || item.added_at || ''];
        if (item.categories && item.categories.length) metaMetrics.push(item.categories.slice(0, 3).join(', '));
        if (item.upvotes) metaMetrics.push(`▲ ${item.upvotes}`);
        if (item.stars) metaMetrics.push(`★ ${Number(item.stars).toLocaleString()} GitHub`);
        if (item.citations) metaMetrics.push(`${item.citations} cites`);

        const hasNotes = Boolean((u.notes || '').trim());
        const collChips = userState.collections
          .map((c) => {
            const on = (u.collections || []).includes(c);
            return `<button type="button" class="coll-chip ${on ? 'on' : ''}" data-coll="${escHtml(c)}">${on ? '✓ ' : '+ '}${escHtml(c)}</button>`;
          })
          .join('');

        const domainBadges = (item.domains && item.domains.length ? item.domains : ['AI'])
          .map((d, di) => `<span class="domain-badge ${di > 0 ? 'secondary' : ''}">${escHtml(d)}</span>`)
          .join('');
        const kickerParts = [
          item.venue || '',
          item.published || item.added_at || '',
          item.citations ? `${Number(item.citations).toLocaleString()} cites` : '',
          item.upvotes ? `▲ ${item.upvotes}` : '',
          item.stars ? `★ ${Number(item.stars).toLocaleString()}` : '',
        ].filter(Boolean);

        return `
          <article class="paper ${isOpen ? 'open' : ''}" data-id="${escHtml(item.id)}">
            <div class="idx">${num}</div>
            <div class="body">
              <div class="card-top-row">
                <div class="card-kicker">
                  ${domainBadges}
                  <span class="kicker-meta">${escHtml(kickerParts.join(' · '))}</span>
                </div>
                <div class="card-controls">
                  <button type="button" class="star-btn ${u.starred ? 'on' : ''}" data-star="${escHtml(item.id)}" title="Star / Prioritize">${u.starred ? '★' : '☆'}</button>
                  <select class="status-select ${u.status ? 'has-status' : ''}" id="status-${escHtml(item.id)}" name="status-${escHtml(item.id)}" data-status-id="${escHtml(item.id)}" aria-label="Reading status">
                    <option value="" ${u.status === '' ? 'selected' : ''}>Inbox</option>
                    <option value="to_read" ${u.status === 'to_read' ? 'selected' : ''}>To Read</option>
                    <option value="reading" ${u.status === 'reading' ? 'selected' : ''}>Reading</option>
                    <option value="read" ${u.status === 'read' ? 'selected' : ''}>Read</option>
                    <option value="implemented" ${u.status === 'implemented' ? 'selected' : ''}>Implemented</option>
                  </select>
                </div>
              </div>

              <div class="card-head">
                <button type="button" class="title" data-toggle="${escHtml(item.id)}">${highlightText(item.title, terms)}</button>
              </div>

              <div class="authors">${authorsHtml}</div>

              <div class="tags">
                ${badges.join('')}
                ${topicPills}
                ${tagPills}
              </div>

              <div class="linkrow">
                <span>${escHtml(metaMetrics.filter(Boolean).join(' · '))}</span>
                ${links.join('')}
                <button type="button" class="inline-btn ${hasNotes ? 'has-notes' : ''}" data-open-notes="${escHtml(item.id)}">${hasNotes ? 'Notes ●' : 'Notes'}</button>
                <button type="button" class="inline-btn" data-bib="${escHtml(item.id)}">BibTeX</button>
              </div>

              <div class="abstract">
                <p class="abstract-text">${highlightText(item.abstract || 'No abstract provided.', terms)}</p>
                <div class="meta-detail">
                  <span>Tracks: ${escHtml((item.tracks || []).join(', '))}</span>
                  ${item.methods && item.methods.length ? `<span>Methods: ${escHtml(item.methods.join(', '))}</span>` : ''}
                  ${item.added_at ? `<span>Synced: ${escHtml(item.added_at)}</span>` : ''}
                </div>
                <div class="notes-box">
                  <div class="notes-head">
                    <span class="notes-label">Study &amp; Research Notes</span>
                    <span class="notes-saved" data-saved-for="${escHtml(item.id)}">${hasNotes ? 'Saved locally' : 'Auto-saves on typing'}</span>
                  </div>
                  <textarea class="notes-input" id="notes-${escHtml(item.id)}" name="notes-${escHtml(item.id)}" data-notes-id="${escHtml(item.id)}" placeholder="Key takeaways, architecture details, hyperparameters, or follow-up ideas…">${escHtml(u.notes || '')}</textarea>
                  <div class="card-collections">
                    <span class="coll-label">Collections:</span>
                    ${collChips}
                    ${item.isCustom ? `<button type="button" class="inline-btn" data-del-custom="${escHtml(item.id)}">Delete Custom</button>` : ''}
                  </div>
                </div>
              </div>
            </div>
          </article>
        `;
      })
      .join('');

    bindPaperEvents();
  }

  function bindPaperEvents() {
    const listEl = document.getElementById('paperList');

    listEl.querySelectorAll('[data-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-toggle');
        const card = btn.closest('.paper');
        if (state.expandedIds.has(id)) {
          state.expandedIds.delete(id);
          card.classList.remove('open');
        } else {
          state.expandedIds.add(id);
          card.classList.add('open');
        }
      });
    });

    listEl.querySelectorAll('[data-open-notes]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-open-notes');
        const card = btn.closest('.paper');
        state.expandedIds.add(id);
        card.classList.add('open');
        const ta = card.querySelector('.notes-input');
        if (ta) ta.focus();
      });
    });

    listEl.querySelectorAll('[data-star]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-star');
        const u = getItemMeta(id);
        updateItemMeta(id, { starred: !u.starred });
        renderHeaderAndOverview();
        renderLearningSection();
        renderPapers(LAST_FILTERED);
      });
    });

    listEl.querySelectorAll('[data-status-id]').forEach((sel) => {
      sel.addEventListener('change', () => {
        const id = sel.getAttribute('data-status-id');
        updateItemMeta(id, { status: sel.value });
        renderHeaderAndOverview();
        renderLearningSection();
        renderPapers(LAST_FILTERED);
      });
    });

    listEl.querySelectorAll('[data-notes-id]').forEach((ta) => {
      ta.addEventListener('input', () => {
        const id = ta.getAttribute('data-notes-id');
        updateItemMeta(id, { notes: ta.value });
        const savedEl = listEl.querySelector(`[data-saved-for="${CSS.escape(id)}"]`);
        if (savedEl) savedEl.textContent = ta.value.trim() ? 'Saved ✓' : 'Cleared';
        const btn = listEl.querySelector(`[data-open-notes="${CSS.escape(id)}"]`);
        if (btn) {
          btn.classList.toggle('has-notes', Boolean(ta.value.trim()));
          btn.textContent = ta.value.trim() ? 'Notes ●' : 'Notes';
        }
        renderHeaderAndOverview();
        renderLearningSection();
      });
    });

    listEl.querySelectorAll('.coll-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        const card = chip.closest('.paper');
        const id = card.getAttribute('data-id');
        const coll = chip.getAttribute('data-coll');
        const u = getItemMeta(id);
        const cur = new Set(u.collections || []);
        if (cur.has(coll)) cur.delete(coll);
        else cur.add(coll);
        updateItemMeta(id, { collections: [...cur] });
        renderLearningSection();
        renderPapers(LAST_FILTERED);
      });
    });

    listEl.querySelectorAll('[data-author]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.author = btn.getAttribute('data-author');
        state.page = 1;
        renderAll();
        document.getElementById('search').scrollIntoView({ behavior: 'smooth' });
      });
    });

    listEl.querySelectorAll('[data-more-auth]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.expandedAuthors.add(btn.getAttribute('data-more-auth'));
        renderPapers(LAST_FILTERED);
      });
    });

    listEl.querySelectorAll('[data-topic]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.topic = btn.getAttribute('data-topic');
        state.page = 1;
        applyStateToControls();
        renderAll();
      });
    });

    listEl.querySelectorAll('[data-tag-pill]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const t = btn.getAttribute('data-tag-pill');
        if (!state.tags.includes(t)) state.tags.push(t);
        state.page = 1;
        renderAll();
      });
    });

    listEl.querySelectorAll('[data-bib]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-bib');
        const item = ALL_ITEMS.find((x) => x.id === id);
        if (!item) return;
        const bib = makeBibtex(item);
        try {
          await navigator.clipboard.writeText(bib);
          btn.textContent = 'Copied ✓';
          setTimeout(() => {
            btn.textContent = 'BibTeX';
          }, 1500);
        } catch (e) {
          window.prompt('Copy BibTeX:', bib);
        }
      });
    });

    listEl.querySelectorAll('[data-del-custom]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-del-custom');
        userState.customItems = (userState.customItems || []).filter((x) => x.id !== id);
        saveUserState();
        rebuildCorpus();
        populateSelects();
        renderHeaderAndOverview();
        renderAll(true);
      });
    });
  }

  // ---------- Learning Section ----------
  function renderLearningSection() {
    const counts = { implemented: 0, read: 0, reading: 0, to_read: 0, unreviewed: 0, starred: 0, notes: 0 };
    const collCounts = new Map(userState.collections.map((c) => [c, 0]));

    for (const item of ALL_ITEMS) {
      const u = getItemMeta(item.id);
      if (u.status && counts[u.status] !== undefined) counts[u.status]++;
      else counts.unreviewed++;
      if (u.starred) counts.starred++;
      if ((u.notes || '').trim()) counts.notes++;
      for (const c of u.collections || []) {
        collCounts.set(c, (collCounts.get(c) || 0) + 1);
      }
    }

    const total = Math.max(1, ALL_ITEMS.length);
    const done = counts.read + counts.implemented;
    document.getElementById('learningSummaryText').textContent =
      `${done} completed · ${counts.reading + counts.to_read} active queue · ${counts.notes} with notes`;

    document.getElementById('learningBar').innerHTML = `
      <div class="seg seg-impl" style="width:${(counts.implemented / total) * 100}%" title="Implemented: ${counts.implemented}"></div>
      <div class="seg seg-read" style="width:${(counts.read / total) * 100}%" title="Read: ${counts.read}"></div>
      <div class="seg seg-reading" style="width:${(counts.reading / total) * 100}%" title="Reading: ${counts.reading}"></div>
      <div class="seg seg-toread" style="width:${(counts.to_read / total) * 100}%" title="To Read: ${counts.to_read}"></div>
      <div class="seg seg-unrev" style="width:${(counts.unreviewed / total) * 100}%" title="Unreviewed: ${counts.unreviewed}"></div>
    `;

    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const swatches = isDark
      ? { impl: '#ffffff', read: '#bfbfbf', reading: '#808080', toread: '#454545', unrev: '#111111' }
      : { impl: '#000000', read: '#525252', reading: '#8c8c8c', toread: '#c4c4c4', unrev: '#f5f5f5' };

    document.getElementById('learningLegend').innerHTML = `
      <button type="button" class="legend-btn" data-ls="implemented"><span class="swatch" style="background:${swatches.impl}"></span>Implemented ${counts.implemented}</button>
      <button type="button" class="legend-btn" data-ls="read"><span class="swatch" style="background:${swatches.read}"></span>Read ${counts.read}</button>
      <button type="button" class="legend-btn" data-ls="reading"><span class="swatch" style="background:${swatches.reading}"></span>Reading ${counts.reading}</button>
      <button type="button" class="legend-btn" data-ls="to_read"><span class="swatch" style="background:${swatches.toread}"></span>To Read ${counts.to_read}</button>
      <button type="button" class="legend-btn" data-ls="unreviewed"><span class="swatch" style="background:${swatches.unrev}"></span>Unreviewed ${counts.unreviewed}</button>
    `;

    document.querySelectorAll('#learningLegend .legend-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.status = btn.getAttribute('data-ls');
        state.page = 1;
        applyStateToControls();
        renderAll();
        document.getElementById('search').scrollIntoView({ behavior: 'smooth' });
      });
    });

    const collGrid = document.getElementById('collectionsGrid');
    collGrid.innerHTML = [...collCounts.entries()]
      .map(
        ([name, cnt]) =>
          `<button type="button" class="pill-tab ${state.collection === name ? 'active' : ''}" data-coll-filter="${escHtml(name)}">${escHtml(name)} <span class="cnt">${cnt}</span></button>`
      )
      .join('');

    collGrid.querySelectorAll('[data-coll-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = btn.getAttribute('data-coll-filter');
        state.collection = state.collection === val ? '' : val;
        state.page = 1;
        applyStateToControls();
        renderAll();
        document.getElementById('search').scrollIntoView({ behavior: 'smooth' });
      });
    });
  }

  // ---------- Analytics & Monochrome Chart.js ----------
  const charts = {};
  let chartsDirty = true;

  function getScopedItems() {
    return ALL_ITEMS.filter((i) => {
      if (state.domain && !(i.domains || []).includes(state.domain)) return false;
      if (state.scope && !(i.tracks || []).includes(state.scope)) return false;
      return true;
    });
  }

  function themePalette() {
    const dark = document.documentElement.getAttribute('data-theme') === 'dark';
    return dark
      ? {
          ink: '#ffffff',
          bars: ['#ffffff', '#cccccc', '#999999', '#666666', '#404040'],
          muted: '#a3a3a3',
          grid: 'rgba(255,255,255,0.09)',
          border: '#ffffff',
        }
      : {
          ink: '#000000',
          bars: ['#000000', '#3d3d3d', '#737373', '#a3a3a3', '#d4d4d4'],
          muted: '#595959',
          grid: 'rgba(0,0,0,0.08)',
          border: '#000000',
        };
  }

  function destroyChart(key) {
    if (charts[key]) {
      charts[key].destroy();
      delete charts[key];
    }
  }

  function makeHorizBar(canvasId, key, labels, values, onClick) {
    if (typeof Chart === 'undefined') return;
    destroyChart(key);
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const pal = themePalette();
    charts[key] = new Chart(canvas, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            data: values,
            backgroundColor: pal.ink,
            borderColor: pal.ink,
            borderWidth: 0,
            borderRadius: 6,
            barPercentage: 0.68,
          },
        ],
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 180 },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: pal.ink,
            titleColor: pal.bars[0] === '#ffffff' ? '#000000' : '#ffffff',
            bodyColor: pal.bars[0] === '#ffffff' ? '#000000' : '#ffffff',
            cornerRadius: 2,
          },
        },
        scales: {
          x: {
            beginAtZero: true,
            grid: { color: pal.grid },
            ticks: { color: pal.muted, font: { family: 'ui-monospace, monospace', size: 11 } },
          },
          y: {
            grid: { display: false },
            ticks: { color: pal.ink, font: { size: 11.5 } },
          },
        },
        onClick: (_, elements) => {
          if (elements && elements.length && onClick) {
            onClick(labels[elements[0].index], elements[0].index);
          }
        },
      },
    });
  }

  function renderTaxonomyAndEDA() {
    const scoped = getScopedItems();
    const scopeParts = [state.domain, state.scope].filter(Boolean);
    const labelText = scopeParts.length ? `${scopeParts.join(' · ')} (${scoped.length})` : `All (${scoped.length})`;
    document.querySelectorAll('.scope-label').forEach((el) => {
      el.textContent = labelText;
    });

    // Area -> Subtopic counts
    const areaMap = new Map();
    for (const item of scoped) {
      for (const top of item.topics || []) {
        const [a, s] = top.split(' > ');
        if (!areaMap.has(a)) areaMap.set(a, { total: 0, subs: new Map() });
        const rec = areaMap.get(a);
        rec.total++;
        const subName = s || 'General';
        rec.subs.set(subName, (rec.subs.get(subName) || 0) + 1);
      }
    }

    const sortedAreas = [...areaMap.entries()].sort((a, b) => b[1].total - a[1].total);
    if (!state.selectedArea || !areaMap.has(state.selectedArea)) {
      state.selectedArea = sortedAreas.length ? sortedAreas[0][0] : '';
    }

    const treeEl = document.getElementById('taxonomyTree');
    const maxSub = Math.max(
      1,
      ...sortedAreas.flatMap(([, rec]) => [...rec.subs.values()])
    );
    treeEl.innerHTML = sortedAreas
      .map(([area, rec]) => {
        const selected = area === state.selectedArea;
        const subs = [...rec.subs.entries()].sort((a, b) => b[1] - a[1]);
        return `
          <div class="tree-area ${selected ? 'selected expanded' : ''}" data-tree-area="${escHtml(area)}">
            <button type="button" class="tree-area-btn">
              <span>${escHtml(area)}</span>
              <span class="tree-cnt">${rec.total}</span>
            </button>
            <div class="tree-sub-list">
              ${subs
                .map(
                  ([sub, cnt]) => `
                <button type="button" class="tree-sub-btn" data-tree-topic="${escHtml(area + ' > ' + sub)}">
                  <span>${escHtml(sub)}</span>
                  <span class="minibar-track"><span class="minibar-fill" style="display:block;width:${Math.round((cnt / maxSub) * 100)}%"></span></span>
                  <span class="tree-cnt">${cnt}</span>
                </button>`
                )
                .join('')}
            </div>
          </div>
        `;
      })
      .join('');

    treeEl.querySelectorAll('.tree-area-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const box = btn.closest('.tree-area');
        state.selectedArea = box.getAttribute('data-tree-area');
        renderTaxonomyAndEDA();
      });
    });

    treeEl.querySelectorAll('[data-tree-topic]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.topic = btn.getAttribute('data-tree-topic');
        state.page = 1;
        applyStateToControls();
        renderAll();
        document.getElementById('search').scrollIntoView({ behavior: 'smooth' });
      });
    });

    // Selected Area chart
    const selRec = areaMap.get(state.selectedArea);
    document.getElementById('selectedAreaTitle').textContent = state.selectedArea
      ? `${state.selectedArea} (${selRec ? selRec.total : 0})`
      : 'Selected Area';
    document.getElementById('showAllAreaBtn').onclick = () => {
      if (!state.selectedArea) return;
      state.area = state.selectedArea;
      state.page = 1;
      applyStateToControls();
      renderAll();
      document.getElementById('search').scrollIntoView({ behavior: 'smooth' });
    };
    if (selRec) {
      const subs = [...selRec.subs.entries()].sort((a, b) => b[1] - a[1]);
      makeHorizBar(
        'areaDetailChart',
        'areaDetail',
        subs.map((x) => x[0]),
        subs.map((x) => x[1]),
        (sub) => {
          state.topic = `${state.selectedArea} > ${sub}`;
          state.page = 1;
          applyStateToControls();
          renderAll();
          document.getElementById('search').scrollIntoView({ behavior: 'smooth' });
        }
      );
    }

    // Subtopics, Methods, Tags
    const subCounts = new Map();
    const methodCounts = new Map();
    const tagCounts = new Map();
    for (const item of scoped) {
      for (const top of item.topics || []) {
        if (!top.endsWith('General')) subCounts.set(top, (subCounts.get(top) || 0) + 1);
      }
      for (const m of item.methods || []) methodCounts.set(m, (methodCounts.get(m) || 0) + 1);
      for (const t of item.tags || []) tagCounts.set(t, (tagCounts.get(t) || 0) + 1);
    }

    const topSubs = [...subCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 14);
    makeHorizBar(
      'subtopicsChart',
      'subtopics',
      topSubs.map((x) => x[0].split(' > ')[1] || x[0]),
      topSubs.map((x) => x[1]),
      (_, i) => {
        state.topic = topSubs[i][0];
        state.page = 1;
        applyStateToControls();
        renderAll();
        document.getElementById('search').scrollIntoView({ behavior: 'smooth' });
      }
    );

    const topMethods = [...methodCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12);
    makeHorizBar(
      'methodsChart',
      'methods',
      topMethods.map((x) => x[0]),
      topMethods.map((x) => x[1]),
      (m) => {
        state.method = m;
        state.page = 1;
        applyStateToControls();
        renderAll();
        document.getElementById('search').scrollIntoView({ behavior: 'smooth' });
      }
    );

    const topTags = [...tagCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 18);
    makeHorizBar(
      'tagsChart',
      'tags',
      topTags.map((x) => x[0]),
      topTags.map((x) => x[1]),
      (t) => {
        if (!state.tags.includes(t)) state.tags.push(t);
        state.page = 1;
        renderAll();
        document.getElementById('search').scrollIntoView({ behavior: 'smooth' });
      }
    );

    // Area x Method Monochrome Heatmap
    const hmAreas = sortedAreas.map((x) => x[0]).filter((a) => a !== 'Other').slice(0, 6);
    const hmMethods = topMethods.map((x) => x[0]).slice(0, 8);
    const hmWrap = document.getElementById('heatmapWrap');
    if (!hmAreas.length || !hmMethods.length) {
      hmWrap.innerHTML = '<div class="modal-note">Not enough cross-tagged items for heatmap.</div>';
    } else {
      const matrix = new Map();
      let maxVal = 1;
      for (const item of scoped) {
        for (const a of item.areas || []) {
          for (const m of item.methods || []) {
            const k = `${a}|||${m}`;
            const v = (matrix.get(k) || 0) + 1;
            matrix.set(k, v);
            if (v > maxVal) maxVal = v;
          }
        }
      }
      const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
      let gridHtml = `<div class="heatmap-grid" style="grid-template-columns: minmax(125px, 158px) repeat(${hmMethods.length}, minmax(28px, 1fr))">`;
      gridHtml += '<div class="hm-corner">AREA \\ METHOD</div>';
      for (const m of hmMethods) {
        gridHtml += `<button type="button" class="hm-col-head" data-hm-method="${escHtml(m)}">${escHtml(m)}</button>`;
      }
      for (const a of hmAreas) {
        gridHtml += `<button type="button" class="hm-row-head" data-hm-area="${escHtml(a)}">${escHtml(a)}</button>`;
        for (const m of hmMethods) {
          const val = matrix.get(`${a}|||${m}`) || 0;
          const ratio = val / maxVal;
          const bg = val === 0
            ? 'transparent'
            : isDark
              ? `rgba(255,255,255,${(0.12 + ratio * 0.78).toFixed(2)})`
              : `rgba(0,0,0,${(0.06 + ratio * 0.84).toFixed(2)})`;
          const fg = val > 0 && ratio > 0.45 ? (isDark ? '#000000' : '#ffffff') : 'var(--ink)';
          gridHtml += `<button type="button" class="hm-cell" data-hm-area="${escHtml(a)}" data-hm-method="${escHtml(m)}" style="background:${bg};color:${fg}" title="${escHtml(a)} × ${escHtml(m)}: ${val}">${val || '·'}</button>`;
        }
      }
      gridHtml += '</div>';
      hmWrap.innerHTML = gridHtml;

      hmWrap.querySelectorAll('[data-hm-area],[data-hm-method]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const a = btn.getAttribute('data-hm-area') || '';
          const m = btn.getAttribute('data-hm-method') || '';
          state.area = a;
          state.method = m;
          state.page = 1;
          applyStateToControls();
          renderAll();
          document.getElementById('search').scrollIntoView({ behavior: 'smooth' });
        });
      });
    }

    // Timeline stacked chart
    if (typeof Chart !== 'undefined') {
      destroyChart('timeline');
      const monthBuckets = new Map();
      const srcTypes = ['arXiv', 'HF Daily', 'Conference / Index', 'GitHub', 'Manual'];
      for (const item of scoped) {
        const ym = (item.published || '').slice(0, 7);
        if (!/^\d{4}-\d{2}$/.test(ym)) continue;
        if (!monthBuckets.has(ym)) monthBuckets.set(ym, new Map());
        const b = monthBuckets.get(ym);
        const primary = (item.sources && item.sources[0]) || 'Manual';
        const bucketName = srcTypes.includes(primary) ? primary : 'Conference / Index';
        b.set(bucketName, (b.get(bucketName) || 0) + 1);
      }
      const months = [...monthBuckets.keys()].sort().slice(-18);
      const pal = themePalette();
      const tlCanvas = document.getElementById('timelineChart');
      if (tlCanvas) {
        charts.timeline = new Chart(tlCanvas, {
          type: 'bar',
          data: {
            labels: months,
            datasets: srcTypes.map((st, idx) => ({
              label: st,
              data: months.map((m) => monthBuckets.get(m).get(st) || 0),
              backgroundColor: pal.bars[idx % pal.bars.length],
              borderColor: pal.border,
              borderRadius: 4,
              borderWidth: idx === 4 ? 1 : 0,
            })),
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: { duration: 180 },
            plugins: {
              legend: {
                position: 'bottom',
                labels: { color: pal.ink, boxWidth: 12, font: { family: 'ui-monospace, monospace', size: 11 } },
              },
            },
            scales: {
              x: {
                stacked: true,
                grid: { display: false },
                ticks: { color: pal.muted, font: { family: 'ui-monospace, monospace', size: 11 } },
              },
              y: {
                stacked: true,
                beginAtZero: true,
                grid: { color: pal.grid },
                ticks: { color: pal.muted, font: { family: 'ui-monospace, monospace', size: 11 } },
              },
            },
            onClick: (_, elements) => {
              if (elements && elements.length) {
                const ym = months[elements[0].index];
                if (/^\d{4}-\d{2}$/.test(ym)) {
                  state.year = ym.slice(0, 4);
                  state.month = ym.slice(5, 7);
                  state.page = 1;
                  applyStateToControls();
                  renderAll();
                  document.getElementById('search').scrollIntoView({ behavior: 'smooth' });
                }
              }
            },
          },
        });
      }
    }

    // Authors KPIs & Charts
    const authCounts = new Map();
    const authorLens = [];
    let withCode = 0;
    let withProj = 0;
    for (const item of scoped) {
      const len = (item.authors || []).length;
      if (len > 0) authorLens.push(len);
      for (const a of item.authors || []) authCounts.set(a, (authCounts.get(a) || 0) + 1);
      if (item.code) withCode++;
      if (item.project) withProj++;
    }
    authorLens.sort((a, b) => a - b);
    const medianAuth = authorLens.length ? authorLens[Math.floor(authorLens.length / 2)] : 0;
    const totalScoped = Math.max(1, scoped.length);

    document.getElementById('authorKpis').innerHTML = `
      <div class="kpi kpi-static"><div class="kpi-label">MEDIAN AUTHORS</div><div class="kpi-value">${medianAuth}</div><div class="kpi-sub">Per item with authors</div></div>
      <div class="kpi kpi-static"><div class="kpi-label">UNIQUE AUTHORS</div><div class="kpi-value">${authCounts.size.toLocaleString()}</div><div class="kpi-sub">Exact string match</div></div>
      <div class="kpi kpi-static"><div class="kpi-label">WITH CODE</div><div class="kpi-value">${Math.round((withCode / totalScoped) * 100)}%</div><div class="kpi-sub">${withCode} items</div></div>
      <div class="kpi kpi-static"><div class="kpi-label">WITH PROJECT PAGE</div><div class="kpi-value">${Math.round((withProj / totalScoped) * 100)}%</div><div class="kpi-sub">${withProj} items</div></div>
    `;

    const topAuth = [...authCounts.entries()]
      .filter(([, c]) => c > 1)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 14);
    const fallbackAuth = topAuth.length ? topAuth : [...authCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);
    makeHorizBar(
      'topAuthorsChart',
      'topAuthors',
      fallbackAuth.map((x) => x[0]),
      fallbackAuth.map((x) => x[1]),
      (author) => {
        state.author = author;
        state.page = 1;
        renderAll();
        document.getElementById('search').scrollIntoView({ behavior: 'smooth' });
      }
    );

    if (typeof Chart !== 'undefined') {
      destroyChart('authorDist');
      const bins = ['1', '2–3', '4–5', '6–8', '9–12', '13+'];
      const binCounts = [0, 0, 0, 0, 0, 0];
      for (const n of authorLens) {
        if (n === 1) binCounts[0]++;
        else if (n <= 3) binCounts[1]++;
        else if (n <= 5) binCounts[2]++;
        else if (n <= 8) binCounts[3]++;
        else if (n <= 12) binCounts[4]++;
        else binCounts[5]++;
      }
      const pal = themePalette();
      const distCanvas = document.getElementById('authorDistChart');
      if (distCanvas) {
        charts.authorDist = new Chart(distCanvas, {
          type: 'bar',
          data: {
            labels: bins,
            datasets: [{ data: binCounts, backgroundColor: pal.ink, borderRadius: 6, barPercentage: 0.68 }],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: { duration: 180 },
            plugins: { legend: { display: false } },
            scales: {
              x: { grid: { display: false }, ticks: { color: pal.ink, font: { family: 'ui-monospace, monospace', size: 11 } } },
              y: { beginAtZero: true, grid: { color: pal.grid }, ticks: { color: pal.muted, font: { family: 'ui-monospace, monospace', size: 11 } } },
            },
          },
        });
      }
    }

    chartsDirty = false;
  }

  // ---------- Controls Binding & Lifecycle ----------
  function applyStateToControls() {
    document.getElementById('q').value = state.q;
    document.getElementById('q2').value = state.q2;
    document.getElementById('q3').value = state.q3;
    document.getElementById('searchMode').value = state.mode;
    document.getElementById('scopeFilter').value = state.scope;
    document.getElementById('kindFilter').value = state.kind;
    document.getElementById('sourceFilter').value = state.source;
    document.getElementById('yearFilter').value = state.year;
    document.getElementById('monthFilter').value = state.month;
    const dashYearEl = document.getElementById('dashYearSelect');
    if (dashYearEl) dashYearEl.value = state.year;
    const dashMonthEl = document.getElementById('dashMonthSelect');
    if (dashMonthEl) dashMonthEl.value = state.month;
    const dashViewEl = document.getElementById('dashboardViewSelect');
    if (dashViewEl) dashViewEl.value = RANK_VIEW_KEYS.has(state.link) ? state.link : '';
    document.getElementById('areaFilter').value = state.area;
    document.getElementById('topicFilter').value = state.topic;
    document.getElementById('methodFilter').value = state.method;
    document.getElementById('statusFilter').value = state.status;
    document.getElementById('collectionFilter').value = state.collection;
    document.getElementById('linkFilter').value = state.link;
    document.getElementById('sortFilter').value = state.sort;
    document.getElementById('pageSizeFilter').value = String(state.pageSize);
  }

  function clearAllFilters(silent) {
    state.q = '';
    state.q2 = '';
    state.q3 = '';
    state.domain = '';
    state.scope = '';
    state.kind = '';
    state.source = '';
    state.year = '';
    state.month = '';
    state.area = '';
    state.topic = '';
    state.method = '';
    state.status = '';
    state.collection = '';
    state.link = '';
    state.author = '';
    state.tags = [];
    state.page = 1;
    applyStateToControls();
    if (!silent) renderAll(true);
  }

  function renderAll(rebuildCharts) {
    syncQueryParams();
    renderHeaderAndOverview();
    renderDomainAndQueueBars();
    const baseForTags = filterItems(true);
    renderTagCloud(baseForTags);
    renderActiveChips();
    const filtered = filterItems(false);
    renderPapers(filtered);
    renderLearningSection();
    if (rebuildCharts) {
      chartsDirty = true;
      renderTaxonomyAndEDA();
    }
  }

  function exportMarkdownDigest() {
    const lines = [
      `# ${SITE_CFG.title || 'Research Radar'} — Study Digest`,
      `Exported: ${new Date().toISOString().slice(0, 10)}`,
      '',
    ];
    const picked = ALL_ITEMS.filter((it) => {
      const u = getItemMeta(it.id);
      return u.starred || u.status || (u.notes || '').trim() || (u.collections || []).length;
    });
    if (!picked.length) {
      lines.push('_No starred items, queue statuses, or study notes yet._');
    } else {
      for (const it of picked) {
        const u = getItemMeta(it.id);
        const badges = [
          u.starred ? '★ Starred' : '',
          u.status ? STATUS_LABELS[u.status] : '',
          ...(u.collections || []),
        ].filter(Boolean);
        lines.push(`## ${it.title}`);
        lines.push(`- **URL**: ${it.url || it.code || ''}`);
        if (it.published) lines.push(`- **Date**: ${it.published}`);
        if (badges.length) lines.push(`- **Status / Collections**: ${badges.join(' · ')}`);
        if ((u.notes || '').trim()) {
          lines.push('');
          lines.push(u.notes.trim());
        }
        lines.push('');
      }
    }
    downloadBlob('study_digest.md', lines.join('\n'), 'text/markdown;charset=utf-8');
  }

  function setupModalsAndExports() {
    document.getElementById('downloadJson').addEventListener('click', () => {
      const out = LAST_FILTERED.map(({ _blob, _isNew, ...rest }) => ({
        ...rest,
        user_state: getItemMeta(rest.id),
      }));
      downloadBlob('research_radar_filtered.json', JSON.stringify(out, null, 2), 'application/json');
    });

    document.getElementById('downloadMd').addEventListener('click', exportMarkdownDigest);
    document.getElementById('exportNotesMdBtn').addEventListener('click', exportMarkdownDigest);

    // + Add Modal
    const addModal = document.getElementById('addModal');
    const addDate = document.getElementById('addDate');
    addDate.value = new Date().toISOString().slice(0, 10);

    document.getElementById('openAddModal').addEventListener('click', () => {
      addModal.hidden = false;
      document.getElementById('addTitle').focus();
    });
    document.getElementById('closeAddModal').addEventListener('click', () => {
      addModal.hidden = true;
    });
    addModal.addEventListener('click', (e) => {
      if (e.target === addModal) addModal.hidden = true;
    });

    document.getElementById('addItemForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const title = document.getElementById('addTitle').value.trim();
      const url = document.getElementById('addUrl').value.trim();
      if (!title || !url) return;
      const pub = document.getElementById('addDate').value || new Date().toISOString().slice(0, 10);
      const entry = {
        id: `manual:${Date.now()}`,
        kind: document.getElementById('addKind').value,
        title,
        authors: document.getElementById('addAuthors').value.split(',').map((s) => s.trim()).filter(Boolean),
        abstract: document.getElementById('addAbstract').value.trim(),
        published: pub,
        updated: pub,
        added_at: new Date().toISOString().slice(0, 10),
        url,
        code: document.getElementById('addCode').value.trim(),
        venue: document.getElementById('addVenue').value.trim(),
        manual_tags: document.getElementById('addTags').value.split(',').map((s) => s.trim()).filter(Boolean),
        tags: document.getElementById('addTags').value.split(',').map((s) => s.trim()).filter(Boolean),
        source: 'manual',
        sources: ['Manual'],
      };
      userState.customItems.unshift(entry);
      saveUserState();
      rebuildCorpus();
      populateSelects();
      renderHeaderAndOverview();
      renderAll(true);

      const snippet = JSON.stringify(entry, null, 2);
      document.getElementById('addJsonCode').textContent = snippet;
      document.getElementById('addJsonPreview').hidden = false;
      document.getElementById('addItemForm').reset();
      addDate.value = new Date().toISOString().slice(0, 10);
    });

    document.getElementById('copyManualJson').addEventListener('click', async () => {
      const txt = document.getElementById('addJsonCode').textContent;
      try {
        await navigator.clipboard.writeText(txt);
        document.getElementById('copyManualJson').textContent = 'Copied ✓';
        setTimeout(() => {
          document.getElementById('copyManualJson').textContent = 'Copy JSON';
        }, 1500);
      } catch (e) {}
    });

    // Backup Modal
    const backupModal = document.getElementById('backupModal');
    const feedback = document.getElementById('backupFeedback');
    document.getElementById('openBackupModal').addEventListener('click', () => {
      feedback.textContent = '';
      backupModal.hidden = false;
    });
    document.getElementById('closeBackupModal').addEventListener('click', () => {
      backupModal.hidden = true;
    });
    backupModal.addEventListener('click', (e) => {
      if (e.target === backupModal) backupModal.hidden = true;
    });

    document.getElementById('exportStateBtn').addEventListener('click', () => {
      downloadBlob('research_radar_backup.json', JSON.stringify(userState, null, 2), 'application/json');
      feedback.textContent = 'Backup JSON downloaded.';
    });

    document.getElementById('importStateFile').addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        if (parsed.itemsMeta) userState.itemsMeta = { ...userState.itemsMeta, ...parsed.itemsMeta };
        if (Array.isArray(parsed.collections)) {
          userState.collections = [...new Set([...userState.collections, ...parsed.collections])];
        }
        if (Array.isArray(parsed.customItems)) {
          const existingIds = new Set(userState.customItems.map((x) => x.id));
          for (const ci of parsed.customItems) {
            if (ci && ci.id && !existingIds.has(ci.id)) userState.customItems.push(ci);
          }
        }
        saveUserState();
        rebuildCorpus();
        populateSelects();
        renderHeaderAndOverview();
        renderAll(true);
        feedback.textContent = 'Backup imported and merged successfully.';
      } catch (err) {
        feedback.textContent = 'Invalid backup JSON file.';
      }
      e.target.value = '';
    });

    document.getElementById('resetStateBtn').addEventListener('click', () => {
      if (!window.confirm('Clear all local study notes, stars, statuses, and custom browser items?')) return;
      localStorage.removeItem(STORAGE_KEY);
      userState = loadUserState();
      rebuildCorpus();
      populateSelects();
      renderHeaderAndOverview();
      renderAll(true);
      feedback.textContent = 'Local study state cleared.';
    });

    // Collections creation
    document.getElementById('newCollectionForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const inp = document.getElementById('newCollectionInput');
      const name = inp.value.trim();
      if (!name) return;
      if (!userState.collections.includes(name)) {
        userState.collections.push(name);
        saveUserState();
        populateSelects();
        renderLearningSection();
        renderPapers(LAST_FILTERED);
      }
      inp.value = '';
    });
  }

  function setupListeners() {
    let timer = null;
    const onSearchInput = (key, el) => {
      el.addEventListener('input', () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          state[key] = el.value;
          state.page = 1;
          renderAll();
        }, 150);
      });
    };
    onSearchInput('q', document.getElementById('q'));
    onSearchInput('q2', document.getElementById('q2'));
    onSearchInput('q3', document.getElementById('q3'));

    const bindSelect = (id, key, rebuildCharts) => {
      document.getElementById(id).addEventListener('change', (e) => {
        state[key] = key === 'pageSize' ? Number(e.target.value) : e.target.value;
        state.page = 1;
        applyStateToControls();
        renderAll(Boolean(rebuildCharts));
      });
    };
    bindSelect('searchMode', 'mode', false);
    bindSelect('scopeFilter', 'scope', true);
    bindSelect('kindFilter', 'kind', false);
    bindSelect('sourceFilter', 'source', false);
    bindSelect('yearFilter', 'year', false);
    bindSelect('monthFilter', 'month', false);
    bindSelect('areaFilter', 'area', false);
    bindSelect('topicFilter', 'topic', false);
    bindSelect('methodFilter', 'method', false);
    bindSelect('statusFilter', 'status', false);
    bindSelect('collectionFilter', 'collection', false);
    document.getElementById('linkFilter').addEventListener('change', (e) => {
      state.link = e.target.value;
      if (RANK_VIEW_KEYS.has(state.link)) {
        state.sort = state.link;
        document.getElementById('sortFilter').value = state.sort;
      }
      state.page = 1;
      applyStateToControls();
      renderAll();
    });
    bindSelect('sortFilter', 'sort', false);
    bindSelect('pageSizeFilter', 'pageSize', false);

    // Dashboard hub dropdowns
    const dashViewEl = document.getElementById('dashboardViewSelect');
    if (dashViewEl) {
      dashViewEl.addEventListener('change', (e) => {
        const v = e.target.value;
        state.status = '';
        state.link = v;
        state.sort = RANK_VIEW_KEYS.has(v) ? v : 'newest';
        if (v === 'yearly_top' && !state.year) {
          state.year = DEFAULT_YEAR;
        }
        state.page = 1;
        applyStateToControls();
        renderAll();
      });
    }
    const dashYearEl = document.getElementById('dashYearSelect');
    if (dashYearEl) {
      dashYearEl.addEventListener('change', (e) => {
        state.year = e.target.value;
        state.page = 1;
        applyStateToControls();
        renderAll();
      });
    }
    const dashMonthEl = document.getElementById('dashMonthSelect');
    if (dashMonthEl) {
      dashMonthEl.addEventListener('change', (e) => {
        state.month = e.target.value;
        state.page = 1;
        applyStateToControls();
        renderAll();
      });
    }

    // Slide-over navigation drawer (≡)
    const drawer = document.getElementById('navDrawer');
    const backdrop = document.getElementById('drawerBackdrop');
    const menuBtn = document.getElementById('menuToggle');
    const setDrawerOpen = (open) => {
      if (!drawer || !backdrop || !menuBtn) return;
      drawer.hidden = !open;
      backdrop.hidden = !open;
      menuBtn.setAttribute('aria-expanded', String(open));
    };
    if (menuBtn && drawer && backdrop) {
      menuBtn.addEventListener('click', () => setDrawerOpen(drawer.hidden));
      backdrop.addEventListener('click', () => setDrawerOpen(false));
      const closeBtn = document.getElementById('closeDrawer');
      if (closeBtn) closeBtn.addEventListener('click', () => setDrawerOpen(false));
      drawer.querySelectorAll('.nav-link').forEach((link) => {
        link.addEventListener('click', () => setDrawerOpen(false));
      });
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !drawer.hidden) setDrawerOpen(false);
      });
    }

    document.getElementById('clearFilters').addEventListener('click', () => clearAllFilters(false));

    // Theme toggle
    document.getElementById('themeToggle').addEventListener('click', () => {
      const cur = document.documentElement.getAttribute('data-theme');
      const next = cur === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      try {
        localStorage.setItem(THEME_KEY, next);
      } catch (e) {}
      renderLearningSection();
      renderTaxonomyAndEDA();
    });

    // Sidebar scroll-spy
    const navLinks = [...document.querySelectorAll('.side-nav .nav-link')];
    const sections = navLinks.map((a) => document.getElementById(a.getAttribute('data-section'))).filter(Boolean);
    if ('IntersectionObserver' in window && sections.length) {
      const spy = new IntersectionObserver(
        (entries) => {
          for (const ent of entries) {
            if (ent.isIntersecting) {
              const id = ent.target.id;
              navLinks.forEach((a) => a.classList.toggle('active', a.getAttribute('data-section') === id));
            }
          }
        },
        { rootMargin: '-25% 0px -65% 0px' }
      );
      sections.forEach((s) => spy.observe(s));
    }

    // Lazy-render Chart.js visuals once loaded & scrolled near
    const triggerChartsWhenReady = () => {
      if (typeof Chart === 'undefined') {
        setTimeout(triggerChartsWhenReady, 80);
        return;
      }
      renderTaxonomyAndEDA();
    };

    const edaAnchor = document.getElementById('taxonomy');
    if ('IntersectionObserver' in window && edaAnchor) {
      const obs = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting) && chartsDirty) {
            triggerChartsWhenReady();
            obs.disconnect();
          }
        },
        { rootMargin: '500px 0px' }
      );
      obs.observe(edaAnchor);
    }
    window.addEventListener('load', () => {
      if (chartsDirty) triggerChartsWhenReady();
    });
  }

  // ---------- Boot ----------
  rebuildCorpus();
  readQueryParams();
  populateSelects();
  applyStateToControls();
  renderHeaderAndOverview();
  setupModalsAndExports();
  setupListeners();
  renderAll(false);
})();
