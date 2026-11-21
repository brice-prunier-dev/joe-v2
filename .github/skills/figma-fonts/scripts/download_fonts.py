#!/usr/bin/env python3
"""
Download fonts used in a Figma JSON file from Google Fonts,
place them in front/src/assets/fonts/, and generate @font-face
declarations in front/src/styles/core/typography.scss.

Environment variables:
    FIGMA_JSON        – path to cached Figma JSON (required)
    FONTS_DIR         – font output directory (default: front/src/assets/fonts)
    TYPOGRAPHY_FILE   – SCSS output file (default: front/src/styles/core/typography.scss)
    STYLES_ENTRY      – main styles file to check for typography import
                        (default: front/src/styles/styles.scss)
    DRY_RUN           – set to "1" to preview without writing (default: 0)
"""

import json
import os
import re
import sys
from pathlib import Path
from typing import Dict, List, Set, Tuple

import requests

# ── Config ─────────────────────────────────────────────────────────────────────
FIGMA_JSON      = os.environ.get("FIGMA_JSON", "")
FONTS_DIR       = Path(os.environ.get("FONTS_DIR", "front/src/assets/fonts"))
TYPOGRAPHY_FILE = Path(os.environ.get("TYPOGRAPHY_FILE", "front/src/styles/core/typography.scss"))
STYLES_ENTRY    = Path(os.environ.get("STYLES_ENTRY", "front/src/styles/styles.scss"))
DRY_RUN: bool   = os.environ.get("DRY_RUN", "0").strip() in {"1", "true", "yes"}

WEIGHT_NAMES: Dict[int, str] = {
    100: "Thin", 200: "ExtraLight", 300: "Light", 400: "Regular",
    500: "Medium", 600: "SemiBold", 700: "Bold", 800: "ExtraBold", 900: "Black",
}

# User-Agent required by Google Fonts to return woff2 URLs
GOOGLE_FONTS_UA = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
)

# ── Helpers ────────────────────────────────────────────────────────────────────

def walk(node: dict):
    yield node
    for child in node.get("children") or []:
        yield from walk(child)


def extract_fonts(doc: dict) -> Dict[str, Set[int]]:
    """Return {fontFamily: {weight1, weight2, ...}} from all TEXT nodes."""
    fonts: Dict[str, Set[int]] = {}
    for node in walk(doc["document"]):
        if node.get("type") == "TEXT":
            style = node.get("style", {})
            family = style.get("fontFamily")
            weight = style.get("fontWeight", 400)
            if family:
                fonts.setdefault(family, set()).add(int(weight))
    return fonts


def fetch_google_fonts_css(family: str, weights: Set[int]) -> str:
    """Call Google Fonts CSS v2 API and return the CSS text."""
    wgts = ":".join(str(w) for w in sorted(weights))
    url = f"https://fonts.googleapis.com/css2?family={family.replace(' ', '+')}:wght@{wgts}&display=swap"
    try:
        r = requests.get(url, headers={"User-Agent": GOOGLE_FONTS_UA}, timeout=30)
        if r.ok:
            return r.text
    except Exception as e:
        print(f"    ⚠️  HTTP error for {family}: {e}")
    return ""


def parse_woff2_urls(css: str) -> List[Tuple[str, int, str]]:
    """
    Parse Google Fonts CSS and return [(url, weight, style), ...].
    Handles comment blocks like:
        /* latin */
        @font-face {
          font-weight: 400;
          font-style: normal;
          src: url(https://fonts.gstatic.com/...) format('woff2');
        }
    """
    results = []
    blocks = re.findall(r"@font-face\s*\{([^}]+)\}", css, re.DOTALL)
    for block in blocks:
        url_match = re.search(r"url\(([^)]+\.woff2)\)", block)
        weight_match = re.search(r"font-weight:\s*(\d+)", block)
        style_match = re.search(r"font-style:\s*(\w+)", block)
        if url_match and weight_match:
            url = url_match.group(1).strip("'\"")
            weight = int(weight_match.group(1))
            style = style_match.group(1) if style_match else "normal"
            results.append((url, weight, style))
    return results


def weight_name(w: int) -> str:
    return WEIGHT_NAMES.get(w, str(w))


def download_file(url: str, dest: Path) -> bool:
    try:
        r = requests.get(url, timeout=30)
        if r.ok:
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(r.content)
            return True
    except Exception as e:
        print(f"    ✗ Download failed: {e}")
    return False


def build_font_face(family: str, weight: int, style: str, woff2_path: str) -> str:
    woff_path = woff2_path.replace(".woff2", ".woff")
    italic = " Italic" if style == "italic" else ""
    return (
        f"// {family} {weight_name(weight)}{italic}\n"
        f"@font-face {{\n"
        f"  font-family: '{family}';\n"
        f"  font-style: {style};\n"
        f"  font-weight: {weight};\n"
        f"  font-display: swap;\n"
        f"  src: url('{woff2_path}') format('woff2');\n"
        f"}}\n"
    )


# ── Main ───────────────────────────────────────────────────────────────────────

def main() -> None:
    if not FIGMA_JSON:
        sys.exit("❌  FIGMA_JSON is not set.")
    json_path = Path(FIGMA_JSON)
    if not json_path.exists():
        sys.exit(f"❌  File not found: {json_path}")

    print(f"📂  Parsing fonts from: {json_path}")
    doc = json.loads(json_path.read_text(encoding="utf-8"))
    fonts = extract_fonts(doc)

    if not fonts:
        print("⚠️   No TEXT nodes with fontFamily found.")
        return

    print(f"\n🔤  Fonts detected in Figma:")
    for fam, weights in sorted(fonts.items()):
        print(f"    {fam}: weights {sorted(weights)}")

    font_face_blocks: List[str] = []
    downloaded: List[str] = []
    failed: List[str] = []

    for family, weights in sorted(fonts.items()):
        print(f"\n⬇️   Fetching {family} from Google Fonts...")
        css = fetch_google_fonts_css(family, weights)

        if not css:
            print(f"    ❌  Not found on Google Fonts — place files manually in {FONTS_DIR}/{family}/")
            failed.append(family)
            # Still generate the @font-face stubs for manual placement
            for w in sorted(weights):
                name = weight_name(w)
                rel = f"/assets/fonts/{family}/{family}-{name}.woff2"
                font_face_blocks.append(build_font_face(family, w, "normal", rel))
            continue

        urls = parse_woff2_urls(css)
        # Keep only the weights we need (dedup by weight+style, prefer latin subset)
        seen = set()
        for url, w, style in urls:
            if w not in weights:
                continue
            key = (w, style)
            if key in seen:
                continue
            seen.add(key)

            name = weight_name(w)
            italic_suffix = "-Italic" if style == "italic" else ""
            filename = f"{family.replace(' ', '')}-{name}{italic_suffix}.woff2"
            dest = FONTS_DIR / family.replace(" ", "") / filename
            rel_path = f"/assets/fonts/{family.replace(' ', '')}/{filename}"

            if DRY_RUN:
                print(f"    [DRY RUN] Would download → {dest}")
            else:
                print(f"    → {dest} ...", end=" ", flush=True)
                if download_file(url, dest):
                    print("✅")
                    downloaded.append(str(dest))
                else:
                    print("❌")
                    failed.append(f"{family} {w}")

            font_face_blocks.append(build_font_face(family, w, style, rel_path))

    # ── Write typography.scss ─────────────────────────────────────────────────
    if font_face_blocks:
        header = "// Auto-generated by figma-fonts skill — do not edit manually\n\n"
        content = header + "\n".join(font_face_blocks)

        if DRY_RUN:
            print(f"\n[DRY RUN] Would write {len(font_face_blocks)} @font-face blocks to {TYPOGRAPHY_FILE}")
        else:
            TYPOGRAPHY_FILE.parent.mkdir(parents=True, exist_ok=True)
            # Preserve existing hand-written declarations (append new ones)
            existing = TYPOGRAPHY_FILE.read_text(encoding="utf-8") if TYPOGRAPHY_FILE.exists() else ""
            if "Auto-generated by figma-fonts" in existing:
                TYPOGRAPHY_FILE.write_text(content, encoding="utf-8")
            else:
                TYPOGRAPHY_FILE.write_text(existing + "\n" + content, encoding="utf-8")
            print(f"\n✅  Typography declarations written → {TYPOGRAPHY_FILE}")

    # ── Ensure styles.scss imports typography ─────────────────────────────────
    import_line = "@import 'core/typography';"
    if STYLES_ENTRY.exists():
        entry = STYLES_ENTRY.read_text(encoding="utf-8")
        if import_line not in entry and "core/typography" not in entry:
            if DRY_RUN:
                print(f"[DRY RUN] Would add '{import_line}' to {STYLES_ENTRY}")
            else:
                STYLES_ENTRY.write_text(import_line + "\n" + entry, encoding="utf-8")
                print(f"✅  Added typography import to {STYLES_ENTRY}")
        else:
            print(f"ℹ️   typography already imported in {STYLES_ENTRY}")

    # ── Summary ───────────────────────────────────────────────────────────────
    print(f"\n{'─'*50}")
    print(f"Downloaded : {len(downloaded)} file(s)")
    if failed:
        print(f"Failed/manual: {failed}")
        print(f"  → Place these files manually in {FONTS_DIR}/<FontFamily>/")


if __name__ == "__main__":
    main()
