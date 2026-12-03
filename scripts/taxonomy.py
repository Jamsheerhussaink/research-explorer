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
            r"\bopenvla\b", r"\bpi0(?:\.5)?\b", r"\bπ_?0(?:\.5)?\b", r"\bopenpi\b",
            r"\brdt[- ]?1b\b", r"\brobotics diffusion transformer\b",
            r"\bx-?vla\b", r"\bocto\b", r"\brt-2\b", r"\bgr00t\b", r"\bgemini robotics\b",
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
            r"\boffline rl\b", r"\boffline reinforcement\b", r"\boffline[- ]to[- ]online\b",
            r"\bconservative q[- ]learning\b", r"\bcql\b", r"\bimplicit q[- ]learning\b", r"\biql\b",
            r"\bdecision transformer\b", r"\btd3\+bc\b", r"\bcal[- ]ql\b", r"\bawac\b",
            r"\bflow q[- ]learning\b", r"\bfql\b", r"\bq[- ]chunking\b", r"\bdecoupled q[- ]chunking\b",
            r"\bconrft\b", r"\bhil[- ]serl\b", r"\brlpd\b", r"\brecap\b", r"\bpistar\b",
            r"\bidql\b", r"\bdiffusion[- ]ql\b",
            r"\bd4rl\b", r"\bd3rlpy\b", r"\bcontrol barrier\b", r"\bsafe rl\b",
            r"\bconstrained rl\b", r"\bresidual polic",
        ],
    },
    "Simulation & World Models": {
        "Sim-to-Real Transfer": [
            r"\bsim[- ]?to[- ]?real\b", r"\bsim2real\b", r"\breal[- ]?to[- ]?sim\b",
            r"\bdomain randomi[zs]ation\b", r"\bzero[- ]shot transfer\b",
            r"\bsystem identification\b", r"\bdynamics transfer\b",
        ],
        "Physics Sim & Isaac/MuJoCo": [
            r"\bisaac\s?(?:sim|lab|gym)\b", r"\bmujoco\b", r"\bdm_control\b", r"\bmjx\b",
            r"\bpybullet\b", r"\bgazebo\b", r"\bgenesis\b", r"\bdifferentiable physics\b", r"\bphysics engine\b",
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
            r"\bagentic\b", r"\bai agents?\b", r"\bautonomous agents?\b", r"\bmulti[- ]?agent\b",
            r"\bmultimodal agent\b", r"\bembodied agent\b", r"\brobot(?:ic)? agent\b",
            r"\btool[- ]use\b", r"\bfunction calling\b", r"\bcomputer use\b", r"\bgui agent\b",
            r"\bcode as polic", r"\bsaycan\b", r"\bvoxposer\b", r"\btidybot\b",
            r"\binner monologue\b", r"\bvoyager\b", r"\breflexion\b", r"\bautogen\b", r"\blanggraph\b",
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
        r"\breinforcement learning\b", r"\bppo\b", r"\bgrpo\b", r"\bsac\b", r"\btd3\b", r"\brlhf\b",
        r"\boffline rl\b", r"\bcql\b", r"\biql\b", r"\bdecision transformer\b", r"\bcal[- ]ql\b",
    ],
    "Agentic / Multi-Agent": [
        r"\bagentic\b", r"\bai agents?\b", r"\bautonomous agent\b", r"\bembodied agent\b",
        r"\bmulti[- ]?agent\b", r"\btool[- ]use\b", r"\bfunction calling\b", r"\bsaycan\b", r"\bvoxposer\b",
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

# Clean separation: Policy Architectures vs Frameworks & Simulators
POLICY_RULES: dict[str, list[str]] = {
    "VLA Policy": [
        r"\bvla\b", r"\bvision[- ]language[- ]action\b", r"\bopenvla\b", r"\bpi0(?:\.5)?\b",
        r"\bπ_?0(?:\.5)?\b", r"\bopenpi\b", r"\brdt[- ]?1b\b", r"\brobotics diffusion transformer\b",
        r"\bx-?vla\b", r"\bocto\b", r"\brt-2\b", r"\bgr00t\b", r"\bgemini robotics\b",
    ],
    "Diffusion / Flow Policy": [
        r"\bdiffusion polic", r"\bflow matching\b", r"\brectified flow\b",
        r"\bflow q[- ]learning\b", r"\bfql\b", r"\bconrft\b", r"\bdiffusion[- ]ql\b",
        r"\bscore[- ]based polic", r"\bconsistency polic", r"\bgenerative polic",
    ],
    "IMLE Policy": [
        r"\bimle\b", r"\bimplicit maximum likelihood\b",
    ],
    "Action Chunking / ACT": [
        r"\baction chunk", r"\bq[- ]chunking\b", r"\bdecoupled q[- ]chunking\b",
        r"\baloha\b", r"\bvisuomotor polic", r"\bbehavior cloning\b", r"\bimitation learning\b",
    ],
    "Online RL (PPO / SAC / GRPO)": [
        r"\bppo\b", r"\bproximal policy optimization\b", r"\bsac\b", r"\bsoft actor[- ]critic\b",
        r"\btd3\b", r"\bgrpo\b", r"\brlhf\b", r"\bdpo\b", r"\bpolicy gradient\b", r"\bactor[- ]critic\b",
    ],
    "Offline RL (CQL / IQL / FQL / QC)": [
        r"\boffline rl\b", r"\boffline reinforcement\b", r"\boffline[- ]to[- ]online\b",
        r"\bconservative q[- ]learning\b", r"\bcql\b", r"\bimplicit q[- ]learning\b", r"\biql\b",
        r"\bidql\b", r"\bdiffusion[- ]ql\b", r"\bflow q[- ]learning\b", r"\bfql\b",
        r"\bq[- ]chunking\b", r"\bdecoupled q[- ]chunking\b", r"\bconrft\b",
        r"\bhil[- ]serl\b", r"\brlpd\b", r"\brecap\b",
        r"\bdecision transformer\b", r"\btd3\+bc\b", r"\bcal[- ]ql\b", r"\bawac\b",
    ],
    "World Model Policy": [
        r"\bworld model\b", r"\bdreamer\b", r"\blatent dynamics\b", r"\baction[- ]conditioned video\b",
    ],
    "Whole-Body & Control Policy": [
        r"\bwhole[- ]body\b", r"\bloco[- ]manipulation\b", r"\bmodel predictive control\b", r"\bmpc\b",
        r"\bresidual polic", r"\bsafe rl\b", r"\bcontrol barrier\b",
    ],
    "Agentic & Planner Policy": [
        r"\bagentic\b", r"\bembodied agent\b", r"\brobot(?:ic)? agent\b", r"\breact\b",
        r"\bcode as polic", r"\bsaycan\b", r"\bvoxposer\b", r"\binner monologue\b", r"\breflexion\b",
    ],
}

FRAMEWORK_RULES: dict[str, list[str]] = {
    "LeRobot": [
        r"\blerobot\b", r"huggingface/lerobot", r"lerobot_robot_piper", r"lerobot_piper3",
    ],
    "Piper & Real-Robot Stack": [
        r"\blerobot_robot_piper\b", r"\blerobot_piper3\b", r"\bpiper_sdk\b", r"\bagilex piper\b",
        r"\bpistar\b", r"ybpy/pistar", r"rail-berkeley/hil-serl",
    ],
    "Isaac Lab / Sim": [
        r"\bisaac\s?(?:lab|sim|gym)\b", r"isaac-sim/isaaclab",
    ],
    "MuJoCo / dm_control": [
        r"\bmujoco\b", r"\bdm_control\b", r"\bmjx\b", r"google-deepmind/mujoco",
    ],
    "d3rlpy / OfflineRL-Kit / QC": [
        r"\bd3rlpy\b", r"\bofflinerl-kit\b", r"offlinerl",
        r"colinqiyangli/qc", r"colinqiyangli/dqc", r"seohongpark/fql", r"cccedric/conrft",
    ],
    "D4RL / Minari": [
        r"\bd4rl\b", r"\bminari\b", r"farama-foundation",
    ],
    "rsl_rl / legged_gym": [
        r"\brsl_rl\b", r"\blegged_gym\b", r"\bunitree_rl\b", r"\blfmc_gym\b",
    ],
    "AutoGen / LangGraph": [
        r"\bautogen\b", r"\blanggraph\b", r"\bcrewai\b", r"\bvoyager\b", r"\bmulti[- ]?agent framework\b",
    ],
    "ROS / Simulation Stack": [
        r"\bros2?\b", r"\bgazebo\b", r"\bpybullet\b", r"\bgenesis\b", r"\bdigital twin\b", r"\burdf\b",
    ],
}

TAG_RULES: dict[str, list[str]] = {
    "VLA": [r"\bvla\b", r"\bvision[- ]language[- ]action\b"],
    "Diffusion": [r"\bdiffusion\b"],
    "Flow Matching": [r"\bflow matching\b", r"\brectified flow\b"],
    "IMLE": [r"\bimle\b", r"\bimplicit maximum likelihood\b"],
    "RL": [r"\breinforcement learning\b", r"\bppo\b", r"\bgrpo\b", r"\bsac\b", r"\brlhf\b"],
    "Imitation": [r"\bimitation learning\b", r"\bbehavior cloning\b", r"\bbehaviour cloning\b"],
    "Sim2Real": [r"\bsim[- ]?to[- ]?real\b", r"\bsim2real\b", r"\bdomain randomi[zs]ation\b"],
    "Humanoid": [r"\bhumanoid\b", r"\bbipedal\b"],
    "Bimanual": [r"\bbimanual\b", r"\bdual[- ]arm\b"],
    "Dexterous": [r"\bdexterous\b", r"\bmulti[- ]finger\b"],
    "Tactile": [r"\btactile\b", r"\bforce[- ]torque\b"],
    "Mobile": [r"\bmobile manip", r"\bquadruped\b", r"\blegged\b"],
    "World Model": [r"\bworld model\b"],
    "VLM": [r"\bvlm\b", r"\bvision[- ]language model\b"],
    "RDT / X-VLA": [r"\brdt[- ]?1b\b", r"\brobotics diffusion transformer\b", r"\bx-?vla\b"],
    "OpenVLA / pi0": [r"\bopenvla\b", r"\bpi0(?:\.5)?\b", r"\bπ_?0(?:\.5)?\b", r"\bopenpi\b", r"\bgr00t\b"],
    "3DGS": [r"\b3dgs\b", r"\bgaussian splatting\b"],
    "Point Cloud": [r"\bpoint cloud\b"],
    "MPC": [r"\bmodel predictive control\b", r"\bmpc\b"],
    "Isaac Lab": [r"\bisaac\s?(?:lab|sim|gym)\b"],
    "MuJoCo": [r"\bmujoco\b", r"\bdm_control\b", r"\bmjx\b"],
    "LeRobot": [r"\blerobot\b"],
    "Teleop": [r"\bteleoperat", r"\bhuman video\b", r"\begocentric\b"],
    "Dataset": [r"\bdataset\b", r"\bcross[- ]embodiment\b", r"\bopen[- ]x\b", r"\bdroid\b"],
    "Checkpoints": [r"\bcheckpoint", r"\bpretrained weights?\b", r"\bmodel weights?\b", r"\breleas(?:e|ing) weights?\b"],
    "Reproduction": [r"\breproduc", r"\bofficial implementation\b", r"\breference implementation\b"],
    "Benchmark": [r"\bbenchmark\b", r"\blibero\b", r"\brobocasa\b", r"\bcalvin\b"],
    "Vision Robotics": [r"\brgb[- ]?d\b", r"\bvisual servoing\b", r"\b3d perception\b"],
    "Offline RL": [
        r"\boffline rl\b", r"\boffline reinforcement\b", r"\bcql\b", r"\bconservative q[- ]learning\b",
        r"\biql\b", r"\bimplicit q[- ]learning\b", r"\bidql\b", r"\bdiffusion[- ]ql\b",
        r"\bflow q[- ]learning\b", r"\bfql\b", r"\bq[- ]chunking\b", r"\bdecoupled q[- ]chunking\b",
        r"\bconrft\b", r"\bhil[- ]serl\b", r"\brlpd\b", r"\brecap\b",
        r"\bdecision transformer\b", r"\btd3\+bc\b", r"\bcal[- ]ql\b", r"\bawac\b",
        r"\bd4rl\b", r"\bd3rlpy\b", r"\boffline[- ]to[- ]online\b",
    ],
    "Book / Textbook": [
        r"\btextbook\b", r"\bthis book\b", r"\bfirst principles\b",
        r"\bprinciples of diffusion models\b", r"\bmodern robotics\b", r"\brobotic manipulation\b",
        r"\bunderactuated robotics\b", r"\breinforcement learning:\s*an introduction\b",
        r"\breinforcement learning:\s*theory and algorithms\b", r"\bunderstanding deep learning\b",
        r"\balgorithms for reinforcement learning\b", r"\brobot learning:\s*a tutorial\b",
        r"\bagentic large language models\b", r"\bformal algorithms for transformers\b",
    ],
    "Piper": [
        r"\bpiper\b", r"\blerobot_robot_piper\b", r"\blerobot_piper3\b", r"\bpistar\b",
    ],
    "Agentic AI": [
        r"\bagentic\b", r"\bai agents?\b", r"\bautonomous agents?\b", r"\bmulti[- ]?agent\b",
        r"\btool[- ]use\b", r"\bfunction calling\b", r"\breflexion\b", r"\bautogen\b", r"\blanggraph\b",
    ],
    "Embodied Agent": [
        r"\bembodied agent\b", r"\brobot(?:ic)? agent\b", r"\bagentic robotics\b",
        r"\bcode as polic", r"\bsaycan\b", r"\bvoxposer\b", r"\btidybot\b", r"\binner monologue\b", r"\bvoyager\b",
    ],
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
    r"\brdt[- ]?1b\b", r"\bx-?vla\b", r"\bopenpi\b", r"\bpi0\b", r"\bπ_?0\b", r"\bgr00t\b",
    r"\bwhole[- ]body\b", r"\bteleoperat", r"\brobobrain\b", r"\bemu3\b",
    r"\bembodied agent\b", r"\brobot(?:ic)? agent\b", r"\bagentic robotics\b",
    r"\bcode as polic", r"\bsaycan\b", r"\bvoxposer\b", r"\btidybot\b", r"\binner monologue\b",
]

REGIONAL_LAB_RULES: list[tuple[str, str, list[str]]] = [
    # China Research
    ("China Research", "Tsinghua", [r"\btsinghua\b", r"\bthu-ml\b", r"\bthu-air\b", r"\brdt-1b\b"]),
    ("China Research", "Shanghai AI Lab", [r"\bshanghai ai lab", r"\bopen ?drivelab\b", r"\binternrobotics\b", r"\bpjlab\b", r"\bsage-physicalai\b", r"\bf1-vla\b", r"\bvlac\b"]),
    ("China Research", "BAAI", [r"\bbaai\b", r"\bbeijing academy of artificial intelligence\b", r"\brobobrain\b", r"\bflagopen\b", r"\bbaaivision\b", r"\bemu3(?:\.5)?\b"]),
    ("China Research", "Xiaomi", [r"\bxiaomi[- ]robotics\b", r"\bxiaomi\b(?=.*(?:robot|embodied|cyberdog|cyberone|manipulation|visuomotor|humanoid))", r"\bcyberdog\b", r"\bcyberone\b"]),
    ("China Research", "Unitree", [r"\bunitree\b", r"\bunitreerobotics\b", r"\bunitree g1\b", r"\bunitree h1\b", r"\bunitree go2\b"]),
    ("China Research", "Other China Labs", [r"\bpeking university\b", r"\bzhejiang university\b", r"\bshanghai jiao tong\b", r"\bcuhk\b", r"\bhkust\b", r"\bchinese academy of sciences\b", r"\bagibot\b"]),
    # USA Research
    ("USA Research", "Google DeepMind", [r"\bgoogle deepmind\b", r"\bdeepmind\b", r"\bgemini robotics\b", r"\bdm_control\b", r"\brt-2\b", r"\baloha unleashed\b"]),
    ("USA Research", "NVIDIA", [r"\bnvidia\b", r"\bisaac ?lab\b", r"\bisaac-sim\b", r"\bgr00t\b", r"\bnvidia/cosmos\b"]),
    ("USA Research", "Physical Intelligence", [r"\bphysical intelligence\b", r"\bopenpi\b", r"\bπ_?0(?:\.5)?\b", r"\bpi0(?:\.5)?\b"]),
    ("USA Research", "Stanford", [r"\bstanford\b", r"\breal-stanford\b", r"\baloha\b", r"\bdroid\b"]),
    ("USA Research", "Other US Labs", [r"\buc berkeley\b", r"\bberkeley\b", r"\bmassachusetts institute of technology\b", r"\bmit csail\b", r"\bcarnegie mellon\b", r"\bopenvla\b", r"\bocto\b"]),
    # Europe Research
    ("Europe Research", "ETH Zurich", [r"\beth zurich\b", r"\bleggedrobotics\b", r"\brsl_rl\b", r"\banymal\b"]),
    ("Europe Research", "TU Munich", [r"\btu munich\b", r"\btechnical university of munich\b", r"\bpianomime\b", r"\bmirmi\b"]),
    ("Europe Research", "Oxford", [r"\buniversity of oxford\b", r"\boxford robotics institute\b", r"\bori-arg\b", r"\bori-drs\b", r"\blfmc_gym\b"]),
    ("Europe Research", "Other Europe Labs", [r"\bepfl\b", r"\bimperial college\b", r"\buniversity of cambridge\b", r"\bmax planck\b", r"\binria\b", r"\btu delft\b", r"\biit\b", r"\buniversity of zurich\b", r"\btu darmstadt\b", r"\buniversity of freiburg\b"]),
]

COUNTRY_TO_REGION: dict[str, str] = {
    "CN": "China Research",
    "HK": "China Research",
    "US": "USA Research",
    "CH": "Europe Research",
    "DE": "Europe Research",
    "GB": "Europe Research",
    "UK": "Europe Research",
    "FR": "Europe Research",
    "NL": "Europe Research",
    "IT": "Europe Research",
    "SE": "Europe Research",
    "AT": "Europe Research",
    "BE": "Europe Research",
    "DK": "Europe Research",
    "ES": "Europe Research",
    "FI": "Europe Research",
    "NO": "Europe Research",
    "PL": "Europe Research",
    "PT": "Europe Research",
}


def detect_regions_and_labs(item: dict[str, Any], combined: str) -> tuple[list[str], list[str]]:
    """Detect global research regions (China/USA/Europe Research) and key lab attributions."""
    inst_text = " ".join(
        [
            combined,
            " ".join(item.get("institutions") or []),
            " ".join(item.get("authors") or []),
            str(item.get("url") or ""),
            str(item.get("code") or ""),
            str(item.get("project") or ""),
        ]
    )
    regions: list[str] = []
    labs: list[str] = []

    for region, lab, pats in REGIONAL_LAB_RULES:
        if any(re.search(pat, inst_text, re.I) for pat in pats):
            if region not in regions:
                regions.append(region)
            if lab not in labs and not lab.startswith("Other "):
                labs.append(lab)

    for cc in item.get("countries") or []:
        mapped = COUNTRY_TO_REGION.get(str(cc).upper())
        if mapped and mapped not in regions:
            regions.append(mapped)

    return regions, labs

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
    r"\boffline rl\b", r"\boffline reinforcement\b", r"\bsafe rl\b", r"\bactor[- ]critic\b",
    r"\bpolicy gradient\b", r"\bq[- ]learning\b", r"\bq[- ]chunking\b", r"\bdqn\b",
    r"\bdreamer\b", r"\breward\b", r"\bpolicy optimization\b", r"\bmarl\b", r"\bmulti[- ]agent\b",
    r"\bconrft\b", r"\bhil[- ]serl\b", r"\brlpd\b", r"\bcal[- ]ql\b", r"\biql\b", r"\bcql\b",
]

AGENTIC_DOMAIN_PATTERNS: list[str] = [
    r"\bagentic\b", r"\bai agents?\b", r"\bautonomous agents?\b",
    r"\bembodied agents?\b", r"\brobot(?:ic)? agents?\b", r"\bmulti[- ]?agent\b",
    r"\bsaycan\b", r"\bvoxposer\b", r"\btidybot\b", r"\bvoyager\b", r"\breact\b",
    r"\binner monologue\b", r"\breflexion\b", r"\blanggraph\b", r"\bautogen\b",
    r"\bcode as polic", r"\btool[- ]use\b", r"\bfunction calling\b",
]


def detect_domains(item: dict[str, Any], combined: str, matched_tracks: list[str]) -> list[str]:
    """Assign top-level categories: Physical AI, AI and ML, Robotics, Reinforcement Learning, Agentic AI, Books."""
    cats = set(item.get("categories") or [])
    is_book = (item.get("kind") or "").lower() == "book"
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
    is_agentic = (
        "Agentic AI & Robotic Agents" in matched_tracks
        or any(re.search(pat, combined, re.I) for pat in AGENTIC_DOMAIN_PATTERNS)
    )

    domains: list[str] = []
    if is_physical_ai:
        domains.append("Physical AI")
    if is_ai_ml:
        domains.append("AI and ML")
    if is_robotics:
        domains.append("Robotics")
    if is_rl:
        domains.append("Reinforcement Learning")
    if is_agentic:
        domains.append("Agentic AI")
    if is_book:
        domains.append("Books")
    if not domains:
        domains.append("AI and ML")
    return domains


def detect_entity_type(
    item: dict[str, Any],
    title: str,
    combined: str,
    policies: list[str],
    frameworks: list[str],
) -> str:
    """Separate WHAT the artifact is (Framework/Tool vs Policy/Model vs Research Finding)."""
    kind = (item.get("kind") or "paper").lower()
    low_title = title.lower()
    if kind == "book":
        return "Research Finding"
    is_fw_title = any(
        re.search(pat, low_title, re.I)
        for pat in (
            r"\bframework\b", r"\bsimulator\b", r"\btoolkit\b", r"\blibrary\b", r"\bplatform\b",
            r"\bsdk\b", r"\bengine\b", r"\blerobot\b", r"\bisaac ?lab\b", r"\bmujoco\b",
            r"\bd3rlpy\b", r"\bd4rl\b", r"\bminari\b", r"\bautogen\b", r"\blanggraph\b",
            r"\bofflinerl-kit\b", r"\brsl_rl\b", r"\blegged_gym\b", r"\bopenpi\b",
            r"\bpistar\b", r"\bhil-serl\b", r"\bpiper",
        )
    )
    is_benchmark_or_finding = any(
        re.search(pat, low_title, re.I)
        for pat in (
            r"\bbenchmark\b", r"\bevaluat", r"\bsurvey\b", r"\bstudy\b", r"\banalysis\b",
            r"\bscaling law\b", r"\bunderstanding\b", r"\bfinding", r"\btowards\b",
            r"\bten years\b", r"\bempirical\b", r"\breworldbench\b", r"\blibero\b", r"\brobocasa\b", r"\bcalvin\b",
            r"\btutorial\b", r"\bfirst principles\b", r"\bprinciples of\b", r"\bintroduction to\b",
            r"\btextbook\b", r"\bfoundations and modern\b", r"\bformal algorithms\b",
        )
    )
    is_policy_title = any(
        re.search(pat, low_title, re.I)
        for pat in (
            r"\bpolic(?:y|ies)\b", r"\bvla\b", r"\btransformer\b", r"\bq-learning\b", r"\bq-chunking\b",
            r"\bppo\b", r"\bsac\b", r"\btd3\b", r"\bcal-ql\b", r"\bconrft\b", r"\bdiffusion\b",
            r"\bflow\b", r"\bimle\b", r"\bworld model\b", r"\breact\b", r"\bsaycan\b", r"\bvoxposer\b",
            r"\bopenpi\b", r"\bopenvla\b", r"\bpi0\b", r"\bπ0\b", r"\bgr00t\b", r"\brdt\b", r"\bx-vla\b",
            r"\bcontrol\b", r"\bplanner\b", r"\bagent(?:ic)?\b", r"\brlpd\b", r"\brecap\b",
        )
    )

    if kind == "repo":
        # Open-source policy release repos vs infrastructure/SDK frameworks
        if is_fw_title or (frameworks and not is_policy_title):
            return "Framework / Tool"
        if is_policy_title or policies:
            return "Policy / Model"
        return "Framework / Tool"

    if is_fw_title and not is_policy_title:
        return "Framework / Tool"
    if is_benchmark_or_finding and not is_policy_title:
        return "Research Finding"
    if is_policy_title or (policies and not is_benchmark_or_finding):
        return "Policy / Model"
    if frameworks and not policies:
        return "Framework / Tool"
    return "Research Finding"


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

    # 2. Methods + separated Policies & Frameworks
    method_scores: list[tuple[int, str]] = []
    for method, pats in METHODS.items():
        sc = _score_patterns(pats, title, body, extra)
        if sc > 0:
            method_scores.append((sc, method))
    method_scores.sort(key=lambda x: (-x[0], x[1]))
    methods = [m for _, m in method_scores[:4]]

    policy_scores: list[tuple[int, str]] = []
    for pname, pats in POLICY_RULES.items():
        sc = _score_patterns(pats, title, body, extra)
        if sc > 0:
            policy_scores.append((sc, pname))
    policy_scores.sort(key=lambda x: (-x[0], x[1]))
    policies = [p for _, p in policy_scores[:4]]

    fw_scores: list[tuple[int, str]] = []
    for fname, pats in FRAMEWORK_RULES.items():
        sc = _score_patterns(pats, title, body, extra)
        if sc > 0:
            fw_scores.append((sc, fname))
    fw_scores.sort(key=lambda x: (-x[0], x[1]))
    frameworks = [f for _, f in fw_scores[:4]]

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
        if kw_hits >= 1:
            matched_tracks.append(tr_name)
    if not matched_tracks:
        for tr in tracks_cfg:
            if bool(item_cats & set(tr.get("categories", []))):
                matched_tracks.append(tr["name"])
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
    regions, labs = detect_regions_and_labs(item, combined)

    item["areas"] = selected_areas
    item["topics"] = selected_topics
    item["methods"] = methods
    item["policies"] = policies
    item["frameworks"] = frameworks
    item["entity_type"] = detect_entity_type(item, title, combined, policies, frameworks)
    item["tags"] = tags
    item["tracks"] = matched_tracks
    item["domains"] = detect_domains(item, combined, matched_tracks)
    if regions:
        item["regions"] = regions
    else:
        item.pop("regions", None)
    if labs:
        item["labs"] = labs
    else:
        item.pop("labs", None)
    if venue:
        item["venue"] = venue
    return item
