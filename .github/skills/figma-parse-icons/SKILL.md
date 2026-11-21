---
name: figma-parse-icons
description: "Parse a Figma JSON file to extract icon names and their normalized identifiers. Use when: reading Figma cache files, extracting icon component names, converting Figma icon names to ng-icons camelCase format."
argument-hint: "FIGMA_JSON=<path/to/cache.json>"
---

# Figma Parse Icons Skill

Parses the cached Figma JSON file and extracts the list of icons with their normalized name (ng-icons compatible).

## Parameters

| Parameter | Description | Example |
|-----------|-------------|---------|
| `FIGMA_JSON` | Path to the cached Figma JSON | `.figma-cache/P5W8f_icons.json` |

## Procedure

1. Load the JSON file from `FIGMA_JSON`
2. Run the script [parse_icons.py](./scripts/parse_icons.py)
3. Identify `COMPONENT` and `COMPONENT_SET` nodes whose name contains icon keywords
4. Normalize each name to a camelCase identifier (e.g. `solar/danger-circle/bold` → `solarDangerCircleBold`)
5. Return a `icons_map.json` file with the mapping `figma_name → ng_icon_id`

## Command

```powershell
$env:PYTHONIOENCODING="utf-8"; $env:FIGMA_JSON="<path>"; python .github\skills\figma-parse-icons\scripts\parse_icons.py
```

`FIGMA_JSON` is an environment variable, not a CLI argument.

## Output

File `.figma-cache/icons_map.json`:
```json
[
  { "figma_name": "solar/danger-circle/bold", "ng_icon_id": "solarDangerCircleBold", "node_id": "123:456" },
  ...
]
```

## Naming heuristics

Nodes are recognized as icons if their name:
- starts with `icon` or `ic_`
- contains `/icon` or `icons/`
- belongs to a page whose title contains `icon`

The camelCase conversion follows:
- Split on `/`, `-`, `_`, space
- Capitalize each segment except the first
