---
name: figma-design-coder
description: "**MANDATORY** — Invoke this skill to generate Angular code from a Figma plan written by `figma-design-planner` (docs/context/figma/{BusinessDomain}/{Feature}), and BEFORE `figma-design-reviewer`. Trigger when asked to 'implement the Figma plan', 'code this page/dialog/control from Figma', 'generate the Angular component from the design'. Implements the hierarchy table row by row, one artifact at a time (leaf controls, then dialogs, then pages), with Figma MCP `get_design_context` for design fidelity, folder placement from angular-organizer, Angular standards and Vitest specs."
disable-model-invocation: false
argument-hint: "INPUT_DIR=/docs/context/figma/{BusinessDomain}/{Feature}[/{Name}.{typology}.md]"
---

# Figma Design Coder Skill

Converts the plan written by `figma-design-planner` into Angular code. Second step of the chain:

`figma-design-planner` -> `figma-design-coder` -> `figma-design-reviewer`

The plan is the contract: implement exactly what its hierarchy table describes, one artifact at a time, so every step stays small and reviewable.

## When to use this skill

- A plan (`.md`, `.png`, `.csv`) exists under `docs/context/figma/` and must be implemented.
- A plan was updated (new rows, new Figma version) and the code must follow.
- If no plan exists for the requested design, stop and invoke `figma-design-planner` first.

## Inputs

| Input | Required | Description |
| --- | --- | --- |
| `INPUT_DIR` | Yes | Plan folder `docs/context/figma/{BusinessDomain}/{Feature}`, or one plan file `{Name}.{typology}.md` |

## References to load first

- [angular-organizer.instruction.md](../../instructions/angular-organizer.instruction.md): where files go (`core/`, `shared/`, feature) and how they are named.
- [angular.instructions.md](../../instructions/angular.instructions.md): Angular coding standards.
- [figma-design-to-code](../figma-design-to-code/SKILL.md): mandatory rules for calling `get_design_context` (screenshot, sparse responses, assets, Code Connect).
- The plan `.md` and `.png`, and the plans it links to ("Used by", "See ...").

## Workflow

1. **Read the plan**
   - Read the metadata, the hierarchy table (the `.csv` is the source; the `.md` table is generated from it) and the developer input.
   - Stop and ask the user if an open question blocks the implementation. Never guess behavior.
2. **Order the work**
   - Implement leaf controls first, then the dialogs and controls that compose them, then the page, then the route.
   - Handle one artifact at a time; finish it (code, spec, check) before starting the next.
3. **Find what already exists**
   - Search `front/src/app` (feature folders, `shared/components`, `core/`) and the installed UI libraries for a component, pipe, model or style that already covers the row.
   - Reuse or compose it. Create new code only when nothing fits.
4. **Fetch the design**
   - For each artifact, call `get_design_context` on the Figma node of its Level 1 row with `skillNames` containing `figma-design-coder` and the screenshot requested; follow the `figma-design-to-code` rules.
   - Use the response as a visual prototype: translate absolute positioning into project-native layout (Flex/Grid, Material components, theme tokens).
5. **Place the files** (angular-organizer)
   - Use the "Target" and "Used by" fields of the plan; otherwise apply the placement table below.
6. **Implement**
   - Follow the coding rules below.
   - Map each table row to a template element, a child component, or a state; do not add elements that have no row.
7. **Test**
   - Add a `.spec.ts` next to each new component, service, pipe or model.
8. **Check**
   - From `front/`: type check/build and run the specs of the touched files; fix what you introduced.
   - Compare the rendering with the plan `.png` when the app can run (use `web-design-reviewer` or `webapp-testing`).
9. **Report and hand off**
   - List the files created or changed per plan row, unresolved questions and deviations from the design with the reason.
   - Suggest `figma-design-reviewer` with the same `INPUT_DIR` and the `OUTPUT_DIR` of the generated code.

## Placement

| Typology (plan) | Code location | File |
| --- | --- | --- |
| `.page` | `<feature>/pages/<name>/` | `<name>.page.ts`, `.html`, `.scss`, `.spec.ts` |
| `.dialog` | `<feature>/dialogs/<name>-dialog/` | `<name>-dialog.component.ts`, `.html`, `.scss`, `.spec.ts` |
| `.control`, used by one page or dialog | That page or dialog `controls/` folder | `<name>.control.ts`, `.html`, `.scss`, `.spec.ts` |
| `.control`, used by several pages or dialogs | `<feature>/controls/` | same |
| `.control`, used by several business domains | `shared/components/<name>/` | same |
| Data model, form | `<feature>/models/` | `<name>-data.model.ts`, `<name>.form.ts` |
| Service, resolver | `<feature>/services/` | `<name>.service.ts`, `<name>.resolver.ts` |

Dependency direction is `feature -> shared -> core`. Features never import from each other; `core/` and `shared/` never import from a feature. Register page routes in `<feature>.routes.ts`, lazy-loaded with `loadComponent`.

## Coding rules

Follow the patterns already used in `front/src/app/bia`:

- Standalone components, `ChangeDetectionStrategy.OnPush`, selector prefix `app-`, `templateUrl` and `styleUrls` side by side.
- `inject()` for dependencies; `#private` fields; `protected readonly` for members used by the template.
- `input()`, `output()`, `viewChild()` instead of decorators; `signal`, `computed`, `effect` for state.
- Built-in control flow (`@if`, `@for` with `track`, `@switch`).
- Typed reactive forms; the form definition goes in a `.form.ts`.
- Data fetching with `httpResource()` / `resource()`, or the feature services and resolvers.
- Dialogs: `MAT_DIALOG_DATA` for inputs, `MatDialogRef.close(result)` for the result; export the data interface.
- Material components and the app theme tokens; no hard-coded colors, fonts or pixel values that a token already covers; SCSS partials (`_<feature>-controls.scss`, `_<feature>-dialogs.scss`) for shared styles.
- Accessibility: semantic HTML, labels, ARIA where needed, keyboard operation.
- Labels and texts exactly as in the design; use the existing i18n or label mechanism if the feature has one.
- No `any`, no `console.log`, no commented-out code, no unused imports.

## Tests

- Vitest with explicit imports (`import { describe, expect, it } from 'vitest'`), as in the existing specs.
- Use `TestBed` for components; mock HTTP with `provideHttpClientTesting`.
- Cover inputs, outputs, each state or variant listed in the plan, and the dialog results.

## Rules

- Implement only the requested plan; no change outside its scope. Note existing out-of-scope mismatches instead of fixing them.
- Do not edit the plan or the `.csv`. If the plan is wrong or incomplete, report it and ask for a planner update.
- Static assets come from `get_design_context` and are stored in the project; no temporary Figma URLs left in the code. Screenshots are visual targets, never app assets.
- Do not copy raw generated design code: adapt it to the project stack and conventions.
- Do not invent product behavior, API calls or data models; use the developer input of the plan or ask.
- Leave the code buildable after each artifact.

## Checklist

- [ ] Every row of the plan table is implemented; nothing extra is added.
- [ ] Files are placed and named according to `angular-organizer`; dependency direction is respected.
- [ ] Existing components, tokens and shared controls were reused when they fit.
- [ ] Angular standards are followed (standalone, `OnPush`, signals, control flow, typed forms).
- [ ] Rendering matches the plan screenshot, including states and variants.
- [ ] A spec exists for each new component, service and pipe; specs pass; build is clean.
- [ ] Routes are registered and lazy-loaded for new pages.
- [ ] The report lists files per row, open questions and deviations.

## Troubleshooting

| Problem | Action |
| --- | --- |
| No plan found for the design | Invoke `figma-design-planner` first |
| Figma tools missing or no screenshot | Use the `figma-mcp-connect` skill |
| `get_design_context` response is sparse | Request the visible child nodes in parallel, then merge |
| Plan row has no matching Figma node | Report it; do not implement it from the screenshot alone |
| Control exists in code but differs from the design | Extend it if the change is generic; otherwise compose it and note the deviation |
| Build or spec fails outside the touched files | Report it; do not fix unrelated code |