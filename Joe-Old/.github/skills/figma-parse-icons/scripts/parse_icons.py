#!/usr/bin/env python3
"""
Parse a Figma JSON cache file and extract icon components.

Environment variables:
    FIGMA_JSON  – path to the cached Figma JSON file (required)

Output:
    .figma-cache/icons_map.json  – list of { figma_name, ng_icon_id, node_id }
    Prints the mapping to stdout as well.
"""

import json
import os
import re
import sys
from pathlib import Path
from typing import Any, Dict, Generator, List

# ── Config ─────────────────────────────────────────────────────────────────────
FIGMA_JSON: str = os.environ.get("FIGMA_JSON", "")
CACHE_DIR = Path(".figma-cache")

# Keywords that identify a COMPONENT/COMPONENT_SET node as an icon
ICON_KEYWORDS = ("icon", "ic_", "/icon", "icons/")

# If a page title contains one of these the whole page is treated as an icon page
ICON_PAGE_KEYWORDS = ("icon", "🧩 icon", "🔤 icon")

# Figma design-library icon styles (first segment of "Style / Category / Name")
# These are the Solar (and similar) library variant prefixes
LIBRARY_STYLES = {"bold", "linear", "outline", "broken", "twotone", "duotone", "monochrome"}

# ── Helpers ────────────────────────────────────────────────────────────────────

def is_icon_name(name: str) -> bool:
    n = name.lower()
    return any(kw in n for kw in ICON_KEYWORDS)


def is_icon_page(page_name: str) -> bool:
    n = page_name.lower().strip()
    return any(kw in n for kw in ICON_PAGE_KEYWORDS)


def is_library_icon_instance(name: str) -> bool:
    """
    Detect Solar-style library instances: '<Style> / <Category> / <Icon Name>'
    e.g. 'Bold / Notifications / Bell Bing'
    """
    parts = [p.strip() for p in name.split("/")]
    return len(parts) >= 3 and parts[0].lower() in LIBRARY_STYLES


def walk(node: Dict[str, Any]) -> Generator[Dict[str, Any], None, None]:
    """Depth-first traversal of a Figma document node."""
    yield node
    for child in node.get("children") or []:
        yield from walk(child)


def to_camel_case(name: str) -> str:
    """
    Convert a Figma icon name to ng-icons camelCase export identifier.

    Examples:
      "solar/danger-circle/bold"  → "solarDangerCircleBold"
      "Icon/24/ArrowRight"        → "icon24ArrowRight"
      "ic_arrow_right_24"         → "icArrowRight24"
    """
    parts = re.split(r"[/_\-\s]+", name)
    parts = [p for p in parts if p]
    if not parts:
        return name.lower()
    return parts[0].lower() + "".join(p.capitalize() for p in parts[1:])


def library_instance_to_ng_id(name: str) -> str:
    """
    Convert a Solar/library INSTANCE name to an ng-icons export id.

    Format: '<Style> / <Category> / <Icon Name>'
    Result: 'solar<IconNamePascal><StylePascal>'

    Examples:
      'Bold / Notifications / Bell Bing'      → 'solarBellBingBold'
      'Bold / Business, Statistic / Chart Square' → 'solarChartSquareBold'
      'Linear / Time / Clock Circle'          → 'solarClockCircleLinear'
    """
    parts = [p.strip() for p in name.split("/")]
    style    = parts[0]          # e.g. "Bold"
    icon_name = parts[-1]        # e.g. "Bell Bing"

    # Convert icon_name words to PascalCase
    icon_pascal = "".join(w.capitalize() for w in re.split(r"[\s,_\-]+", icon_name) if w)
    style_pascal = style.capitalize()

    return f"solar{icon_pascal}{style_pascal}"


# ── Core extraction ────────────────────────────────────────────────────────────

def extract_icons(doc: Dict[str, Any]) -> List[Dict[str, str]]:
    results: List[Dict[str, str]] = []
    seen_names: set = set()
    pages = doc.get("document", {}).get("children", [])

    # Detect whether there are dedicated icon pages
    icon_pages = [p for p in pages if is_icon_page(p.get("name", ""))]
    search_pages = icon_pages if icon_pages else pages

    for page in search_pages:
        page_name = page.get("name", "")
        for node in walk(page):
            node_type = node.get("type", "")
            node_name = node.get("name", "")

            # ── COMPONENT_SET (variants) ──────────────────────────────────────
            if node_type == "COMPONENT_SET" and is_icon_name(node_name):
                for variant in node.get("children") or []:
                    if variant.get("type") == "COMPONENT":
                        variant_name = f"{node_name}/{variant.get('name', 'variant')}"
                        if variant_name not in seen_names:
                            seen_names.add(variant_name)
                            results.append({
                                "figma_name": variant_name,
                                "ng_icon_id": to_camel_case(variant_name),
                                "node_id": variant.get("id", ""),
                                "page": page_name,
                            })

            # ── Single COMPONENT ─────────────────────────────────────────────
            elif node_type == "COMPONENT" and is_icon_name(node_name):
                if node_name not in seen_names:
                    seen_names.add(node_name)
                    results.append({
                        "figma_name": node_name,
                        "ng_icon_id": to_camel_case(node_name),
                        "node_id": node.get("id", ""),
                        "page": page_name,
                    })

            # ── INSTANCE from Solar/library ───────────────────────────────────
            elif node_type == "INSTANCE" and is_library_icon_instance(node_name):
                if node_name not in seen_names:
                    seen_names.add(node_name)
                    results.append({
                        "figma_name": node_name,
                        "ng_icon_id": library_instance_to_ng_id(node_name),
                        "node_id": node.get("id", ""),
                        "page": page_name,
                    })

    return results


# ── Main ───────────────────────────────────────────────────────────────────────

def main() -> None:
    if not FIGMA_JSON:
        sys.exit("❌  FIGMA_JSON is not set.")

    json_path = Path(FIGMA_JSON)
    if not json_path.exists():
        sys.exit(f"❌  File not found: {json_path}")

    print(f"📂  Parsing: {json_path}")
    doc = json.loads(json_path.read_text(encoding="utf-8"))

    icons = extract_icons(doc)

    if not icons:
        print("⚠️   No icon components found.")
        print("     Check that node names contain 'icon', 'ic_', '/icon', or 'icons/'.")
    else:
        print(f"✅  Found {len(icons)} icon(s):\n")
        for icon in icons:
            print(f"  {icon['figma_name']:50s}  →  {icon['ng_icon_id']}")

    # Write output
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    out_path = CACHE_DIR / "icons_map.json"
    out_path.write_text(
        json.dumps(icons, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(f"\n💾  Icons map saved → {out_path}")
    print(f"ICONS_MAP_PATH={out_path}")


if __name__ == "__main__":
    main()
