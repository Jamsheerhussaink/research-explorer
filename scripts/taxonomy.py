"""Weighted keyword taxonomy, method, tag, track, and link extraction for Research Radar."""

from __future__ import annotations

import re
from typing import Any

# 6 Areas -> 28 Subtopics (ordered for consistent display)
TAXONOMY: dict[str, dict[str, list[str]]] = {
    "Manipulation & Dexterity": {
        "Bimanual & Dual-Arm": [
            r"\bbimanual\b", r"\bdual[- ]arm\b", r"\btwo[- ]arm\b", r"\bcoordinated arms?\b",
        ],
        "Dexterous & Tactile": [
            r"\bdexterous\b", r"\bmulti[- ]finger\b", r"\banthropomorphic hand\b",
            r"\btactile\b", r"\btouch sens", r"\bgelsight\b", r"\bforce[- ]torque\b",
        ],
        "Grasping & Pick-and-Place": [
            r"\bgrasp", r"\bpick[- ]and[- ]place\b", r"\bprehensile\b", r"\bgripper\b",
            r"\bsuction\b", r"\b6[- ]?dof grasp\b",
        ],
        "Deformable & Articulated": [
            r"\bdeformable\b", r"\bcloth\b", r"\bgarment\b", r"\bcable\b", r"\brope\b",
            r"\barticulated object\b", r"\bsoft object\b", r"\bfluid\b",
        ],
        "Mobile Manipulation": [
            r"\bmobile manipulation\b", r"\bmobile manipulator\b", r"\bwhole[- ]body manipulation\b",
            r"\bnavigation and manipulation\b", r"\bpick[- ]and[- ]navigate\b",
        ],
    },
    "Policy Learning & Imitation": {
        "VLA & Action Models": [
            r"\bvla\b", r"\bvision[- ]language[- ]action\b", r"\bgeneralist (?:robot )?polic",
            r"\bopenvla\b", r"\bpi0(?:\.5)?\b", r"\bπ0(?:\.5)?\b", r"\bocto\b", r"\brt-2\b",
            r"\bcross[- ]embodiment\b",
        ],
        "Diffusion & Flow Policies": [
            r"\bdiffusion polic", r"\bflow matching\b", r"\brectified flow\b",
            r"\bdenoising\b", r"\bscore[- ]based polic", r"\bconsistency polic",
            r"\baction generation\b", r"\bgenerative polic",
        ],
        "IMLE & Generative Policies": [
            r"\bimle\b", r"\bimplicit maximum likelihood\b", r"\bgenerative polic",
            r"\benergy[- ]based polic", r"\bvariational\b", r"\bnormalizing flow\b",
        ],
        "Action Chunking & BC": [
            r"\baction chunk", r"\bimitation learning\b", r"\bbehavior cloning\b",
            r"\bbehaviour cloning\b", r"\bdemonstration", r"\bvisuomotor polic",
            r"\bonline adaptation\b",
        ],
        "Teleoperation & Human Data": [
            r"\bteleoperat", r"\bhuman video\b", r"\begocentric\b", r"\bumi\b",
            r"\bretargeting\b", r"\bhand[- ]object\b", r"\bkinesthetic\b",
        ],
    },
    "RL, Control & Locomotion": {
        "Reinforcement Learning": [
            r"\breinforcement learning\b", r"\bppo\b", r"\bsac\b", r"\btd3\b",
            r"\bactor[- ]critic\b", r"\bpolicy gradient\b", r"\bmarl\b",
        ],
        "Humanoid & Whole-Body": [
            r"\bhumanoid\b", r"\bwhole[- ]body control\b", r"\bbipedal\b", r"\bloco[- ]manipulation\b",
        ],
        "Legged & Quadruped": [
            r"\bquadruped\b", r"\blegged\b", r"\bparkour\b", r"\blocomo",
        ],
        "MPC & Optimal Control": [
            r"\bmodel predictive control\b", r"\bmpc\b", r"\boptimal control\b",
            r"\blqr\b", r"\btrajectory optimization\b", r"\bdifferential dynamic\b",
        ],
        "Offline & Safe RL": [
            r"\boffline rl\b", r"\boffline reinforcement\b", r"\bcontrol barrier\b",
            r"\bsafe rl\b", r"\bconstrained rl\b", r"\bresidual polic",
        ],
    },
    "Simulation & World Models": {
        "Sim-to-Real Transfer": [
            r"\bsim[- ]?to[- ]?real\b", r"\bsim2real\b", r"\breal[- ]?to[- ]?sim\b",
            r"\bdomain randomization\b", r"\bzero[- ]shot transfer\b",
            r"\bsystem identification\b", r"\bdynamics transfer\b",
        ],
        "Physics Sim & Isaac/MuJoCo": [
            r"\bisaac\s?(?:sim|lab|gym)\b", r"\bmujoco\b", r"\bpybullet\b",
            r"\bgazebo\b", r"\bgenesis\b", r"\bdifferentiable physics\b", r"\bphysics engine\b",
        ],
        "Video & World Models": [
            r"\bworld model\b", r"\bvideo generation\b", r"\bvideo prediction\b",
            r"\blatent dynamics\b", r"\baction[- ]conditioned video\b",
        ],
        "3D Gaussians & NeRFs": [
            r"\bgaussian splatting\b", r"\b3dgs\b", r"\bnerf\b", r"\bradiance field\b",
            r"\b4d gaussian\b",
        ],
        "Digital Twins & Scenes": [
            r"\bdigital twin\b", r"\bprocedural scene\b", r"\burdf\b", r"\busd\b",
            r"\basset generation\b", r"\bsynthetic environment\b",
        ],
    },
    "Foundation Models & Reasoning": {
        "VLMs & Spatial Reasoning": [
            r"\bvlm\b", r"\bvision[- ]language model\b", r"\bspatial reasoning\b",
            r"\bmultimodal llm\b", r"\b3d[- ]?llm\b", r"\baffordance\b",
        ],
        "Multimodal Agents & Tools": [
            r"\bmultimodal agent\b", r"\bembodied agent\b", r"\btool use\b",
            r"\bcomputer use\b", r"\bgui agent\b", r"\bcode generation\b",
        ],
        "Post-Training & Alignment": [
            r"\bgrpo\b", r"\brlhf\b", r"\bdpo\b", r"\bpost[- ]training\b",
            r"\btest[- ]time compute\b", r"\breasoning model\b", r"\bverifiable reward\b",
        ],
        "Memory & Long-Horizon": [
            r"\blong[- ]horizon\b", r"\bepisodic memory\b", r"\btask planning\b",
            r"\bhierarchical polic", r"\btask and motion planning\b", r"\btamp\b",
        ],
    },
    "Data, Benchmarks & Systems": {
        "Datasets & Scaling": [
            r"\bdataset\b", r"\bscaling law\b", r"\bopen[- ]x\b", r"\bcross[- ]embodiment\b",
            r"\bdata collection\b", r"\blerobot\b",
        ],
        "Benchmarks & Evaluation": [
            r"\bbenchmark\b", r"\bevaluation suite\b", r"\bsimulated benchmark\b",
            r"\blibero\b", r"\brobocasa\b", r"\bcalvin\b", r"\bsimpler\b",
            r"\bsuccess rates?\b",
        ],
        "Vision & 3D Perception": [
            r"\brgb[- ]?d\b", r"\bvisual servoing\b", r"\b3d perception\b",
            r"\bdepth estimation\b", r"\b6[- ]?dof pose\b",
        ],
        "Real-Time & Edge Deploy": [
            r"\breal[- ]time\b", r"\bquantiz", r"\bdistill", r"\bedge\b",
            r"\bon[- ]device\b", r"\bcontrol frequency\b", r"\binference speed\b",
        ],
        "Hardware & Sensors": [
            r"\bopen[- ]source hardware\b", r"\bactuator\b", r"\bcable[- ]driven\b",
            r"\bcamera\b", r"\blidar\b", r"\bwrist[- ]mounted\b", r"\bpiper\b",
        ],
    },
}

METHODS: dict[str, list[str]] = {
    "Diffusion / Flow": [
        r"\bdiffusion\b", r"\bflow matching\b", r"\brectified flow\b", r"\bscore[- ]based\b", r"\bconsistency model\b",
    ],
    "VLA / VLM": [
        r"\bvla\b", r"\bvision[- ]language[- ]action\b", r"\bvlm\b", r"\bvision[- ]language\b", r"\bmultimodal llm\b",
    ],
    "Reinforcement Learning": [
        r"\breinforcement learning\b", r"\bppo\b", r"\bgrpo\b", r"\bsac\b", r"\btd3\b", r"\brlhf\b", r"\boffline rl\b",
    ],
    "Imitation / BC": [
        r"\bimitation learning\b", r"\bbehavior cloning\b", r"\bbehaviour cloning\b", r"\bdemonstrations?\b", r"\bteleoperat",
    ],
    "World Model": [
        r"\bworld model\b", r"\blatent dynamics\b", r"\bvideo prediction\b", r"\bforward dynamics\b",
    ],
    "Sim-to-Real": [
        r"\bsim[- ]?to[- ]?real\b", r"\bsim2real\b", r"\breal[- ]?to[- ]?sim\b", r"\bdomain randomization\b",
    ],
    "Transformer / ACT": [
        r"\btransformer\b", r"\baction chunk", r"\battention\b", r"\bautoregressive\b", r"\btokeniz",
    ],
    "3D / Point Cloud / 3DGS": [
        r"\bpoint cloud\b", r"\b3dgs\b", r"\bgaussian splatting\b", r"\bnerf\b", r"\bvoxel\b", r"\bse\(3\)\b",
    ],
    "Tactile / Force": [
        r"\btactile\b", r"\bforce[- ]torque\b", r"\bimpedance\b", r"\bcompliant control\b", r"\bhaptic\b",
    ],
    "MPC / Optimal Control": [
        r"\bmodel predictive control\b", r"\bmpc\b", r"\boptimal control\b", r"\btrajectory optimization\b", r"\bcbf\b",
    ],
}

TAG_RULES: dict[str, list[str]] = {
    "VLA": [r"\bvla\b", r"\bvision[- ]language[- ]action\b"],
    "Diffusion": [r"\bdiffusion\b"],
    "Flow Matching": [r"\bflow matching\b", r"\brectified flow\b"],
    "IMLE": [r"\bimle\b", r"\bimplicit maximum likelihood\b"],
    "RL": [r"\breinforcement learning\b", r"\bppo\b", r"\bgrpo\b", r"\bsac\b", r"\brlhf\b"],
    "Imitation": [r"\bimitation learning\b", r"\bbehavior cloning\b", r"\bbehaviour cloning\b"],
    "Sim2Real": [r"\bsim[- ]?to[- ]?real\b", r"\bsim2real\b", r"\bdomain randomization\b"],
    "Humanoid": [r"\bhumanoid\b", r"\bbipedal\b"],
    "Bimanual": [r"\bbimanual\b", r"\bdual[- ]arm\b"],
    "Dexterous": [r"\bdexterous\b", r"\bmulti[- ]finger\b"],
    "Tactile": [r"\btactile\b", r"\bforce[- ]torque\b"],
    "Mobile": [r"\bmobile manip", r"\bquadruped\b", r"\blegged\b"],
    "World Model": [r"\bworld model\b"],
    "VLM": [r"\bvlm\b", r"\bvision[- ]language model\b"],
    "3DGS": [r"\b3dgs\b", r"\bgaussian splatting\b"],
    "Point Cloud": [r"\bpoint cloud\b"],
    "MPC": [r"\bmodel predictive control\b", r"\bmpc\b"],
    "Isaac Lab": [r"\bisaac\s?(?:lab|sim|gym)\b"],
    "MuJoCo": [r"\bmujoco\b"],
    "LeRobot": [r"\blerobot\b"],
    "Teleop": [r"\bteleoperat", r"\bhuman video\b", r"\begocentric\b"],
    "Dataset": [r"\bdataset\b", r"\bcross[- ]embodiment\b"],
    "Benchmark": [r"\bbenchmark\b", r"\blibero\b", r"\brobocasa\b", r"\bcalvin\b"],
    "Vision Robotics": [r"\brgb[- ]?d\b", r"\bvisual servoing\b", r"\b3d perception\b"],
    "Model-Based RL": [r"\bmodel[- ]based rl\b", r"\bmodel[- ]based reinforcement\b"],
    "Long-Horizon": [r"\blong[- ]horizon\b", r"\bhierarchical\b"],
    "Memory": [r"\bmemory\b"],
    "Reasoning": [r"\breasoning\b", r"\btest[- ]time\b"],
    "Post-Training": [r"\bpost[- ]training\b", r"\bdpo\b", r"\bgrpo\b"],
    "Manipulation": [r"\bmanipulat"],
    "Digital Twin": [r"\bdigital twin\b"],
}

VENUE_PATTERNS: list[tuple[str, str]] = [
    (r"\bcorl\b(?:\s*20\d{2})?|Conference on Robot Learning", "CoRL"),
    (r"\brss\b(?:\s*20\d{2})?|Robotics:\s*Science and Systems", "RSS"),
    (r"\bicra\b(?:\s*20\d{2})?", "ICRA"),
    (r"\biros\b(?:\s*20\d{2})?|Intelligent Robots and Systems", "IROS"),
    (r"\biclr\b(?:\s*20\d{2})?", "ICLR"),
    (r"\bneurips\b(?:\s*20\d{2})?", "NeurIPS"),
    (r"\bicml\b(?:\s*20\d{2})?", "ICML"),
    (r"\bcvpr\b(?:\s*20\d{2})?", "CVPR"),
    (r"\beccv\b(?:\s*20\d{2})?", "ECCV"),
    (r"\biccv\b(?:\s*20\d{2})?", "ICCV"),
    (r"\bra-?l\b", "RA-L"),
    (r"\bt-?ro\b", "T-RO"),
]

URL_RE = re.compile(r"https?://[^\s<>()\[\]\"']+")


def kw_matches(kw: str, text: str) -> bool:
    """Whole-word/phrase case-insensitive match so short terms like 'ppo' never match 'support'."""
    if not kw or not text:
        return False
    return bool(re.search(rf"(?<!\w){re.escape(kw)}(?!\w)", text, re.I))


def _score_patterns(patterns: list[str], title: str, body: str, extra: str) -> int:
    score = 0
    for pat in patterns:
        if re.search(pat, title, re.I):
            score += 3
        if re.search(pat, extra, re.I):
            score += 2
        if re.search(pat, body, re.I):
            score += 1
    return score


def extract_links(text: str) -> tuple[str, str]:
    """Extract (project_url, code_url) from free text such as abstracts or comments."""
    project = ""
    code = ""
    for raw in URL_RE.findall(text or ""):
        url = raw.rstrip(".,;:)")
        low = url.lower()
        if any(skip in low for skip in ("arxiv.org", "doi.org", "creativecommons.org", "openreview.net")):
            continue
        if ("github.com/" in low or "gitlab.com/" in low) and not code:
            # Strip trailing /tree/... clutter if clean repo URL isn't deeper
            code = url
        elif not project and ("github.io" in low or "huggingface.co/spaces" in low or "sites.google.com" in low or "." in low):
            project = url
    return project, code


PHYSICAL_AI_PATTERNS: list[str] = [
    r"\bphysical ai\b", r"\bembodied\b", r"\bvla\b", r"\bvision[- ]language[- ]action\b",
    r"\bworld model\b", r"\bsim[- ]?to[- ]?real\b", r"\bsim2real\b", r"\bdigital twin\b",
    r"\bisaac\s?(?:sim|lab|gym)\b", r"\bmujoco\b", r"\bphysics[- ]?(?:informed|grounded|based)\b",
    r"\bvisuomotor\b", r"\baction[- ]conditioned\b", r"\bopenvla\b", r"\brt-2\b",
    r"\bpi0\b", r"\bπ0\b", r"\bgr00t\b", r"\bwhole[- ]body\b", r"\bteleoperat",
]

AI_ML_PATTERNS: list[str] = [
    r"\btransformer\b", r"\battention\b", r"\bllm\b", r"\blarge language model\b",
    r"\bvlm\b", r"\bvision[- ]language model\b", r"\bdiffusion\b", r"\bflow matching\b",
    r"\bmultimodal\b", r"\breasoning\b", r"\bagent(?:ic|s)?\b", r"\bneural network\b",
    r"\bdeep learning\b", r"\bbert\b", r"\bgpt\b", r"\bclip\b", r"\blora\b",
    r"\bfoundation model\b", r"\bpost[- ]training\b", r"\bgenerative\b",
    r"\bimage synthesis\b", r"\bvision transformer\b", r"\bcontrastive learning\b",
]

ROBOTICS_DOMAIN_PATTERNS: list[str] = [
    r"\brobot", r"\bmanipulat", r"\bhumanoid\b", r"\bbimanual\b", r"\bdual[- ]arm\b",
    r"\bdexterous\b", r"\btactile\b", r"\bgrasp", r"\blocomo", r"\bquadruped\b",
    r"\bteleoperat", r"\blerobot\b", r"\bimitation learning\b", r"\bbehavior cloning\b",
    r"\baction chunk", r"\bimle policy\b", r"\bgripper\b", r"\bactuator\b",
    r"\bautonomous driving\b", r"\bnavigation\b", r"\bobstacle avoidance\b",
    r"\bmotion planning\b", r"\boccupancy grid\b",
]

RL_DOMAIN_PATTERNS: list[str] = [
    r"\breinforcement learning\b", r"\bppo\b", r"\bproximal policy optimization\b",
    r"\bsac\b", r"\bsoft actor[- ]critic\b", r"\bgrpo\b", r"\brlhf\b", r"\bdpo\b",
    r"\boffline rl\b", r"\bsafe rl\b", r"\bactor[- ]critic\b", r"\bpolicy gradient\b",
    r"\bq[- ]learning\b", r"\bdqn\b", r"\bdreamer\b", r"\breward\b", r"\bpolicy optimization\b",
    r"\bmarl\b", r"\bmulti[- ]agent\b",
]


def detect_domains(item: dict[str, Any], combined: str, matched_tracks: list[str]) -> list[str]:
    """Assign top-level categories: Physical AI, AI and ML, Robotics, Reinforcement Learning."""
    cats = set(item.get("categories") or [])
    is_physical_ai = any(re.search(pat, combined, re.I) for pat in PHYSICAL_AI_PATTERNS)
    is_ai_ml = (
        bool(cats & {"cs.AI", "cs.LG", "cs.CL", "cs.CV"})
        or "Foundation Models & VLMs" in matched_tracks
        or any(re.search(pat, combined, re.I) for pat in AI_ML_PATTERNS)
    )
    is_robotics = (
        "cs.RO" in cats
        or "Robot Learning & Embodied AI" in matched_tracks
        or any(re.search(pat, combined, re.I) for pat in ROBOTICS_DOMAIN_PATTERNS)
    )
    is_rl = any(re.search(pat, combined, re.I) for pat in RL_DOMAIN_PATTERNS)

    domains: list[str] = []
    if is_physical_ai:
        domains.append("Physical AI")
    if is_ai_ml:
        domains.append("AI and ML")
    if is_robotics:
        domains.append("Robotics")
    if is_rl:
        domains.append("Reinforcement Learning")
    if not domains:
        domains.append("AI and ML")
    return domains


def detect_venue(text: str, existing: str = "") -> str:
    """Detect or normalize conference/journal mention from comment, journal_ref, or existing venue."""
    combined = f"{existing or ''} {text or ''}"
    for pat, label in VENUE_PATTERNS:
        m = re.search(pat, combined, re.I)
        if m:
            year_match = re.search(r"20\d{2}", m.group(0)) or re.search(r"20\d{2}", existing or "")
            return f"{label} {year_match.group(0)}" if year_match else label
    return existing


def classify_item(item: dict[str, Any], tracks_cfg: list[dict[str, Any]]) -> dict[str, Any]:
    """Enrich an item in-place with areas, topics, methods, tags, tracks, venue, and extracted URLs."""
    title = item.get("title") or ""
    body = item.get("abstract") or item.get("summary") or ""
    extra = " ".join(
        str(x)
        for x in (
            item.get("categories") or [],
            item.get("keywords") or [],
            item.get("comment") or "",
            item.get("venue") or "",
        )
    )
    combined = f"{title}\n{extra}\n{body}"

    # 1. Taxonomy Areas + Subtopics (top 3 subtopics by score)
    topic_scores: list[tuple[int, str, str]] = []
    for area, subtopics in TAXONOMY.items():
        for subtopic, pats in subtopics.items():
            sc = _score_patterns(pats, title, body, extra)
            if sc > 0:
                topic_scores.append((sc, area, subtopic))
    topic_scores.sort(key=lambda x: (-x[0], x[1], x[2]))

    selected_topics: list[str] = []
    selected_areas: list[str] = []
    for _, area, sub in topic_scores[:3]:
        label = f"{area} > {sub}"
        if label not in selected_topics:
            selected_topics.append(label)
        if area not in selected_areas:
            selected_areas.append(area)

    if not selected_topics:
        selected_areas = ["Other"]
        selected_topics = ["Other > General"]

    # 2. Methods
    method_scores: list[tuple[int, str]] = []
    for method, pats in METHODS.items():
        sc = _score_patterns(pats, title, body, extra)
        if sc > 0:
            method_scores.append((sc, method))
    method_scores.sort(key=lambda x: (-x[0], x[1]))
    methods = [m for _, m in method_scores[:4]]

    # 3. Tags
    tag_scores: list[tuple[int, str]] = []
    for tag, pats in TAG_RULES.items():
        sc = _score_patterns(pats, title, body, extra)
        if sc > 0:
            tag_scores.append((sc, tag))
    tag_scores.sort(key=lambda x: (-x[0], x[1]))
    tags = [t for _, t in tag_scores[:6]]
    for existing_tag in item.get("manual_tags") or []:
        if existing_tag not in tags:
            tags.append(existing_tag)

    # 4. Tracks (configured in config/tracks.json)
    item_cats = set(item.get("categories") or [])
    matched_tracks: list[str] = []
    for tr in tracks_cfg:
        tr_name = tr["name"]
        kw_hits = sum(1 for kw in tr.get("keywords", []) if kw_matches(kw, combined))
        cat_hit = bool(item_cats & set(tr.get("categories", [])))
        if kw_hits >= 1 or (cat_hit and item.get("source") == "manual"):
            matched_tracks.append(tr_name)
    if not matched_tracks and item.get("track"):
        matched_tracks = [item["track"]]
    if not matched_tracks:
        matched_tracks = ["General AI & ML"]

    # 5. Links + venue
    ext_project, ext_code = extract_links(f"{body}\n{item.get('comment', '')}")
    if not item.get("project") and ext_project:
        item["project"] = ext_project
    if not item.get("code") and ext_code:
        item["code"] = ext_code

    venue = detect_venue(f"{item.get('comment', '')} {item.get('journal_ref', '')}", item.get("venue") or "")

    item["areas"] = selected_areas
    item["topics"] = selected_topics
    item["methods"] = methods
    item["tags"] = tags
    item["tracks"] = matched_tracks
    item["domains"] = detect_domains(item, combined, matched_tracks)
    if venue:
        item["venue"] = venue
    return item
