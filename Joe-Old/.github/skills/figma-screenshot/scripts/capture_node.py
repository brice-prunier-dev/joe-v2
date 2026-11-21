#!/usr/bin/env python3
"""
Export a Figma node as a PNG/JPG/SVG screenshot via the Figma Images API.

Environment variables:
    FIGMA_TOKEN   – Figma Personal Access Token (read from .figma-config)
    FILE_KEY      – Figma file key
    NODE_URL      – Full Figma node URL (node-id extracted automatically)
    SCALE         – Export scale 0.01-4 (default: 1, i.e. 1:1 with the design frame)
    FORMAT        – Image format: png | jpg | svg (default: png)
    OUTPUT_DIR    – Output directory (default: .figma-cache/screenshots)
"""

import json
import os
import re
import sys
import time
from pathlib import Path
from typing import Optional
from urllib.parse import parse_qs, urlparse

import requests

# ── Config loader ──────────────────────────────────────────────────────────────

def _load_config() -> None:
    config = Path(".figma-config")
    if not config.exists():
        return
    for line in config.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, _, v = line.partition("=")
        k = k.strip()
        if k in {"FIGMA_TOKEN", "FIGMA_INSECURE_SSL", "FIGMA_CA_BUNDLE"} and k not in os.environ:
            os.environ[k] = v.strip()


_load_config()

# ── Config ─────────────────────────────────────────────────────────────────────
FIGMA_TOKEN = os.environ.get("FIGMA_TOKEN", "")
FILE_KEY    = os.environ.get("FILE_KEY", "P5W8fwjJZtyBXR69sT2RJJ")
NODE_URL    = os.environ.get("NODE_URL", "")
SCALE       = float(os.environ.get("SCALE", "1"))
FORMAT      = os.environ.get("FORMAT", "png")
OUTPUT_DIR  = Path(os.environ.get("OUTPUT_DIR", ".figma-cache/screenshots"))

BASE_URL    = "https://api.figma.com/v1"

# ── Helpers ────────────────────────────────────────────────────────────────────

def _ssl_verify():
    ca = os.environ.get("FIGMA_CA_BUNDLE", "")
    if ca:
        return ca
    if os.environ.get("FIGMA_INSECURE_SSL", "").lower() in {"1", "true", "yes"}:
        return False
    return True


def figma_get(path: str, params: dict = None) -> dict:
    if not FIGMA_TOKEN:
        sys.exit("❌  FIGMA_TOKEN not set. Add it to .figma-config.")
    url = f"{BASE_URL}/{path}"
    headers = {"X-Figma-Token": FIGMA_TOKEN}
    try:
        r = requests.get(url, headers=headers, params=params, timeout=60, verify=_ssl_verify())
    except requests.exceptions.SSLError as e:
        sys.exit(f"❌  SSL error. Set FIGMA_INSECURE_SSL=true or FIGMA_CA_BUNDLE.\n{e}")
    if not r.ok:
        sys.exit(f"❌  Figma API {r.status_code}: {r.text[:300]}")
    return r.json()


def extract_node_id(url: str) -> str:
    parsed = urlparse(url)
    qs = parse_qs(parsed.query)
    node_id = qs.get("node-id", [None])[0]
    if not node_id:
        sys.exit(f"❌  Cannot extract node-id from URL: {url}")
    # Figma API expects ':' separator
    return node_id.replace("-", ":").replace("%3A", ":").replace("%3a", ":")


def safe_filename(name: str) -> str:
    return re.sub(r"[^\w\-]", "_", name).strip("_") or "node"


# ── Main ───────────────────────────────────────────────────────────────────────

def main() -> None:
    if not NODE_URL:
        sys.exit("❌  NODE_URL is required. Pass the full Figma node link.")

    node_id = extract_node_id(NODE_URL)
    print(f"📸  Exporting node {node_id} from file {FILE_KEY} …")
    print(f"    Scale: {SCALE}x  Format: {FORMAT}")

    # Step 1: request image export
    resp = figma_get(
        f"images/{FILE_KEY}",
        params={"ids": node_id, "scale": SCALE, "format": FORMAT},
    )

    images: dict = resp.get("images", {})
    if not images:
        sys.exit("❌  Figma returned no images. Check the node-id and file key.")

    # Figma returns node_id with ':' as key
    image_url = images.get(node_id) or next(iter(images.values()), None)
    if not image_url:
        sys.exit(f"❌  No image URL for node {node_id}. Response: {images}")

    # Step 2: get node name for the filename
    node_name = node_id.replace(":", "-")
    try:
        nodes_resp = figma_get(f"files/{FILE_KEY}/nodes", params={"ids": node_id})
        node_data = (nodes_resp.get("nodes") or {}).get(node_id, {})
        raw_name = node_data.get("document", {}).get("name", node_id)
        node_name = safe_filename(raw_name)
    except Exception:
        pass  # fallback to node_id

    # Step 3: download the image (may need a short wait for Figma to render)
    timestamp = time.strftime("%Y%m%d_%H%M%S")
    out_file = OUTPUT_DIR / f"{node_name}_reference_{timestamp}.{FORMAT}"
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    print(f"⬇️   Downloading image …")
    try:
        img_r = requests.get(image_url, timeout=60, verify=_ssl_verify())
        if not img_r.ok:
            sys.exit(f"❌  Failed to download image: HTTP {img_r.status_code}")
        out_file.write_bytes(img_r.content)
    except Exception as e:
        sys.exit(f"❌  Download error: {e}")

    print(f"✅  Screenshot saved → {out_file}")
    print(f"    Size: {out_file.stat().st_size / 1024:.1f} KB")

    # Step 4: update index file
    index_file = OUTPUT_DIR / "index.md"
    entry = f"| `{node_id}` | {node_name} | [{out_file.name}](./{out_file.name}) | {timestamp} |\n"
    if not index_file.exists():
        index_file.write_text(
            "# Figma Reference Screenshots\n\n"
            "| Node ID | Name | File | Captured |\n"
            "|---------|------|------|----------|\n"
            + entry,
            encoding="utf-8",
        )
    else:
        index_file.write_text(
            index_file.read_text(encoding="utf-8") + entry,
            encoding="utf-8",
        )

    print(f"📋  Index updated → {index_file}")
    print(f"\nFIGMA_SCREENSHOT_PATH={out_file}")


if __name__ == "__main__":
    main()
