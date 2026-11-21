---
name: figma-layout-check
description: "Compare layout dimensions from a Figma JSON with the project CSS/SCSS. Use when: verifying layout proportions, checking padding/gap/font-size values, detecting drift between Figma design and Angular implementation."
argument-hint: "FIGMA_JSON=<path> [CSS_DIR=front/src/app] [REPORT=.figma-cache/layout_report.md]"
---

# Figma Layout Check Skill

Compares key design dimensions from Figma (padding, gap, font-size, border-radius, heights) with the project CSS values.

## Parameters

These are **environment variables**, set in PowerShell with `$env:NAME="value"` *before* the `python` call — not CLI arguments.

| Parameter | Description | Default |
|-----------|-------------|---------|
| `FIGMA_JSON` | Path to the cached Figma JSON | required |
| `CSS_DIR` | SCSS folder to scan | `front/src/app` |
| `REPORT` | Generated report file | `.figma-cache/layout_report.md` |

## Procedure

1. Extract dimensions from key Figma nodes (FRAME, GROUP, TEXT, RECTANGLE):
   - `width`, `height` of main containers
   - `paddingLeft`, `paddingRight`, `paddingTop`, `paddingBottom`
   - `itemSpacing` (gap)
   - `fontSize`, `fontWeight`, `lineHeightPx`
   - `cornerRadius`
2. Scan `.scss` files in `CSS_DIR` to extract corresponding values
3. Display a comparison report:
   - ✅ Value matches (within ±10% tolerance)
   - ⚠️ Drift detected → Figma value vs CSS value
   - ❌ Property absent from CSS
4. Save report to `REPORT`

## Command

```powershell
$env:PYTHONIOENCODING="utf-8"; $env:FIGMA_JSON=".figma-cache/<file>.json"; python .github\skills\figma-layout-check\scripts\check_layout.py
```

## Sample report

```
Component    | Property       | Figma   | CSS     | Status
-------------|----------------|---------|---------|--------
board-card   | padding        | 18px    | 18px    | ✅
board-grid   | gap            | 16px    | 16px    | ✅
board-hero   | padding-top    | 28px    | 28px    | ✅
board-card   | border-radius  | 10px    | 10px    | ✅
```
