---
name: figma-screenshot
description: "Export a Figma node as a PNG screenshot from the Figma API. Use when: capturing a reference screenshot from Figma design, saving source of truth image, comparing live result with Figma design."
argument-hint: "FILE_KEY=<key> NODE_URL=<figma-link> [SCALE=1] [OUTPUT_DIR=.figma-cache/screenshots]"
---

# Figma Screenshot Skill

Exports a Figma node as PNG via the Figma API to build a visual source of truth.

> **Prerequisite:** needs the third-party `requests` package. Install once from the repository
> root with `python -m pip install -r .github\skills\requirements.txt`. Without it the script
> exits immediately on `ModuleNotFoundError: No module named 'requests'`.

## Parameters

These are **environment variables**, set in PowerShell with `$env:NAME="value"` *before* the `python` call — not CLI arguments.

| Parameter | Description | Default |
|-----------|-------------|---------|
| `FILE_KEY` | Figma file key | `P5W8fwjJZtyBXR69sT2RJJ` |
| `NODE_URL` | Figma link containing the `node-id` | — (required) |
| `SCALE` | Export scale (0.01-4). `1` renders the frame 1:1, which matches the live capture and keeps the image cheap to read — image token cost scales with pixel count. Raise it only to inspect fine detail. | `1` |
| `FORMAT` | Image format (`png`, `jpg`, `svg`) | `png` |
| `OUTPUT_DIR` | Output folder | `.figma-cache/screenshots` |

## Procedure

1. Extract `node-id` from `NODE_URL`
2. Call `/v1/images/:file_key?ids=:node_id&format=png&scale=1`
3. API returns a pre-signed URL → download the image
4. Save to `OUTPUT_DIR/<node_name>_reference_<timestamp>.png`
5. Display the file path for comparison

## Command

```powershell
$env:PYTHONIOENCODING="utf-8"; `
$env:FILE_KEY="NdMYG6aTziX5ZGIg5SERe6"; `
$env:NODE_URL="https://www.figma.com/design/NdMYG6aTziX5ZGIg5SERe6/App?node-id=1-610"; `
python .github\skills\figma-screenshot\scripts\capture_node.py
```

## Output

- `.figma-cache/screenshots/<NodeName>_reference_<timestamp>.png` — Figma reference image
- `.figma-cache/screenshots/README.md` updated with the list of captures
