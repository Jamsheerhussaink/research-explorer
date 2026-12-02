#!/usr/bin/env python3
"""Bundle site templates and synced JSON data into a self-contained static build in dist/."""

from __future__ import annotations

import json
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE_DIR = ROOT / "site"
DATA_DIR = ROOT / "data"
DIST_DIR = ROOT / "dist"


def safe_json_for_html(obj: object) -> str:
    """Serialize JSON safely for inline <script type="application/json"> embedding."""
    raw = json.dumps(obj, ensure_ascii=False, separators=(",", ":"))
    return raw.replace("</", "<\\/")


def main() -> None:
    template_path = SITE_DIR / "template.html"
    styles_path = SITE_DIR / "styles.css"
    app_js_path = SITE_DIR / "app.js"
    items_path = DATA_DIR / "items.json"
    meta_path = DATA_DIR / "meta.json"

    items = json.loads(items_path.read_text(encoding="utf-8")) if items_path.exists() else []
    meta = json.loads(meta_path.read_text(encoding="utf-8")) if meta_path.exists() else {}

    template = template_path.read_text(encoding="utf-8")
    styles = styles_path.read_text(encoding="utf-8")
    app_js = app_js_path.read_text(encoding="utf-8")

    payload = {
        "meta": meta,
        "items": items,
    }

    site_title = meta.get("site", {}).get("title") or "Research Radar"
    html_out = (
        template.replace("{{SITE_TITLE}}", site_title)
        .replace("{{INLINE_CSS}}", styles)
        .replace("{{INLINE_DATA}}", safe_json_for_html(payload))
        .replace("{{INLINE_JS}}", app_js)
    )

    DIST_DIR.mkdir(parents=True, exist_ok=True)
    (DIST_DIR / "index.html").write_text(html_out, encoding="utf-8")
    (DIST_DIR / ".nojekyll").write_text("", encoding="utf-8")

    dist_data = DIST_DIR / "data"
    dist_data.mkdir(parents=True, exist_ok=True)
    if items_path.exists():
        shutil.copy2(items_path, dist_data / "items.json")
    if meta_path.exists():
        shutil.copy2(meta_path, dist_data / "meta.json")

    size_kb = (DIST_DIR / "index.html").stat().st_size / 1024.0
    print(f"Built {DIST_DIR / 'index.html'} ({size_kb:.1f} KB, {len(items)} items)")


if __name__ == "__main__":
    main()
