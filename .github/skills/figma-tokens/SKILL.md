---
name: figma-tokens
description: "Extract design tokens (colors, spacings, radii, shadows, typography) from a Figma JSON and compare them with the project global SCSS variables. Use when: syncing design tokens, finding missing color variables, auditing hardcoded values against the palette."
argument-hint: "FIGMA_JSON=<path> [PALETTE_FILE=front/src/styles/core/_palette-variables.scss] [VARIABLES_FILE=front/src/styles/core/_tokens.scss] [--write]"
---

# Figma Tokens Skill

Extracts every design token used in a Figma node and reports which ones are missing from the project's global SCSS files.

## Parameters

Set the **environment variables** in PowerShell with `$env:NAME="value"` *before* the `python` call. They are read from the environment, **not** parsed from the command line. Only `--write` is a real CLI flag.

| Environment variable | Description | Default |
|----------------------|-------------|---------|
| `FIGMA_JSON` | Path to the cached Figma JSON | required |
| `PALETTE_FILE` | Global color palette file (where `--write` appends colors) | `front/src/styles/core/_palette-variables.scss` |
| `VARIABLES_FILE` | Global semantic-token file read for radii/shadows/font sizes | `front/src/styles/core/_tokens.scss` |
| `REPORT` | Output report file | `.figma-cache/tokens_report.md` |

| CLI flag | Description | Default |
|----------|-------------|---------|
| `--write` | Append missing **color** tokens to the palette (dry-run otherwise). Spacing and radii are never auto-written — see below. | off (dry-run) |

## Extracted tokens

| Category | Figma source | Target in this repo |
|----------|--------------|---------------------|
| Colors | `fills[].color` (SOLID), `strokes[].color` | `_palette-variables.scss` / `_tokens.scss` `$color-*` SCSS variables |
| Spacings | `itemSpacing`, `padding*` | the `spacing()` function on the 8px grid (`core/_spacing.scss`) — **no `$spacing-*` variables exist** |
| Radii | `cornerRadius`, `rectangleCornerRadii` | semantic tokens in `core/_tokens.scss` (`$card-radius`, `$btn-radius`, …) or a literal — **no `$radius-*` scale exists** |
| Shadows | `effects[]` type `DROP_SHADOW` | `$whiteframe-shadow-*` / `$td-shadow-*` in `shadows.scss` / `variables.scss` |
| Typography | `style.fontSize`, `fontWeight`, `lineHeightPx` | `$*-font-size-base` variables in `core/variables.scss` |

## Procedure

1. Walk the Figma JSON tree and collect every token value with its usage count
2. Load existing tokens from `PALETTE_FILE` and `VARIABLES_FILE`
3. For each Figma token:
   - **✅ exact match** → an existing variable already holds this value → report the variable name to use
   - **🟡 near match** → a variable is within a small delta (colors: ΔE < 5; spacings: ±2px) → suggest reuse
   - **❌ missing** → propose a new token name following the existing naming convention
4. Sort tokens by usage count (most-used first — those matter most)
5. Write the report to `REPORT`
6. With `--write`: append only the `❌ missing` **colors** to `PALETTE_FILE`, **never overwriting existing declarations**. Spacing and radii are never auto-written (spacing is a function call, radii are semantic tokens); the script prints guidance to apply them by hand.

## Command

```powershell
# Dry-run (default) — report only
$env:PYTHONIOENCODING="utf-8"; $env:FIGMA_JSON=".figma-cache/<file>.json"; python .github\skills\figma-tokens\scripts\extract_tokens.py

# Apply missing color tokens to the palette
$env:PYTHONIOENCODING="utf-8"; $env:FIGMA_JSON=".figma-cache/<file>.json"; python .github\skills\figma-tokens\scripts\extract_tokens.py --write
```

`$env:PYTHONIOENCODING="utf-8"` is required — the report contains emoji.
`FIGMA_JSON` is an environment variable, not a CLI argument.

## Sample report

```
COLORS
  #0d2e4a   ×12  ❌ missing   → suggested: --figma-0d2e4a
  #3c8dd6   ×4   ✅ exists    → $light-blue-blue-500
  #ccd4da   ×7   🟡 near      → $color-grey-300 (Δ2)

SPACINGS
  16px      ×22  ❌ missing   → suggested: spacing(2)
  48px      ×6   ❌ missing   → suggested: spacing(6)

RADII
  10px      ×9   ❌ missing   → suggested: 10px — reuse a semantic radius token from _tokens.scss (e.g. $card-radius) or use a literal

──────────────────────────────────────────
4 missing · 1 exact · 1 near match
```

> Spacing values always report as ❌ because there is no `$spacing-*` variable to match —
> the suggestion is the `spacing()` call to use, not a token to declare.

## Rules

- Dry-run by default — `--write` is required to modify any file
- Never overwrite an existing token declaration
- Only colors are auto-written; spacing (`spacing()` function) and radii (semantic `$*-radius` tokens) are applied by hand
- Tokens used only once are reported but flagged as low-priority
