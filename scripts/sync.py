#!/usr/bin/env python3
"""Fetch new papers, repositories, and manual resources, deduplicate, classify, and store JSON."""

from __future__ import annotations

import argparse
import email.utils
import hashlib
import html
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

from taxonomy import classify_item, kw_matches  # noqa: E402

CONFIG_PATH = ROOT / "config" / "tracks.json"
DATA_DIR = ROOT / "data"
ITEMS_PATH = DATA_DIR / "items.json"
META_PATH = DATA_DIR / "meta.json"
MANUAL_PATH = DATA_DIR / "manual_items.json"

UA = "PhysicalAIResearchIntelligence/1.0 (https://github.com/Jamsheerhussaink/research-explorer)"

NON_ENGLISH_SCRIPT_RE = re.compile(
    r"[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af\u0400-\u04ff\u0600-\u06ff\u0e00-\u0e7f\u0900-\u097f]"
)


def is_english_text(*texts: str) -> bool:
    """Reject strings containing non-English scripts (CJK, Cyrillic, Arabic, etc.) so UI & items stay 100% English."""
    combined = " ".join(t for t in texts if t)
    return not bool(NON_ENGLISH_SCRIPT_RE.search(combined))


def is_english_item(item: dict[str, Any]) -> bool:
    lang = (item.get("language") or "").strip().lower()
    # In GitHub items, `language` holds the programming language (e.g., Python/C++), so only check natural language when source == openalex
    if item.get("source") == "openalex" and lang and lang != "en":
        return False
    return is_english_text(
        str(item.get("title") or ""),
        str(item.get("abstract") or item.get("summary") or ""),
        str(item.get("venue") or ""),
        " ".join(str(k) for k in (item.get("keywords") or [])),
    )


def http_get(url: str, timeout: int = 20) -> bytes:
    headers = {"User-Agent": UA, "Accept": "*/*"}
    gh_token = os.environ.get("GITHUB_TOKEN", "").strip()
    if gh_token and "api.github.com" in url:
        headers["Authorization"] = f"Bearer {gh_token}"
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()


def norm_title(title: str) -> str:
    return re.sub(r"[^a-z0-9]+", "", (title or "").lower())


def clean_text(raw: str) -> str:
    text = html.unescape(raw or "")
    text = re.sub(r"<[^>]+>", " ", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def parse_date(raw: str, clamp_today: bool = True) -> str:
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    if not raw:
        return today
    s = raw.strip()
    out = today
    if re.match(r"^\d{4}-\d{2}-\d{2}", s):
        out = s[:10]
    else:
        try:
            dt = email.utils.parsedate_to_datetime(s)
            out = dt.strftime("%Y-%m-%d")
        except Exception:
            out = today
    if clamp_today and out > today:
        return today
    return out


def make_stable_id(item: dict[str, Any]) -> str:
    if item.get("arxiv_id"):
        return f"arxiv:{item['arxiv_id']}"
    if item.get("kind") == "repo" and item.get("code"):
        slug = item["code"].replace("https://github.com/", "").strip("/")
        return f"repo:{slug.lower()}"
    if item.get("url"):
        digest = hashlib.sha1(item["url"].encode("utf-8")).hexdigest()[:12]
        return f"{item.get('source', 'item')}:{digest}"
    digest = hashlib.sha1(norm_title(item.get("title", "")).encode("utf-8")).hexdigest()[:12]
    return f"item:{digest}"


def matches_any_track(text: str, tracks: list[dict[str, Any]]) -> bool:
    for tr in tracks:
        for kw in tr.get("keywords", []):
            if kw_matches(kw, text):
                return True
    return False


def fetch_arxiv_rss(cfg: dict[str, Any], tracks: list[dict[str, Any]], include_unmatched: bool = False) -> list[dict[str, Any]]:
    src = cfg.get("sources", {}).get("arxiv_rss", {})
    if not src.get("enabled", True):
        return []
    categories = src.get("categories", ["cs.RO"])
    max_per_cat = int(src.get("max_per_category", 150))
    results: list[dict[str, Any]] = []

    ns = {
        "dc": "http://purl.org/dc/elements/1.1/",
        "arxiv": "http://arxiv.org/schemas/atom",
    }

    for cat in categories:
        url = f"https://rss.arxiv.org/rss/{urllib.parse.quote(cat)}"
        try:
            raw = http_get(url, timeout=25)
            root = ET.fromstring(raw)
        except Exception as exc:
            print(f"[warn] arXiv RSS {cat} failed: {exc}", file=sys.stderr)
            continue

        count = 0
        for elem in root.findall(".//item"):
            announce = (elem.findtext("arxiv:announce_type", default="", namespaces=ns) or "").strip().lower()
            if announce == "replace":
                continue

            title = clean_text(elem.findtext("title", default=""))
            link = (elem.findtext("link", default="") or "").strip()
            desc = elem.findtext("description", default="") or ""
            pub = parse_date(elem.findtext("pubDate", default=""))
            item_cats = [clean_text(c.text or "") for c in elem.findall("category") if c.text]
            if cat not in item_cats:
                item_cats.insert(0, cat)

            creators = [clean_text(c.text or "") for c in elem.findall("dc:creator", ns) if c.text]
            # dc:creator sometimes contains comma-separated names
            authors: list[str] = []
            for cr in creators:
                for part in re.split(r",\s*(?![^()]*\))", cr):
                    part = part.strip()
                    if part and part not in authors:
                        authors.append(part)

            arxiv_id = ""
            m_id = re.search(r"(\d{4}\.\d{4,5})", link) or re.search(r"arXiv:(\d{4}\.\d{4,5})", desc)
            if m_id:
                arxiv_id = m_id.group(1)

            abstract = clean_text(re.sub(r"^arXiv:\S+\s+Announce Type:\s*\S+\s*Abstract:\s*", "", desc, flags=re.I))
            text_blob = f"{title}\n{abstract}"
            if not is_english_text(title, abstract):
                continue

            # Keep cs.RO papers matching robotics keywords (or when include_unmatched);
            # filter broader categories (cs.LG, cs.CV, cs.AI, cs.SY) strictly by track keywords.
            if not include_unmatched and not matches_any_track(text_blob, tracks):
                continue

            results.append({
                "kind": "paper",
                "title": title,
                "authors": authors,
                "abstract": abstract,
                "published": pub,
                "updated": pub,
                "source": "arxiv",
                "sources": ["arXiv"],
                "arxiv_id": arxiv_id,
                "url": link or (f"https://arxiv.org/abs/{arxiv_id}" if arxiv_id else ""),
                "pdf": f"https://arxiv.org/pdf/{arxiv_id}" if arxiv_id else "",
                "categories": item_cats,
                "announce_type": announce or "new",
            })
            count += 1
            if count >= max_per_cat:
                break
    return results


def _parse_hf_entries(data: list[dict[str, Any]]) -> list[dict[str, Any]]:
    results: list[dict[str, Any]] = []
    for entry in data:
        paper = entry.get("paper") or {}
        arxiv_id = str(paper.get("id") or "").strip()
        title = clean_text(paper.get("title") or entry.get("title") or "")
        summary = clean_text(paper.get("summary") or entry.get("summary") or "")
        if not title or not is_english_text(title, summary):
            continue
        authors = [a.get("name", "").strip() for a in (paper.get("authors") or []) if a.get("name")]
        pub = parse_date(paper.get("submittedOnDailyAt") or paper.get("publishedAt") or entry.get("publishedAt") or "")
        upvotes = int(paper.get("upvotes") or 0)
        code = (paper.get("githubRepo") or "").strip()
        project = (paper.get("projectPage") or "").strip()
        hf_url = f"https://huggingface.co/papers/{arxiv_id}" if arxiv_id else ""

        results.append({
            "kind": "paper",
            "title": title,
            "authors": authors,
            "abstract": summary,
            "published": pub,
            "updated": pub,
            "source": "hf_daily",
            "sources": ["HF Daily"] + (["arXiv"] if re.match(r"^\d{4}\.\d{4,5}$", arxiv_id) else []),
            "arxiv_id": arxiv_id if re.match(r"^\d{4}\.\d{4,5}$", arxiv_id) else "",
            "url": f"https://arxiv.org/abs/{arxiv_id}" if re.match(r"^\d{4}\.\d{4,5}$", arxiv_id) else hf_url,
            "pdf": f"https://arxiv.org/pdf/{arxiv_id}" if re.match(r"^\d{4}\.\d{4,5}$", arxiv_id) else "",
            "hf_url": hf_url,
            "project": project,
            "code": code,
            "upvotes": upvotes,
            "stars": int(paper.get("githubStars") or 0),
            "categories": [],
        })
    return results


def fetch_hf_daily(cfg: dict[str, Any]) -> list[dict[str, Any]]:
    src = cfg.get("sources", {}).get("huggingface_daily", {})
    if not src.get("enabled", True):
        return []
    limit = int(src.get("limit", 60))
    now = datetime.now(timezone.utc)
    cur_month = now.strftime("%Y-%m")
    prev_year, prev_m = (now.year - 1, 12) if now.month == 1 else (now.year, now.month - 1)
    prev_month = f"{prev_year:04d}-{prev_m:02d}"

    urls = [
        f"https://huggingface.co/api/daily_papers?limit={limit}",
        f"https://huggingface.co/api/daily_papers?month={cur_month}&limit=40",
        f"https://huggingface.co/api/daily_papers?month={prev_month}&limit=40",
    ]
    results: list[dict[str, Any]] = []
    for url in urls:
        try:
            data = json.loads(http_get(url, timeout=20))
            if isinstance(data, list):
                results.extend(_parse_hf_entries(data))
        except Exception as exc:
            print(f"[warn] HuggingFace Daily Papers ({url}) failed: {exc}", file=sys.stderr)

    for aid in src.get("featured_arxiv_ids") or []:
        url = f"https://huggingface.co/api/papers/{urllib.parse.quote(str(aid).strip())}"
        try:
            paper = json.loads(http_get(url, timeout=15))
            if isinstance(paper, dict) and paper.get("title"):
                results.extend(_parse_hf_entries([{"paper": paper}]))
        except Exception as exc:
            print(f"[warn] HuggingFace featured paper {aid} failed: {exc}", file=sys.stderr)
    return results


def _reconstruct_abstract(inv: dict[str, list[int]] | None) -> str:
    if not inv:
        return ""
    words: list[tuple[int, str]] = []
    for word, positions in inv.items():
        for pos in positions:
            words.append((pos, word))
    words.sort(key=lambda x: x[0])
    return clean_text(" ".join(w for _, w in words))


def _parse_openalex_works(works: list[dict[str, Any]], tracks: list[dict[str, Any]]) -> list[dict[str, Any]]:
    results: list[dict[str, Any]] = []
    for w in works:
        lang = (w.get("language") or "").strip().lower()
        if lang and lang != "en":
            continue
        title = clean_text(w.get("title") or w.get("display_name") or "")
        if not title:
            continue
        abstract = _reconstruct_abstract(w.get("abstract_inverted_index"))
        if not is_english_text(title, abstract):
            continue
        low_oa = f"{title} {abstract}".lower()
        if any(bad in low_oa for bad in ("mpox", "rapid diagnostic test", "smartphone selection", "clinical assay", "topsis")):
            continue
        authors = [
            (au.get("author") or {}).get("display_name", "").strip()
            for au in (w.get("authorships") or [])
            if (au.get("author") or {}).get("display_name")
        ]
        institutions: list[str] = []
        countries: list[str] = []
        for au in (w.get("authorships") or []):
            for inst in (au.get("institutions") or []):
                name = (inst.get("display_name") or "").strip()
                cc = (inst.get("country_code") or "").strip().upper()
                if name and name not in institutions and is_english_text(name):
                    institutions.append(name)
                if cc and cc not in countries:
                    countries.append(cc)

        if not matches_any_track(f"{title}\n{abstract}\n{' '.join(institutions)}", tracks):
            continue
        pub = parse_date(w.get("publication_date") or "")
        prim = w.get("primary_location") or {}
        src_info = prim.get("source") or {}
        venue = (src_info.get("display_name") or "").strip()
        if venue.lower() in ("arxiv (cornell university)", "arxiv") or not is_english_text(venue):
            venue = ""
        landing = prim.get("landing_page_url") or (w.get("open_access") or {}).get("oa_url") or w.get("id") or ""
        pdf = prim.get("pdf_url") or (w.get("best_oa_location") or {}).get("pdf_url") or ""

        arxiv_id = ""
        for cand in (landing, pdf, w.get("doi") or ""):
            m = re.search(r"(\d{4}\.\d{4,5})", str(cand))
            if m:
                arxiv_id = m.group(1)
                break

        keywords = [kw.get("display_name", "") for kw in (w.get("keywords") or []) if kw.get("display_name") and is_english_text(kw.get("display_name", ""))]
        results.append({
            "kind": "paper",
            "title": title,
            "authors": authors,
            "institutions": institutions[:8],
            "countries": countries[:5],
            "abstract": abstract,
            "published": pub,
            "updated": pub,
            "source": "openalex",
            "sources": ["Conference / Index"] + (["arXiv"] if arxiv_id else []),
            "arxiv_id": arxiv_id,
            "url": f"https://arxiv.org/abs/{arxiv_id}" if arxiv_id else landing,
            "pdf": pdf or (f"https://arxiv.org/pdf/{arxiv_id}" if arxiv_id else ""),
            "venue": venue,
            "language": lang or "en",
            "citations": int(w.get("cited_by_count") or 0),
            "keywords": keywords[:8],
            "categories": [],
        })
    return results


def fetch_openalex(cfg: dict[str, Any], tracks: list[dict[str, Any]]) -> list[dict[str, Any]]:
    src = cfg.get("sources", {}).get("openalex", {})
    if not src.get("enabled", True):
        return []
    per_query = int(src.get("per_query", 25))
    from_date = src.get("from_date", "2025-01-01")
    to_date = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    queries = src.get("queries") or []
    lab_queries = src.get("lab_queries") or []
    all_time_queries = src.get("all_time_queries") or []
    results: list[dict[str, Any]] = []

    query_specs = [
        (q, f"title_and_abstract.search:{q},from_publication_date:{from_date},to_publication_date:{to_date},language:en,has_abstract:true", "publication_date:desc", per_query)
        for q in queries
    ] + [
        (q, f"default.search:{q},from_publication_date:{from_date},to_publication_date:{to_date},language:en,has_abstract:true", "publication_date:desc", 15)
        for q in lab_queries
    ] + [
        (q, f"title_and_abstract.search:{q},to_publication_date:{to_date},language:en,has_abstract:true", "cited_by_count:desc", 10)
        for q in all_time_queries
    ]

    for q, flt, sort_by, count in query_specs:
        params = urllib.parse.urlencode({
            "filter": flt,
            "sort": sort_by,
            "per-page": count,
        })
        url = f"https://api.openalex.org/works?{params}"
        try:
            payload = json.loads(http_get(url, timeout=20))
            results.extend(_parse_openalex_works(payload.get("results") or [], tracks))
        except Exception as exc:
            print(f"[warn] OpenAlex query '{q}' failed: {exc}", file=sys.stderr)
            if "429" in str(exc):
                print("[warn] OpenAlex quota reached; stopping remaining OpenAlex queries gracefully.", file=sys.stderr)
                break
        time.sleep(0.35)
    return results


def _repo_to_item(repo: dict[str, Any]) -> dict[str, Any]:
    full_name = repo.get("full_name") or ""
    html_url = repo.get("html_url") or ""
    desc = clean_text(repo.get("description") or "")
    pushed = parse_date(repo.get("pushed_at") or repo.get("created_at") or "")
    homepage = (repo.get("homepage") or "").strip()
    topics = [t for t in (repo.get("topics") or []) if isinstance(t, str) and is_english_text(t)]
    owner = (repo.get("owner") or {}).get("login") or ""
    lang = repo.get("language") or ""
    stars = int(repo.get("stargazers_count") or 0)

    return {
        "kind": "repo",
        "title": full_name,
        "authors": [owner] if owner else [],
        "abstract": desc or f"Open-source robotics & Physical AI implementation ({full_name}).",
        "published": pushed,
        "updated": pushed,
        "source": "github",
        "sources": ["GitHub"],
        "url": html_url,
        "code": html_url,
        "project": homepage if homepage.startswith("http") else "",
        "stars": stars,
        "language": lang,
        "keywords": topics,
        "categories": [lang] if lang else [],
    }


def fetch_github(cfg: dict[str, Any]) -> list[dict[str, Any]]:
    src = cfg.get("sources", {}).get("github", {})
    if not src.get("enabled", True):
        return []
    per_query = int(src.get("per_query", 12))
    queries = src.get("queries") or []
    featured_repos = src.get("featured_repos") or []
    results: list[dict[str, Any]] = []
    seen_slugs: set[str] = set()

    for slug in featured_repos:
        url = f"https://api.github.com/repos/{slug}"
        try:
            repo = json.loads(http_get(url, timeout=15))
            full_name = repo.get("full_name") or ""
            desc = clean_text(repo.get("description") or "")
            if full_name and is_english_text(full_name, desc):
                seen_slugs.add(full_name.lower())
                results.append(_repo_to_item(repo))
        except Exception as exc:
            print(f"[warn] GitHub featured repo '{slug}' failed: {exc}", file=sys.stderr)

    for q in queries:
        params = urllib.parse.urlencode({
            "q": q,
            "sort": "updated",
            "order": "desc",
            "per_page": per_query,
        })
        url = f"https://api.github.com/search/repositories?{params}"
        try:
            payload = json.loads(http_get(url, timeout=20))
        except Exception as exc:
            print(f"[warn] GitHub query '{q}' failed: {exc}", file=sys.stderr)
            continue

        for repo in payload.get("items") or []:
            full_name = repo.get("full_name") or ""
            desc = clean_text(repo.get("description") or "")
            if not full_name or full_name.lower() in seen_slugs or not is_english_text(full_name, desc):
                continue
            topics = [t for t in (repo.get("topics") or []) if isinstance(t, str)]
            if not matches_any_track(f"{full_name} {desc} {' '.join(topics)}", cfg.get("tracks", [])):
                continue
            seen_slugs.add(full_name.lower())
            results.append(_repo_to_item(repo))
    return results


def load_manual_items() -> list[dict[str, Any]]:
    if not MANUAL_PATH.exists():
        return []
    try:
        raw = json.loads(MANUAL_PATH.read_text(encoding="utf-8"))
    except Exception as exc:
        print(f"[warn] Could not parse manual_items.json: {exc}", file=sys.stderr)
        return []
    items: list[dict[str, Any]] = []
    for entry in raw:
        if not isinstance(entry, dict) or not entry.get("title"):
            continue
        item = dict(entry)
        item.setdefault("kind", "resource")
        item.setdefault("authors", [])
        item.setdefault("abstract", item.get("summary") or "")
        item.setdefault("published", datetime.now(timezone.utc).strftime("%Y-%m-%d"))
        item.setdefault("updated", item["published"])
        item["source"] = "manual"
        item["sources"] = list(dict.fromkeys((item.get("sources") or []) + ["Manual"]))
        items.append(item)
    return items


def merge_items(existing: list[dict[str, Any]], incoming: list[dict[str, Any]], tracks_cfg: list[dict[str, Any]]) -> list[dict[str, Any]]:
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    by_key: dict[str, dict[str, Any]] = {}
    title_index: dict[str, str] = {}

    def upsert(raw_item: dict[str, Any]) -> None:
        item = dict(raw_item)
        if not is_english_item(item):
            return
        item_id = item.get("id") or make_stable_id(item)
        item["id"] = item_id
        nt = norm_title(item.get("title", ""))

        target_key = None
        if item.get("arxiv_id"):
            arx_key = f"arxiv:{item['arxiv_id']}"
            if arx_key in by_key:
                target_key = arx_key
        if not target_key and item_id in by_key:
            target_key = item_id
        if not target_key and nt and nt in title_index:
            target_key = title_index[nt]

        if target_key and target_key in by_key:
            cur = by_key[target_key]
            # Prefer richer abstract & non-empty fields
            if len(item.get("abstract") or "") > len(cur.get("abstract") or ""):
                cur["abstract"] = item["abstract"]
            if len(item.get("authors") or []) > len(cur.get("authors") or []):
                cur["authors"] = item["authors"]
            for field in ("arxiv_id", "pdf", "project", "code", "hf_url", "venue", "language", "announce_type"):
                if item.get(field) and not cur.get(field):
                    cur[field] = item[field]
            for num_field in ("upvotes", "stars", "citations"):
                cur[num_field] = max(int(cur.get(num_field) or 0), int(item.get(num_field) or 0))
            cur["categories"] = list(dict.fromkeys((cur.get("categories") or []) + (item.get("categories") or [])))
            cur["keywords"] = list(dict.fromkeys((cur.get("keywords") or []) + (item.get("keywords") or [])))
            cur["sources"] = list(dict.fromkeys((cur.get("sources") or []) + (item.get("sources") or [])))
            cur["institutions"] = list(dict.fromkeys((cur.get("institutions") or []) + (item.get("institutions") or [])))
            cur["countries"] = list(dict.fromkeys((cur.get("countries") or []) + (item.get("countries") or [])))
            if item.get("published") and item["published"] > (cur.get("published") or ""):
                cur["updated"] = item["published"]
            if item.get("source") == "manual":
                cur["source"] = "manual"
                for ov in ("kind", "venue", "url", "pdf", "project", "code", "manual_tags"):
                    if item.get(ov):
                        cur[ov] = item[ov]
            by_key[target_key] = classify_item(cur, tracks_cfg)
        else:
            item.setdefault("added_at", today)
            item = classify_item(item, tracks_cfg)
            by_key[item_id] = item
            if nt:
                title_index[nt] = item_id

    for old in existing:
        upsert(old)
    for inc in incoming:
        upsert(inc)

    merged = list(by_key.values())
    merged.sort(
        key=lambda x: (
            x.get("published") or "",
            int(x.get("upvotes") or 0),
            int(x.get("stars") or 0),
            x.get("title") or "",
        ),
        reverse=True,
    )
    return merged


def main() -> None:
    parser = argparse.ArgumentParser(description="Sync papers, repos, and manual entries.")
    parser.add_argument("--offline", action="store_true", help="Re-classify existing + manual items without network calls.")
    parser.add_argument("--all-arxiv", action="store_true", help="Include arXiv RSS entries that do not match track keywords.")
    args = parser.parse_args()

    cfg = json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
    tracks_cfg = cfg.get("tracks", [])
    max_items = int(cfg.get("site", {}).get("max_items", 450))

    existing: list[dict[str, Any]] = []
    if ITEMS_PATH.exists():
        try:
            existing = json.loads(ITEMS_PATH.read_text(encoding="utf-8"))
        except Exception:
            existing = []

    incoming: list[dict[str, Any]] = []
    if not args.offline:
        print("Fetching Hugging Face Daily Papers...")
        incoming.extend(fetch_hf_daily(cfg))
        print("Fetching arXiv RSS feeds...")
        incoming.extend(fetch_arxiv_rss(cfg, tracks_cfg, include_unmatched=args.all_arxiv))
        print("Fetching OpenAlex conference & research works...")
        incoming.extend(fetch_openalex(cfg, tracks_cfg))
        print("Fetching GitHub repositories...")
        incoming.extend(fetch_github(cfg))

    incoming.extend(load_manual_items())

    merged = merge_items(existing, incoming, tracks_cfg)

    # Preserve Manual, HF Daily, GitHub, and Conference/Index landmarks; trim oldest bulk arXiv items if above max_items
    pinned = [
        x for x in merged
        if x.get("source") in ("manual", "hf_daily", "github", "openalex")
        or any(s in ("Manual", "HF Daily", "GitHub", "Conference / Index") for s in (x.get("sources") or []))
    ]
    pinned_ids = {x["id"] for x in pinned}
    other = [x for x in merged if x["id"] not in pinned_ids]
    if len(pinned) + len(other) > max_items:
        keep_n = max(0, max_items - len(pinned))
        merged = pinned + other[:keep_n]
        merged.sort(key=lambda x: (x.get("published") or "", int(x.get("upvotes") or 0)), reverse=True)

    DATA_DIR.mkdir(parents=True, exist_ok=True)
    ITEMS_PATH.write_text(json.dumps(merged, indent=2, ensure_ascii=False), encoding="utf-8")

    now_utc = datetime.now(timezone.utc)
    source_counts: dict[str, int] = {}
    kind_counts: dict[str, int] = {}
    for it in merged:
        for s in it.get("sources") or []:
            source_counts[s] = source_counts.get(s, 0) + 1
        k = it.get("kind", "paper")
        kind_counts[k] = kind_counts.get(k, 0) + 1

    meta = {
        "site": cfg.get("site", {}),
        "tracks": tracks_cfg,
        "default_collections": cfg.get("default_collections", []),
        "generated_at": now_utc.strftime("%Y-%m-%d %H:%M UTC"),
        "generated_date": now_utc.strftime("%Y-%m-%d"),
        "total_items": len(merged),
        "source_counts": source_counts,
        "kind_counts": kind_counts,
    }
    META_PATH.write_text(json.dumps(meta, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Synced {len(merged)} items -> {ITEMS_PATH}")


if __name__ == "__main__":
    main()
