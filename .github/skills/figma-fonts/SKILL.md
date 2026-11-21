---
name: figma-fonts
description: "Download fonts used in a Figma file and install them in the project. Use when: adding missing fonts, installing Google Fonts locally, generating @font-face declarations, syncing Figma fonts to front/src/assets/fonts/."
argument-hint: "FIGMA_JSON=<path/to/cache.json> [FONTS_DIR=front/src/assets/fonts] [TYPOGRAPHY_FILE=front/src/styles/core/typography.scss]"
---

# Figma Fonts Skill

Extracts fonts from the Figma JSON, downloads them from Google Fonts and generates `@font-face` declarations.

> **Prerequisite:** needs the third-party `requests` package. Install once from the repository
> root with `python -m pip install -r .github\skills\requirements.txt`. Without it the script
> exits immediately on `ModuleNotFoundError: No module named 'requests'`.

## Parameters

These are **environment variables**, set in PowerShell with `$env:NAME="value"` *before* the `python` call — not CLI arguments.

| Parameter | Description | Default |
|-----------|-------------|---------|
| `FIGMA_JSON` | Path to the cached Figma JSON | `.figma-cache/*.json` |
| `FONTS_DIR` | Destination folder for font files | `front/src/assets/fonts` |
| `TYPOGRAPHY_FILE` | SCSS file where `@font-face` declarations are written | `front/src/styles/core/typography.scss` |

## Procedure

1. Extract all `fontFamily` + `fontWeight` from `TEXT` nodes in the Figma JSON
2. For each font, attempt download from **Google Fonts**:
   - Call `https://fonts.googleapis.com/css2?family=<FontName>:wght@<weights>` with a modern User-Agent
   - Parse returned `.woff2` URLs
   - Download each file to `FONTS_DIR/<FontFamily>/<FontFamily>-<WeightName>.woff2`
3. Generate `@font-face` declarations in `TYPOGRAPHY_FILE`
4. Verify that `front/src/styles/styles.scss` imports `typography.scss`

## Command

```powershell
$env:PYTHONIOENCODING="utf-8"; $env:FIGMA_JSON=".figma-cache/<file>.json"; python .github\skills\figma-fonts\scripts\download_fonts.py
```

## Weight labels

| Weight | Label |
|--------|-------|
| 100 | Thin |
| 300 | Light |
| 400 | Regular |
| 500 | Medium |
| 600 | SemiBold |
| 700 | Bold |
| 800 | ExtraBold |
| 900 | Black |

## Output

- `.woff2` files in `front/src/assets/fonts/<FontFamily>/`
- `@font-face` declarations in `front/src/styles/core/typography.scss`
- Import added to `front/src/styles/styles.scss` if missing
