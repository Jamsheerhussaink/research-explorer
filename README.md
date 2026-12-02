# Physical AI Research Intelligence

Minimal, calm, professional English-language research library and learning workspace (**Research library · Global coverage**) for tracking Physical AI, Robotics, Reinforcement Learning, VLA & Foundation Models (RDT, X-VLA, OpenVLA, π0), Simulation & Sim-to-Real, and Research Implementations across China, USA, and Europe.

## Features

- **Clean Professional Light & Dark UI (React + TypeScript + Tailwind + shadcn/ui)**: Built in `web/` with Radix UI + shadcn/ui primitives, calm Slate & Cobalt tones across Light and Dark modes, structured Chart.js analytics, and an interactive `Area × Method` matrix.
- **Automated Multi-Source Sync** (`scripts/sync.py`, zero pip dependencies):
  - **arXiv RSS** (`cs.RO`, `cs.LG`, `cs.CV`, `cs.AI`, `cs.SY`) filtered by configurable research tracks
  - **Hugging Face Daily Papers** (upvotes, project pages, linked GitHub repos)
  - **OpenAlex** (recent conference & robotics/ML works with venue/citation metadata)
  - **GitHub Search** (newly active robotics & AI repositories)
  - **Manual Entries** (`data/manual_items.json` + in-app `+ Add` modal)
- **Learning & Study Workspace**:
  - Reading status (`Inbox`, `To Read`, `Reading`, `Read`, `Implemented`), `"New"` highlights, and priority stars (`★`)
  - Inline study & research notes auto-saved per paper
  - Custom collections, one-click BibTeX copy, JSON export, and Markdown Study Digest (`study_digest.md`) export
- **Typo-Tolerant Search & Cross-Filtering**:
  - 3-box `AND`/`OR` fuzzy search with `<mark>` match highlights
  - Dynamic recalculating tag cloud, faceted dropdowns, URL query sync, and click-to-filter charts/heatmap

## Local Usage

Requirements: Python 3.12+ and Node.js 20+.

```bash
# 1. Install React/shadcn frontend dependencies (first time only)
npm --prefix web install

# 2. Fetch fresh papers and repositories, classify, and store JSON
python3 scripts/sync.py

# 3. Build React + shadcn/ui static bundle -> dist/
python3 scripts/build.py

# 4. Preview locally
python3 -m http.server -d dist 8080
```

For hot-reloading UI development inside `web/`, run `npm --prefix web run dev` after running `python3 scripts/build.py` once (so `web/public/data/` is populated).

## Adding Manual Items (Blogs, Videos, Papers, Docs)

Via CLI:

```bash
python3 scripts/add_item.py \
  --kind blog \
  --title "Physical Intelligence pi0 Notes" \
  --url "https://www.physicalintelligence.company/blog/pi0" \
  --tags "VLA,Flow Matching" \
  --rebuild
```

Or click **`+ Add`** in the website topbar to add an item immediately and copy its JSON snippet into `data/manual_items.json`.

## Customizing Research Tracks

Edit `config/tracks.json` to add arXiv categories, keyword tracks, OpenAlex queries, or GitHub searches, then re-run `python3 scripts/sync.py && python3 scripts/build.py`.

## Deploying to GitHub Pages (Daily Auto-Update)

1. Push this directory as a new GitHub repository (with `main` as the default branch).
2. In GitHub **Settings → Pages → Build and deployment**, select **GitHub Actions** as the source.
3. `.github/workflows/update.yml` automatically syncs new items every day at `06:00 UTC` (or whenever you trigger **Run workflow** manually) and publishes `dist/` to `https://<your-username>.github.io/<repo-name>/`.
