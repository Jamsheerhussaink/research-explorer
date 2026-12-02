#!/usr/bin/env python3
"""Copy synced JSON data into web/public/data and build the React + shadcn/ui static site into dist/."""

from __future__ import annotations

import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
WEB_DIR = ROOT / "web"
PUBLIC_DATA_DIR = WEB_DIR / "public" / "data"
DIST_DIR = ROOT / "dist"


def main() -> None:
    npm_bin = shutil.which("npm")
    if not npm_bin:
        print("Error: 'npm' executable not found in PATH.", file=sys.stderr)
        sys.exit(1)

    PUBLIC_DATA_DIR.mkdir(parents=True, exist_ok=True)
    for filename in ("items.json", "meta.json"):
        src = DATA_DIR / filename
        if src.exists():
            shutil.copy2(src, PUBLIC_DATA_DIR / filename)

    if not (WEB_DIR / "node_modules").exists():
        print("Installing frontend dependencies in web/ ...")
        subprocess.run([npm_bin, "--prefix", str(WEB_DIR), "ci"], check=True)

    subprocess.run([npm_bin, "--prefix", str(WEB_DIR), "run", "build"], check=True)

    DIST_DIR.mkdir(parents=True, exist_ok=True)
    (DIST_DIR / ".nojekyll").write_text("", encoding="utf-8")

    # Ensure data files are also present directly in dist/data/
    dist_data = DIST_DIR / "data"
    dist_data.mkdir(parents=True, exist_ok=True)
    for filename in ("items.json", "meta.json"):
        src = DATA_DIR / filename
        if src.exists():
            shutil.copy2(src, dist_data / filename)

    index_path = DIST_DIR / "index.html"
    if index_path.exists():
        size_kb = index_path.stat().st_size / 1024
        print(f"Built {index_path} ({size_kb:.1f} KB)")
    else:
        print(f"Warning: {index_path} was not created.", file=sys.stderr)


if __name__ == "__main__":
    main()
