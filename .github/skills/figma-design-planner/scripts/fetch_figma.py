#!/usr/bin/env python3
"""
Fetch a Figma file (or a specific page / screen node) via the Figma API
and store the raw JSON in .figma-cache/.

Environment variables:
    FIGMA_TOKEN   – Figma Personal Access Token (required)
    FILE_KEY      – Figma file key from the URL  (required)
    PAGE          – Page name to keep (optional; keeps all pages if omitted)
    NODE_URL      – Full Figma node link, e.g.
                    https://www.figma.com/design/<key>/Name?node-id=123-456
                    When provided, only the sub-tree of that node is fetched
                    using the /files/:key/nodes endpoint.

Output:
    .figma-cache/<FILE_KEY>_<slug>.json
"""

import json
import os
import re
import sys
import time
from pathlib import Path
from typing import Any, Dict, Optional
from urllib.parse import urlencode, urlparse, parse_qs

import requests

# ── Config file loader ────────────────────────────────────────────────────────

def _load_config_file() -> None:
    """
    Load .figma-config from the current working directory (project root).
    Only sets env vars that are NOT already defined, so CLI overrides always win.
    File format: KEY=VALUE lines; lines starting with # are comments.
    Only secrets (FIGMA_TOKEN, FIGMA_INSECURE_SSL, FIGMA_CA_BUNDLE) are loaded
    from the file — non-sensitive values (FILE_KEY, PAGE) use script defaults below.
    """
    ALLOWED_SECRET_KEYS = {"FIGMA_TOKEN", "FIGMA_INSECURE_SSL", "FIGMA_CA_BUNDLE"}
    config_path = Path(".figma-config")
    if not config_path.exists():
        return
    for line in config_path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        key = key.strip()
        value = value.strip()
        if key in ALLOWED_SECRET_KEYS and key not in os.environ:
            os.environ[key] = value


_load_config_file()

# ── Config ────────────────────────────────────────────────────────────────────
# Non-sensitive defaults — mirror the values in .github/agents/figma-icons.agent.md
_DEFAULT_FILE_KEY = "P5W8fwjJZtyBXR69sT2RJJ"
_DEFAULT_PAGE     = "Icons"

FIGMA_TOKEN: str = os.environ.get("FIGMA_TOKEN", "")
FILE_KEY: str    = os.environ.get("FILE_KEY", _DEFAULT_FILE_KEY)
PAGE_FILTER: str = os.environ.get("PAGE", _DEFAULT_PAGE).strip()
NODE_URL: str    = os.environ.get("NODE_URL", "").strip()

BASE_URL = "https://api.figma.com/v1"
CACHE_DIR = Path(".figma-cache")

# ── Helpers ───────────────────────────────────────────────────────────────────

def _get_ssl_verify() -> bool | str:
    """Respect FIGMA_CA_BUNDLE / FIGMA_INSECURE_SSL env vars (same as figmaToCode)."""
    ca = os.environ.get("FIGMA_CA_BUNDLE", "")
    if ca:
        return ca
    if os.environ.get("FIGMA_INSECURE_SSL", "").lower() in {"1", "true", "yes"}:
        return False
    return True


def figma_get(path: str, params: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    if not FIGMA_TOKEN:
        sys.exit(
            "❌  FIGMA_TOKEN is not set.\n"
            "    Add FIGMA_TOKEN=figd_xxx to .figma-config at the project root."
        )

    url = f"{BASE_URL}/{path}"
    if params:
        url += "?" + urlencode(params)

    headers = {"X-Figma-Token": FIGMA_TOKEN}
    try:
        r = requests.get(url, headers=headers, timeout=60, verify=_get_ssl_verify())
    except requests.exceptions.SSLError as exc:
        sys.exit(
            f"❌  SSL error. Set FIGMA_CA_BUNDLE or FIGMA_INSECURE_SSL=true.\n{exc}"
        )

    if not r.ok:
        try:
            detail = r.json()
        except Exception:
            detail = r.text
        sys.exit(f"❌  Figma API {r.status_code} — {url}\n{detail}")

    return r.json()


def extract_node_id(node_url: str) -> str:
    """
    Extract the node-id from a Figma URL.

    Supported formats:
      https://www.figma.com/design/<key>/Name?node-id=123-456
      https://www.figma.com/file/<key>/Name?node-id=123%3A456
      node-id may use '-' or '%3A' or ':' as separator.
    """
    parsed = urlparse(node_url)
    qs = parse_qs(parsed.query)
    node_id = qs.get("node-id", [None])[0]
    if not node_id:
        sys.exit(
            f"❌  Could not extract node-id from URL: {node_url}\n"
            "    Expected a URL with ?node-id=123-456 or ?node-id=123%3A456"
        )
    # Normalise separator to ':' (Figma API format)
    return node_id.replace("-", ":").replace("%3A", ":").replace("%3a", ":")


# ── Cache freshness ───────────────────────────────────────────────────────────

CACHE_MAX_AGE_HOURS = float(os.environ.get("CACHE_MAX_AGE_HOURS", "24"))
FORCE_REFETCH = os.environ.get("FORCE_REFETCH", "").lower() in ("1", "true", "yes")


def try_cache(pattern: str) -> Optional[Path]:
    """Return a cached JSON matching `pattern` if it is fresh enough."""
    if FORCE_REFETCH:
        return None
    candidates = sorted(
        CACHE_DIR.glob(pattern), key=lambda p: p.stat().st_mtime, reverse=True
    )
    if not candidates:
        return None
    newest = candidates[0]
    age_hours = (time.time() - newest.stat().st_mtime) / 3600
    if age_hours > CACHE_MAX_AGE_HOURS:
        return None
    print(f"♻️   Reusing cache ({age_hours:.1f}h old) → {newest}")
    print("    Set FORCE_REFETCH=true to bypass.")
    print(f"FIGMA_CACHE_PATH={newest}")
    return newest


# ── Main ──────────────────────────────────────────────────────────────────────

def main() -> None:
    CACHE_DIR.mkdir(parents=True, exist_ok=True)

    # ── Branch: specific node (screen) ───────────────────────────────────────
    if NODE_URL:
        node_id = extract_node_id(NODE_URL)
        if try_cache(f"{FILE_KEY}_*.json"):
            return
        print(f"🎯  Fetching specific node: {node_id}  (file: {FILE_KEY})")
        resp = figma_get(f"files/{FILE_KEY}/nodes", params={"ids": node_id})

        # /nodes response: { "nodes": { "<id>": { "document": {...}, ... } } }
        nodes = resp.get("nodes", {})
        node_data = nodes.get(node_id) or next(iter(nodes.values()), None)
        if not node_data:
            sys.exit(f"❌  Node {node_id!r} not found in response.")

        node_name = node_data.get("document", {}).get("name", node_id)
        print(f"✅  Node: «{node_name}»")

        # Wrap in a document-like structure so parse_icons.py can consume it
        doc = {
            "name": resp.get("name", FILE_KEY),
            "document": {
                "id": "0:0",
                "name": "Document",
                "type": "DOCUMENT",
                "children": [
                    {
                        "id": node_id,
                        "name": node_name,
                        "type": node_data.get("document", {}).get("type", "FRAME"),
                        "children": node_data.get("document", {}).get("children", []),
                    }
                ],
            },
        }

        slug = re.sub(r"[^a-z0-9]+", "_", node_name.lower()).strip("_") or node_id.replace(":", "_")
        out_path = CACHE_DIR / f"{FILE_KEY}_{slug}.json"
        out_path.write_text(json.dumps(doc, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"💾  Saved → {out_path}")
        print(f"FIGMA_CACHE_PATH={out_path}")
        return

    # ── Branch: full file (optionally filtered by page) ───────────────────────
    print(f"📡  Fetching Figma file: {FILE_KEY}")
    doc = figma_get(f"files/{FILE_KEY}")
    file_name = doc.get("name", FILE_KEY)
    print(f"✅  File: «{file_name}»")

    pages = doc.get("document", {}).get("children", [])
    print(f"📄  Pages found: {[p.get('name') for p in pages]}")

    if PAGE_FILTER:
        matched = [p for p in pages if p.get("name", "").strip().lower() == PAGE_FILTER.lower()]
        if not matched:
            available = [p.get("name") for p in pages]
            sys.exit(
                f"❌  Page «{PAGE_FILTER}» not found.\n"
                f"    Available pages: {available}"
            )
        doc["document"]["children"] = matched
        print(f"🔍  Filtered to page: «{matched[0].get('name')}» "
              f"({len(matched[0].get('children', []))} top-level nodes)")

    slug = PAGE_FILTER.lower().replace(" ", "_") if PAGE_FILTER else "all"
    out_path = CACHE_DIR / f"{FILE_KEY}_{slug}.json"
    out_path.write_text(json.dumps(doc, ensure_ascii=False, indent=2), encoding="utf-8")

    print(f"💾  Saved → {out_path}")
    print(f"FIGMA_CACHE_PATH={out_path}")


if __name__ == "__main__":
    main()
