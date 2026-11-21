---
name: figma-design-planner
description: "Fetch a Figma file JSON from the Figma API and store it locally. Use when: retrieving design data from Figma, downloading icon definitions, caching Figma page content. Requires FIGMA_TOKEN, FILE_KEY, and optionally a PAGE name.. Analyzes a Figma node (page, section, dialog, control) and writes the implementation plan to docs/context/figma/{BusinessDomain}/{Feature}: one markdown per component with metadata, screenshot, level-by-level hierarchy table (Figma links + notes) and developer inputs. Never generates application code."
disable-model-invocation: false
argument-hint: "NODE_URL=<figma-link> [OUTPUT_DIR=/docs/context/figma/{BusinessDomain}/{Feature}]"
---
 Figma Design Planner Skill

Downloads the JSON of a Figma file via the official API and stores it in `/docs/context/figma/cache`.


> **Prerequisite:** needs the third-party `requests` package. Install once from the repository
> root with `python -m pip install -r .github\skills\requirements.txt`. Without it the script
> exits immediately on `ModuleNotFoundError: No module named 'requests'`.

## Parameters

These are **environment variables**, set in PowerShell with `$env:NAME="value"` *before* the `python` call — not CLI arguments.

| Parameter | Description | Example |
|-----------|-------------|---------|
| `FIGMA_TOKEN` | Figma Personal Access Token defined in `/docs/context/figma\.env` | `figd_xxx` | 
| `FILE_KEY` | Figma file key (from the URL) | `P5W8fwjJZtyBXR69sT2RJJ` |
| `PAGE` | Page name to filter (optional) | `Icons` |
| `NODE_URL` | Figma node link to target a specific screen. It contains the definition of other parameter https://www.figma.com/design/{FILE_KEY}/{FILE_NAME}?node-id=123-456` The `node-id` is extracted automatically from the URL. | `https://www.figma.com/design/P5W8f.../...?node-id=123-456` |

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


Turns a Figma node into a reviewable, level-by-level implementation plan. It is the first step of the chain:

`figma-design-planner` -> `figma-design-coder` -> `figma-design-reviewer`

The plan exists to avoid a massive, uncontrolled code generation: the coder implements the hierarchy table row by row, and the reviewer checks the code against it.

**This skill never writes application code.** It only writes files under `docs/context/figma/`.

## When to use this skill

- The user gives a Figma URL (`node-id=...`) and wants it implemented.
- A Figma design changed (new `version`) and the existing plan must be refreshed.
- A page, dialog or control must be split into smaller implementable pieces.

## Inputs

| Input | Required | Description |
| --- | --- | --- |
| `NODE_URL` | Yes | Figma link to the page, dialog, control, or section to plan. The file key and `node-id` are read from it |
| `OUTPUT_DIR` | No | Defaults to `docs/context/figma/{BusinessDomain}/{Feature}`. `BusinessDomain` and `Feature` are derived from the Figma hierarchy (see below) |

## Prerequisites

- The Figma MCP tools are available. If they are missing or fail, use the `figma-mcp-connect` skill first.
- Read [angular-organizer.instruction.md](../../instructions/angular-organizer.instruction.md) to know where each artifact will live in `front/src/app`.
- Read [_figma_template.md](./_figma_template.md) and at least one existing plan in `docs/context/figma/BIA/` as the reference for format and tone.

## Figma node model

A Figma file is a hierarchy of nodes. The planner only needs the following levels:

| Level | `type` | Used as |
| --- | --- | --- |
| Root (`document`) | `DOCUMENT` | The Figma file. Its `version` is used to detect changes between two reads of the same file key |
| Page | `CANVAS` | A state (for example "Draft") or a business domain |
| Section | `SECTION` | `Business Domain` or `Feature` grouping. Can contain other sections |
| Component | `COMPONENT`, `COMPONENT_SET`, `INSTANCE`, `FRAME` | The artifacts to implement: children of a `SECTION` that are not themselves a `SECTION` |

Component flavors:

| `type` | Meaning | Planning rule |
| --- | --- | --- |
| `COMPONENT` | Reusable definition | One plan file; typology comes from the name suffix |
| `COMPONENT_SET` | Set of states/variants of one component | One plan file; each variant (`State=Default`, `State=Empty`) is a Level 2 row |
| `INSTANCE` | Use of a `COMPONENT` | Not a new artifact: reference the plan of the component it instantiates |
| `FRAME` | One-off grouping, not reusable | Part of the parent plan, not an artifact of its own |

Typology comes from the node name suffix:

| Suffix | Typology | Angular target (angular-organizer) |
| --- | --- | --- |
| `<Name>.page` | Routed page, result of a navigation | `<feature>/pages/` |
| `<Name>.dialog` | Modal window (information, confirmation, input) | `<feature>/dialogs/<name>-dialog/` |
| `<Name>.control` | Building block of a page or dialog (UI control or information container) | See control placement below |

A node without suffix is classified by its content and reported in the plan notes ("typology to confirm").

## Output structure

```text
docs/context/figma/
  <BusinessDomain>/                 # for example BIA (Figma section name)
    <Feature>/                      # for example BiaDetail
      <Name>.<typology>.md          # plan: metadata, screenshot, hierarchy, developer input
      <Name>.<typology>.png         # screenshot of the component to implement
      <Name>.<typology>.csv         # edit surface of the hierarchy table
```

Example: `docs/context/figma/BIA/BiaDetail/Activity.control.md`.

### Control placement

| Control used by | Plan location | Code location |
| --- | --- | --- |
| One page or dialog | Same `<Feature>` folder, referenced by "Used by" | That page or dialog `controls/` folder |
| Several pages or dialogs of one feature | Same `<Feature>` folder | `<feature>/controls/` |
| Several features of one business domain | Shared feature folder of the domain (for example `BiaCommon`) | The most generic parent that can import it, otherwise `shared/components/` |
| Several business domains | Under the domain that owns it, flagged "Shared" | `shared/components/<name>/` |

Business logic never moves into `core/` or `shared/`: those layers stay feature-agnostic.

## Workflow

1. **Resolve the node**
   - Extract file key and `node-id` from `NODE_URL`.
   - Open a Figma session and fetch the structure of the node (metadata/`get_design_context`), passing `figma-design-planner` in `skillNames`. Include the screenshot.
   - If the response is sparse, correlate its child node ids with the screenshot and request the visible children in one parallel batch.
2. **Locate the context**
   - Walk up from the node to its `SECTION`(s) and `CANVAS` to derive `BusinessDomain` and `Feature`.
   - Check whether `docs/context/figma/<BusinessDomain>/<Feature>/` already holds a plan for the node. If yes, this is an update: keep existing notes, add changes.
3. **Identify artifacts**
   - List the pages, dialogs and controls (components not nested in a `SECTION`) reachable from the node.
   - Classify each by suffix; resolve `INSTANCE` to its main `COMPONENT`.
   - Search the codebase (`front/src/app`, `shared/components`) for an existing component that already covers a control. Mention it in the notes instead of planning a duplicate.
4. **Build the hierarchy of each artifact**
   - Level 1 is the artifact itself. Level 2 to Level 4 go from the container to the inner content.
   - One row per meaningful element: variants/states, sub-controls, inputs, buttons, icons, text blocks.
   - Every row has the Figma link of its node: `https://www.figma.com/design/<fileKey>/<name>?node-id=<id-with-dash>` (display text `id:with:colon`).
   - Notes capture what the screenshot cannot: size, label text, required/optional, variants and emphasis, states, icons, tokens, ambiguities.
   - Reference sub-artifacts with a relative link (`See [X.control.md](./X.control.md)`) instead of repeating their table.
   - Flag nodes defined outside the section with "Defined outside the section, to locate".
5. **Capture the screenshot**
   - Save the rendered image of each artifact as `<Name>.<typology>.png` next to the `.md`. It is the visual target for the coder and the reviewer; it is never an asset for the app.
6. **Write the files**
   - Create `<Name>.<typology>.md` from the [template](./_figma_template.md), and the sibling `.csv` with the same rows (`Level 1,Level 2,Level 3,Level 4,Figma,Notes`).
   - The `.csv` is the edit surface: after any change to it, run `docs/context/figma/Sync-FigmaTables.ps1` to refresh the markdown table.
7. **Fill the developer input** of each plan (see below) with what can be inferred, and mark open questions explicitly.
8. **Validate and hand off**
   - Run the checklist at the end of this file.
   - Summarize to the user: artifacts created, shared controls found, open questions, and the suggested order of implementation (leaf controls first, then dialogs, then pages).
   - Hand off to `figma-design-coder` with `INPUT_DIR` set to the plan folder.

## Plan file content

```markdown
# <BusinessDomain>/<Name>.<typology>

- Business Domain: <name> (Figma section `<id>`, canvas `<name>`)
- Feature: <Feature>
- Typology: Page | Dialog | Control (`COMPONENT` | `COMPONENT_SET`, <w> x <h>, <n> states)
- Figma: [<Name>.<typology>](<node url>)
- Figma file version: <version>
- Used by: [<Parent>.control](./<Parent>.control.md)
- Target: front/src/app/<feature>/<pages|dialogs|controls>/...

![<Name>.<typology>](./<Name>.<typology>.png)

## Hierarchy

| Level 1 | Level 2 | Level 3 | Level 4 | Figma | Notes |
| --- | --- | --- | --- | --- | --- |

## Developer input

- Inputs: ...
- Outputs: ...
- Dependencies (services, shared controls, data models): ...
- Open questions: ...
```

Developer input must state, when known: component inputs and outputs, data models and API dependencies, routing (for pages), the dialog result (for dialogs), reusable shared components to use, and behaviors the design cannot show (validation, loading, empty and error states).

## Rules

- Plan only what is in the requested node; do not widen the scope.
- Prefer `COMPONENT` / `INSTANCE` relationships over copying: an instance is a reference, not a new artifact.
- Keep each plan small enough to implement and review on its own; split large pages into controls.
- Never invent product behavior. Write open questions instead of assumptions.
- Never overwrite existing notes: merge, and mark removed rows as "Removed in version <x>".
- Do not download or embed design assets here; the coder handles assets from `get_design_context`.
- Use the project vocabulary (business domain and feature names already used in `docs/context/figma/`).

## Checklist

- [ ] Files are under `docs/context/figma/<BusinessDomain>/<Feature>/` and named `<Name>.<typology>.<ext>`.
- [ ] Every artifact has `.md`, `.png` and `.csv`, and the table matches the `.csv`.
- [ ] Every row has a valid Figma link; sub-artifacts are linked, not duplicated.
- [ ] Variants and states of every `COMPONENT_SET` are listed.
- [ ] Shared controls are flagged and have a target location.
- [ ] Existing code that already covers a control is identified.
- [ ] Developer input and open questions are filled.
- [ ] No application code was written.

## Troubleshooting

| Problem | Action |
| --- | --- |
| Figma tools are missing or return no screenshot | Use the `figma-mcp-connect` skill |
| `get_design_context` response is sparse | Request the visible child nodes individually, then merge |
| Typology cannot be derived from the name | Classify from content and add "typology to confirm" in the notes |
| Control found outside the requested section | Add it to the table with "Defined outside the section, to locate" |
| Table and `.csv` differ | Edit the `.csv`, then run `Sync-FigmaTables.ps1` |
