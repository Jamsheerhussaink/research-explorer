#!/usr/bin/env python3
"""Add a manual research item (paper, blog, video, repo, resource) to data/manual_items.json."""

from __future__ import annotations

import argparse
import hashlib
import json
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
MANUAL_PATH = ROOT / "data" / "manual_items.json"


def main() -> None:
    parser = argparse.ArgumentParser(description="Append a manual entry to data/manual_items.json.")
    parser.add_argument("--title", required=True, help="Title of the paper, blog, talk, or repo.")
    parser.add_argument("--url", required=True, help="Primary URL.")
    parser.add_argument(
        "--kind",
        default="resource",
        choices=["paper", "book", "repo", "blog", "video", "resource"],
        help="Content type.",
    )
    parser.add_argument("--summary", default="", help="Short summary or abstract.")
    parser.add_argument("--authors", default="", help="Comma-separated author names.")
    parser.add_argument("--tags", default="", help="Comma-separated manual tags.")
    parser.add_argument("--code", default="", help="Optional code/GitHub URL.")
    parser.add_argument("--project", default="", help="Optional project page URL.")
    parser.add_argument("--venue", default="", help="Optional venue or publisher (e.g., Physical Intelligence, CoRL 2026).")
    parser.add_argument("--date", default="", help="Publication date YYYY-MM-DD (defaults to today).")
    parser.add_argument("--track", default="", help="Optional fallback track name.")
    parser.add_argument("--rebuild", action="store_true", help="Re-run offline sync and build after adding.")
    args = parser.parse_args()

    existing: list[dict[str, Any]] = []
    if MANUAL_PATH.exists():
        existing = json.loads(MANUAL_PATH.read_text(encoding="utf-8"))

    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    pub_date = args.date or today
    digest = hashlib.sha1(args.url.encode("utf-8")).hexdigest()[:12]

    entry: dict[str, Any] = {
        "id": f"manual:{digest}",
        "kind": args.kind,
        "title": args.title.strip(),
        "authors": [a.strip() for a in args.authors.split(",") if a.strip()],
        "abstract": args.summary.strip(),
        "published": pub_date,
        "updated": pub_date,
        "url": args.url.strip(),
        "code": args.code.strip(),
        "project": args.project.strip(),
        "venue": args.venue.strip(),
        "manual_tags": [t.strip() for t in args.tags.split(",") if t.strip()],
        "track": args.track.strip(),
        "source": "manual",
        "sources": ["Manual"],
    }

    existing = [item for item in existing if item.get("id") != entry["id"]]
    existing.insert(0, entry)
    MANUAL_PATH.write_text(json.dumps(existing, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Saved manual entry '{entry['title']}' ({entry['id']}) -> {MANUAL_PATH}")

    if args.rebuild:
        subprocess.run([sys.executable, str(ROOT / "scripts" / "sync.py"), "--offline"], check=True)
        subprocess.run([sys.executable, str(ROOT / "scripts" / "build.py")], check=True)


if __name__ == "__main__":
    main()
