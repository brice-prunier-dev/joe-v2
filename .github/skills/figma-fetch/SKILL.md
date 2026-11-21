---
name: figma-fetch
description: "Fetch a Figma file JSON from the Figma API and store it locally. Use when: retrieving design data from Figma, downloading icon definitions, caching Figma page content. Requires FIGMA_TOKEN, FILE_KEY, and optionally a PAGE name."
argument-hint: "[NODE_URL=<figma-link>]"
---

# Figma Fetch Skill

Downloads the JSON of a Figma file via the official API and stores it in `/docs/context/figma/cache`.

> **Prerequisite:** needs the third-party `requests` package. Install once from the repository
> root with `python -m pip install -r .github\skills\requirements.txt`. Without it the script
> exits immediately on `ModuleNotFoundError: No module named 'requests'`.

## Parameters

These are **environment variables**, set in PowerShell with `$env:NAME="value"` *before* the `python` call — not CLI arguments.

| Parameter | Description | Example |
|-----------|-------------|---------|
| `FIGMA_TOKEN` | Figma Personal Access Token | `figd_xxx` |
| `FILE_KEY` | Figma file key (from the URL) | `P5W8fwjJZtyBXR69sT2RJJ` |
| `PAGE` | Page name to filter (optional) | `Icons` |
| `NODE_URL` | Figma node link to target a specific screen (optional). The `node-id` is extracted automatically from the URL. | `https://www.figma.com/design/P5W8f.../...?node-id=123-456` |

## Procedure

1. Verify that `FIGMA_TOKEN` and `FILE_KEY` are provided
2. Run the script [fetch_figma.py](./scripts/fetch_figma.py) with the parameters
3. If `NODE_URL` is provided: call `/files/:key/nodes?ids=:node_id` to retrieve only the target node subtree
4. Otherwise: call `/files/:key` and filter on `PAGE` if specified
5. The JSON is stored in `.figma-cache/<FILE_KEY>_<slug>.json`
6. Return the path to the created JSON file

## Command

```powershell
# Entire page
$env:PYTHONIOENCODING="utf-8"; $env:FIGMA_TOKEN="<token>"; $env:FILE_KEY="<key>"; $env:PAGE="<page>"; python .github\skills\figma-fetch\scripts\fetch_figma.py

# Specific screen via its Figma link
$env:PYTHONIOENCODING="utf-8"; $env:FIGMA_TOKEN="<token>"; $env:FILE_KEY="<key>"; $env:NODE_URL="https://www.figma.com/design/<key>/App?node-id=123-456"; python .github\skills\figma-fetch\scripts\fetch_figma.py
```

## Output

- Path to the saved JSON file
- Number of pages found
- Number of nodes on the targeted page
