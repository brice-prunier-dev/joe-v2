#!/usr/bin/env python3
"""
Compare key layout dimensions from a Figma JSON with the project SCSS files.

Environment variables:
    FIGMA_JSON   – path to cached Figma JSON (required)
    CSS_DIR      – directory to scan for SCSS files (default: front/src/app)
    REPORT       – output report file (default: .figma-cache/layout_report.md)
    TOLERANCE    – acceptable % difference (default: 10)
"""

import json
import os
import re
import sys
from dataclasses import dataclass, field
from pathlib import Path
from typing import Dict, List, Optional, Tuple

# ── Config ─────────────────────────────────────────────────────────────────────
FIGMA_JSON = os.environ.get("FIGMA_JSON", "")
CSS_DIR    = Path(os.environ.get("CSS_DIR", "front/src/app"))
REPORT     = Path(os.environ.get("REPORT", ".figma-cache/layout_report.md"))
TOLERANCE  = float(os.environ.get("TOLERANCE", "10"))  # %

# ── Figma node → CSS class heuristics ──────────────────────────────────────────
# Maps Figma node name patterns to CSS class names to look for in SCSS
NODE_TO_CLASS: Dict[str, str] = {
    "Home page":     "board-page",
    "Header":        "board-hero",
    "Frame 20":      "board-grid",
    "Frame 44":      "board-card",
    "Frame 45":      "board-tabs",
    "Container":     "board-content",
}

# Figma layout property → CSS property mapping
PROP_MAP = {
    "paddingLeft":   "padding-left",
    "paddingRight":  "padding-right",
    "paddingTop":    "padding-top",
    "paddingBottom": "padding-bottom",
    "itemSpacing":   "gap",
    "cornerRadius":  "border-radius",
}

# ── Data ───────────────────────────────────────────────────────────────────────
@dataclass
class LayoutDim:
    component: str
    property: str
    figma_val: float
    css_val: Optional[float] = None
    status: str = "❌ not found"


# ── Helpers ────────────────────────────────────────────────────────────────────

def walk(node):
    yield node
    for c in node.get("children") or []:
        yield from walk(c)


def extract_figma_dims(doc: dict) -> List[LayoutDim]:
    dims: List[LayoutDim] = []

    for node in walk(doc["document"]):
        node_name: str = node.get("name", "")
        node_type: str = node.get("type", "")

        if node_type not in ("FRAME", "COMPONENT", "GROUP"):
            continue

        # Find the CSS class this node maps to
        css_class = None
        for pattern, cls in NODE_TO_CLASS.items():
            if pattern.lower() in node_name.lower():
                css_class = cls
                break
        if not css_class:
            continue

        # Extract padding, gap, corner radius
        for figma_prop, css_prop in PROP_MAP.items():
            val = node.get(figma_prop)
            if val is not None and val > 0:
                dims.append(LayoutDim(
                    component=css_class,
                    property=css_prop,
                    figma_val=float(val),
                ))

        # Width / height of main containers
        abs_bb = node.get("absoluteBoundingBox") or {}
        if abs_bb.get("width"):
            dims.append(LayoutDim(
                component=css_class,
                property="width",
                figma_val=round(float(abs_bb["width"])),
            ))

    # Text styles: font-size, line-height
    for node in walk(doc["document"]):
        if node.get("type") != "TEXT":
            continue
        style = node.get("style", {})
        fs = style.get("fontSize")
        lh = style.get("lineHeightPx")
        fw = style.get("fontWeight")
        # Map to a rough component based on node name
        name = node.get("name", "").lower()
        if any(k in name for k in ["title", "name", "welcome"]):
            comp = "board-hero__title"
        elif any(k in name for k in ["date", "monday", "thursday"]):
            comp = "board-hero__date"
        elif any(k in name for k in ["timesheet", "organization", "reports"]):
            comp = "board-card__title"
        elif any(k in name for k in ["input", "manage", "view", "notify"]):
            comp = "board-card__desc"
        else:
            continue

        if fs:
            dims.append(LayoutDim(comp, "font-size", float(fs)))
        if fw:
            dims.append(LayoutDim(comp, "font-weight", float(fw)))

    # Deduplicate (keep first occurrence per component+property)
    seen = set()
    unique = []
    for d in dims:
        key = (d.component, d.property)
        if key not in seen:
            seen.add(key)
            unique.append(d)
    return unique


def load_scss_values(css_dir: Path) -> Dict[Tuple[str, str], float]:
    """
    Returns {(css_class, css_property): value_px}
    Parses rules like:
        .board-card { padding: 18px 20px; border-radius: 10px; }
        .board-grid { gap: 16px; }
    """
    values: Dict[Tuple[str, str], float] = {}

    scss_files = list(css_dir.rglob("*.scss"))
    for f in scss_files:
        try:
            text = f.read_text(encoding="utf-8")
        except Exception:
            continue

        # Find .classname { ... } blocks (non-nested for simplicity)
        blocks = re.findall(r"\.([\w-]+)\s*\{([^}]+)\}", text, re.DOTALL)
        for cls, body in blocks:
            # Parse each property: value; line
            props = re.findall(r"([\w-]+)\s*:\s*([^;]+);", body)
            for prop, raw_val in props:
                prop = prop.strip()
                raw_val = raw_val.strip()

                # Try to extract the first px number
                px_match = re.search(r"([\d.]+)px", raw_val)
                if px_match:
                    values[(cls, prop)] = float(px_match.group(1))
                # font-weight as unitless number
                elif prop == "font-weight" and re.match(r"^\d+$", raw_val):
                    values[(cls, prop)] = float(raw_val)

            # Handle shorthand padding: 18px 20px → padding-top etc.
            padding_match = re.search(
                r"\bpadding\s*:\s*([\d.]+)px(?:\s+([\d.]+)px)?(?:\s+([\d.]+)px)?(?:\s+([\d.]+)px)?",
                body
            )
            if padding_match:
                parts = [float(x) for x in padding_match.groups() if x]
                if len(parts) == 1:
                    for side in ("top", "right", "bottom", "left"):
                        values[(cls, f"padding-{side}")] = parts[0]
                elif len(parts) == 2:
                    values[(cls, "padding-top")] = parts[0]
                    values[(cls, "padding-bottom")] = parts[0]
                    values[(cls, "padding-right")] = parts[1]
                    values[(cls, "padding-left")] = parts[1]
                elif len(parts) == 4:
                    for side, val in zip(("top", "right", "bottom", "left"), parts):
                        values[(cls, f"padding-{side}")] = val

    return values


def compare(dims: List[LayoutDim], scss_vals: Dict[Tuple[str, str], float]) -> List[LayoutDim]:
    for d in dims:
        css_v = scss_vals.get((d.component, d.property))
        if css_v is None:
            d.status = "❌ not found in CSS"
            continue
        d.css_val = css_v
        diff_pct = abs(d.figma_val - css_v) / max(d.figma_val, 1) * 100
        if diff_pct <= TOLERANCE:
            d.status = "✅ match"
        else:
            d.status = f"⚠️  drift {diff_pct:.0f}%"
    return dims


def render_report(dims: List[LayoutDim]) -> str:
    lines = [
        "# Figma Layout vs CSS Report\n",
        f"_Tolerance: ±{TOLERANCE:.0f}%_\n",
        "",
        "| Component | Property | Figma | CSS | Status |",
        "|-----------|----------|-------|-----|--------|",
    ]
    for d in sorted(dims, key=lambda x: (x.status[0], x.component, x.property)):
        css_str = f"{d.css_val:.0f}px" if d.css_val is not None else "—"
        figma_str = f"{d.figma_val:.0f}px" if d.property != "font-weight" else str(int(d.figma_val))
        if d.property == "font-weight":
            css_str = str(int(d.css_val)) if d.css_val else "—"
        lines.append(f"| `{d.component}` | `{d.property}` | {figma_str} | {css_str} | {d.status} |")

    match   = sum(1 for d in dims if "✅" in d.status)
    drift   = sum(1 for d in dims if "⚠️" in d.status)
    missing = sum(1 for d in dims if "❌" in d.status)
    lines += ["", f"**{match} match · {drift} drift · {missing} not found**"]
    return "\n".join(lines)


# ── Main ───────────────────────────────────────────────────────────────────────

def main() -> None:
    if not FIGMA_JSON:
        sys.exit("❌  FIGMA_JSON is not set.")
    json_path = Path(FIGMA_JSON)
    if not json_path.exists():
        sys.exit(f"❌  File not found: {json_path}")

    print(f"📐  Extracting Figma layout dimensions from: {json_path}")
    doc = json.loads(json_path.read_text(encoding="utf-8"))
    dims = extract_figma_dims(doc)
    print(f"    {len(dims)} dimension(s) extracted")

    print(f"\n🔍  Scanning SCSS in: {CSS_DIR}")
    scss_vals = load_scss_values(CSS_DIR)
    print(f"    {len(scss_vals)} CSS value(s) indexed")

    dims = compare(dims, scss_vals)

    # Print to console
    print(f"\n{'─'*70}")
    print(f"{'COMPONENT':<30} {'PROPERTY':<18} {'FIGMA':>7} {'CSS':>7}  STATUS")
    print(f"{'─'*70}")
    for d in sorted(dims, key=lambda x: (x.status[0], x.component)):
        css_str = f"{d.css_val:.0f}px" if d.css_val else "—"
        fig_str = f"{d.figma_val:.0f}px"
        print(f"  {d.component:<28} {d.property:<18} {fig_str:>7} {css_str:>7}  {d.status}")
    print(f"{'─'*70}")

    match   = sum(1 for d in dims if "✅" in d.status)
    drift   = sum(1 for d in dims if "⚠️" in d.status)
    missing = sum(1 for d in dims if "❌" in d.status)
    print(f"\n  ✅ {match} match   ⚠️  {drift} drift   ❌ {missing} not found")

    # Write report
    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text(render_report(dims), encoding="utf-8")
    print(f"\n📋  Report saved → {REPORT}")


if __name__ == "__main__":
    main()
