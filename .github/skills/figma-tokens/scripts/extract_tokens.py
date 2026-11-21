#!/usr/bin/env python3
"""
figma-tokens — Extract design tokens from a Figma JSON and compare them with
the project's global SCSS variables.

Usage (PowerShell, from the repo root):
  $env:PYTHONIOENCODING="utf-8"; $env:FIGMA_JSON=".figma-cache/file.json"; python .github/skills/figma-tokens/scripts/extract_tokens.py
  $env:PYTHONIOENCODING="utf-8"; $env:FIGMA_JSON="..."; python .github/skills/figma-tokens/scripts/extract_tokens.py --write

FIGMA_JSON, PALETTE_FILE, VARIABLES_FILE and REPORT are environment variables.
Only --write is a real CLI flag.
"""

import json
import os
import re
import sys
from collections import Counter
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[4]

FIGMA_JSON     = os.environ.get("FIGMA_JSON")
PALETTE_FILE   = REPO_ROOT / os.environ.get("PALETTE_FILE", "front/src/styles/core/_palette-variables.scss")
VARIABLES_FILE = REPO_ROOT / os.environ.get("VARIABLES_FILE", "front/src/styles/core/_tokens.scss")
REPORT         = REPO_ROOT / os.environ.get("REPORT", ".figma-cache/tokens_report.md")
WRITE          = "--write" in sys.argv

if not FIGMA_JSON:
    sys.exit("ERROR: FIGMA_JSON environment variable is required")

FIGMA_PATH = Path(FIGMA_JSON)
if not FIGMA_PATH.is_absolute():
    FIGMA_PATH = REPO_ROOT / FIGMA_PATH
if not FIGMA_PATH.exists():
    sys.exit(f"ERROR: Figma JSON not found: {FIGMA_PATH}")


# ── Figma extraction ──────────────────────────────────────────────────────────

def rgba_to_hex(color: dict) -> str:
    r = round(color.get("r", 0) * 255)
    g = round(color.get("g", 0) * 255)
    b = round(color.get("b", 0) * 255)
    return f"#{r:02x}{g:02x}{b:02x}"


def walk(node, colors, spacings, radii, shadows, font_sizes):
    for paint in (node.get("fills") or []) + (node.get("strokes") or []):
        if paint.get("type") == "SOLID" and paint.get("visible", True):
            if (paint.get("opacity", 1) or 1) > 0.05:
                colors[rgba_to_hex(paint.get("color", {}))] += 1

    for key in ("itemSpacing", "paddingLeft", "paddingRight", "paddingTop", "paddingBottom"):
        val = node.get(key)
        if isinstance(val, (int, float)) and val > 0:
            spacings[round(val)] += 1

    radius = node.get("cornerRadius")
    # Figma uses huge sentinel values for "fully rounded" — normalize to 9999
    if isinstance(radius, (int, float)) and radius > 0:
        radii[9999 if radius > 1000 else round(radius)] += 1

    for effect in node.get("effects") or []:
        if effect.get("type") == "DROP_SHADOW" and effect.get("visible", True):
            off = effect.get("offset", {})
            shadows[(
                round(off.get("x", 0)),
                round(off.get("y", 0)),
                round(effect.get("radius", 0)),
                rgba_to_hex(effect.get("color", {})),
                round(effect.get("color", {}).get("a", 1), 2),
            )] += 1

    style = node.get("style") or {}
    if style.get("fontSize"):
        font_sizes[round(style["fontSize"])] += 1

    for child in node.get("children") or []:
        walk(child, colors, spacings, radii, shadows, font_sizes)


# ── SCSS parsing ──────────────────────────────────────────────────────────────

def load_scss_tokens(path: Path) -> dict:
    """Return {normalized_value: variable_name} for CSS custom props and SCSS vars."""
    tokens = {}
    if not path.exists():
        return tokens
    for line in path.read_text(errors="ignore").splitlines():
        m = re.match(r"\s*(--[\w-]+|\$[\w-]+)\s*:\s*([^;]+);", line)
        if not m:
            continue
        name, raw = m.group(1), m.group(2).strip()
        tokens[normalize(raw)] = name
    return tokens


def normalize(value: str) -> str:
    value = value.strip().lower()
    m = re.fullmatch(r"#([0-9a-f]{3})", value)
    if m:
        return "#" + "".join(c * 2 for c in m.group(1))
    return value


def hex_distance(a: str, b: str) -> int:
    """Sum of absolute per-channel differences between two #rrggbb colors."""
    try:
        ar, ag, ab = int(a[1:3], 16), int(a[3:5], 16), int(a[5:7], 16)
        br, bg, bb = int(b[1:3], 16), int(b[3:5], 16), int(b[5:7], 16)
    except (ValueError, IndexError):
        return 999
    return abs(ar - br) + abs(ag - bg) + abs(ab - bb)


# ── Matching ──────────────────────────────────────────────────────────────────

def match_color(hex_val: str, tokens: dict):
    if hex_val in tokens:
        return "exact", tokens[hex_val]
    best_name, best_dist = None, 999
    for value, name in tokens.items():
        if value.startswith("#") and len(value) == 7:
            d = hex_distance(hex_val, value)
            if d < best_dist:
                best_name, best_dist = name, d
    if best_name and best_dist <= 12:
        return "near", f"{best_name} (Δ{best_dist})"
    return "missing", None


def match_length(px: int, tokens: dict):
    key = f"{px}px"
    if key in tokens:
        return "exact", tokens[key]
    for delta in (1, 2):
        for candidate in (f"{px - delta}px", f"{px + delta}px"):
            if candidate in tokens:
                return "near", f"{tokens[candidate]} ({candidate})"
    return "missing", None


def ref(name: str) -> str:
    """Render a token reference the way it should be used in SCSS."""
    return f"var({name})" if name.startswith("--") else name


def suggest_spacing_name(px: int) -> str:
    """This repo has no $spacing-* scale. Spacing is the spacing() function on an 8px
    grid (spacing(1) => 8px, spacing(0.5) => 4px). Suggest the matching call."""
    mult = px / 8
    if abs(mult * 2 - round(mult * 2)) < 1e-9:  # a clean multiple of 4px (0.5 step)
        mult_str = str(int(mult)) if mult == int(mult) else str(mult)
        return f"spacing({mult_str})"
    return f"{px}px is off the 8px grid — use a literal (spacing() only takes multiples of 4px)"


def suggest_radius_name(px: int) -> str:
    """No generic $radius-* scale exists. Radii are semantic tokens in
    front/src/styles/core/_tokens.scss (e.g. $card-radius, $btn-radius)."""
    return f"{px}px — reuse a semantic radius token from _tokens.scss (e.g. $card-radius) or use a literal"


# ── Main ──────────────────────────────────────────────────────────────────────

def main():
    data = json.loads(FIGMA_PATH.read_text())

    roots = []
    if "nodes" in data:
        for entry in data["nodes"].values():
            if entry.get("document"):
                roots.append(entry["document"])
    elif "document" in data:
        roots.append(data["document"])
    else:
        roots.append(data)

    colors, spacings, radii, shadows, font_sizes = Counter(), Counter(), Counter(), Counter(), Counter()
    for root in roots:
        walk(root, colors, spacings, radii, shadows, font_sizes)

    palette_tokens   = load_scss_tokens(PALETTE_FILE)
    variable_tokens  = load_scss_tokens(VARIABLES_FILE)
    all_tokens       = {**palette_tokens, **variable_tokens}

    lines = ["# Figma Tokens Report", ""]
    counts = Counter()
    missing_colors, missing_spacings, missing_radii = [], [], []

    lines.append("## COLORS")
    for hex_val, n in colors.most_common():
        state, name = match_color(hex_val, all_tokens)
        counts[state] += 1
        if state == "exact":
            lines.append(f"  {hex_val}  ×{n:<3} ✅ exists    → {ref(name)}")
        elif state == "near":
            lines.append(f"  {hex_val}  ×{n:<3} 🟡 near      → {name}")
        else:
            suggested = f"--figma-{hex_val.lstrip('#')}"
            missing_colors.append((hex_val, suggested))
            lines.append(f"  {hex_val}  ×{n:<3} ❌ missing   → suggested: {suggested}")

    lines += ["", "## SPACINGS"]
    for px, n in spacings.most_common():
        state, name = match_length(px, all_tokens)
        counts[state] += 1
        if state == "exact":
            lines.append(f"  {px}px  ×{n:<3} ✅ exists    → {name}")
        elif state == "near":
            lines.append(f"  {px}px  ×{n:<3} 🟡 near      → {name}")
        else:
            suggested = suggest_spacing_name(px)
            missing_spacings.append((px, suggested))
            lines.append(f"  {px}px  ×{n:<3} ❌ missing   → suggested: {suggested}")

    lines += ["", "## RADII"]
    for px, n in radii.most_common():
        state, name = match_length(px, all_tokens)
        counts[state] += 1
        if state == "exact":
            lines.append(f"  {px}px  ×{n:<3} ✅ exists    → {name}")
        elif state == "near":
            lines.append(f"  {px}px  ×{n:<3} 🟡 near      → {name}")
        else:
            suggested = suggest_radius_name(px)
            missing_radii.append((px, suggested))
            lines.append(f"  {px}px  ×{n:<3} ❌ missing   → suggested: {suggested}")

    lines += ["", "## FONT SIZES"]
    for px, n in font_sizes.most_common():
        lines.append(f"  {px}px  ×{n}")

    lines += ["", "## SHADOWS"]
    for (x, y, blur, color, alpha), n in shadows.most_common():
        lines.append(f"  {x}px {y}px {blur}px {color} (alpha {alpha})  ×{n}")

    summary = (f"\n{'─'*50}\n"
               f"{counts['missing']} missing · {counts['exact']} exact · {counts['near']} near match\n")
    lines.append(summary)

    report = "\n".join(lines)
    print(report)

    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text(report, encoding="utf-8")
    print(f"Report saved → {REPORT.relative_to(REPO_ROOT)}")

    if not WRITE:
        print("\nDry-run mode. Re-run with --write to append missing tokens.")
        return

    if missing_colors and PALETTE_FILE.exists():
        block = "\n".join(f"  {name}: {hex_val};" for hex_val, name in missing_colors)
        with PALETTE_FILE.open("a", encoding="utf-8") as f:
            f.write(f"\n\n// Added from Figma ({FIGMA_PATH.name})\n:root {{\n{block}\n}}\n")
        print(f"Appended {len(missing_colors)} color token(s) → {PALETTE_FILE.relative_to(REPO_ROOT)}")

    length_names = [name for _, name in missing_spacings + missing_radii]
    if length_names:
        print(
            "\nSpacing and radii are NOT auto-written:\n"
            "  - Spacing uses the spacing() function on the 8px grid "
            "(front/src/styles/core/_spacing.scss) — there are no $spacing-* variables to add.\n"
            "  - Radii are semantic tokens in front/src/styles/core/_tokens.scss "
            "(e.g. $card-radius) — reuse one or use a literal.\n"
            "Apply these by hand where they are used."
        )


if __name__ == "__main__":
    main()
