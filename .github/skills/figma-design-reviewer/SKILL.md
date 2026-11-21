---
name: figma-design-reviewer
description: "**MANDATORY** — Invoke this skill AFTER `figma-design-coder` has generated code from a Figma design plan. Reviews the generated Angular code against the Figma context (docs/context/figma markdown tables and screenshots), the folder organization rules (angular-organizer) and the Angular coding standards. Use when asked to 'review the Figma implementation', 'check the generated code', 'validate design to code', 'verify the page/dialog/control matches the Figma'. Produces a read-only findings report with a PASS / PASS WITH REMARKS / FAIL verdict."
disable-model-invocation: false
argument-hint: "INPUT_DIR=/docs/context/figma/{BusinessDomain}/{Artefact} [OUTPUT_DIR=/front/src/app/{business domain}/pages/{page}]"
---

# Figma Design Reviewer Skill

Reviews code produced by `figma-design-coder`. It is the last step of the chain `figma-design-planner` -> `figma-design-coder` -> `figma-design-reviewer`.

The review is **read-only**: report findings, never fix the code unless the user explicitly asks.

## Inputs

| Input | Meaning |
| --- | --- |
| `INPUT_DIR` | Figma context folder written by the planner: `<Component>.md` (hierarchy table, developer input) and `<Component>.png` (screenshot) |
| `OUTPUT_DIR` | Folder(s) under `front/src/app` where the coder generated the code. If omitted, derive it from the `Business Domain` / `Typology` of the `.md` file using the placement rules below |

References to load before reviewing:

- [angular-organizer.instruction.md](../../instructions/angular-organizer.instruction.md): folder layout, placement (`core/`, `shared/`, feature) and naming.
- [angular.instructions.md](../../instructions/angular.instructions.md): Angular coding standards.
- The `.md` and `.png` files in `INPUT_DIR`.

## Workflow

1. **Collect scope**
   - Read every `.md` in `INPUT_DIR` (metadata, hierarchy table, developer input) and open the matching `.png` with the image viewer.
   - List the files generated in `OUTPUT_DIR` (and in `shared/` or `core/` if a control was promoted there).
2. **Check coverage against the hierarchy table**
   - Each row (Level 1 to Level 4) must map to a component, template element or control in the code.
   - Note rows with no implementation, and code with no matching row (scope creep).
   - Verify the declared inputs, outputs and dependencies from the "Developper input" section.
3. **Check organization and naming** (angular-organizer)
   - Typology to location: `Page` -> `pages/`, `Dialog` -> `dialogs/<name>-dialog/`, `Controls` -> `controls/`.
   - A control used by one page/dialog sits under that page/dialog `controls/`; a control used by several pages/dialogs sits in the feature `controls/`; a control used by several business domains sits in `shared/`.
   - File suffixes: `.page.ts`, `.component.ts`, `.control.ts`, `.service.ts`, `.pipe.ts`, `.form.ts`, `-data.model.ts`, `.model.ts`; `.ts`, `.html`, `.scss` and `.spec.ts` side by side.
   - Dependency direction `feature -> shared -> core`; no import between features; no feature import in `core/` or `shared/`.
   - Routes registered in `<feature>.routes.ts` and lazy-loaded.
4. **Check Angular standards** (angular.instructions)
   - Standalone components; `input()` / `output()` / `viewChild()` functions; built-in control flow (`@if`, `@for` with `track`, `@switch`).
   - Signals for state (`signal`, `computed`, `effect`); `resource()` / `httpResource()` for data fetching; `inject()` for DI.
   - `OnPush` change detection; typed reactive forms; no direct DOM manipulation.
   - SCSS with component-level encapsulation, theme variables rather than hard-coded values; accessibility (semantic HTML, ARIA, labels, keyboard).
   - Existing shared components and controls reused rather than duplicated.
5. **Check visual fidelity**
   - Compare the template and styles with the `.png`: structure, text and labels, icons, controls and their variants, states (disabled, required, error), spacing and ordering.
   - When the app can run, render the screen with the `web-design-reviewer` or `webapp-testing` skill and compare with the screenshot. Otherwise state that the visual check was static only.
6. **Check tests and build**
   - A `.spec.ts` exists for each new component, service and pipe, covering inputs, outputs and main states.
   - From `front/`: run the type check/build and the tests of the touched files; report failures.
7. **Check hygiene**
   - No secrets, no hard-coded URLs, no `console.log`, no commented-out code, no `any` without justification, no unused imports.
   - No changes outside the scope of the Figma context (unrelated files, global styles).

## Severity

| Level | Meaning |
| --- | --- |
| Blocker | Missing component from the table, wrong behaviour, build or test failure, wrong layer dependency, security issue |
| Major | Organization or naming violation, Angular standard violation, visible mismatch with the screenshot, missing tests |
| Minor | Style, naming nit, small spacing difference, missing a11y refinement |

## Output

Reply in the chat with the report below (do not create a file unless asked).

```markdown
# Review: <BusinessDomain> / <Component>

**Verdict**: PASS | PASS WITH REMARKS | FAIL
**Scope**: <INPUT_DIR> -> <OUTPUT_DIR>

## Coverage
| Table row | Implemented in | Status |
| --- | --- | --- |
| <Level path> | <file> | OK / Missing / Partial |

## Findings
| # | Severity | File:line | Rule | Finding | Suggested fix |
| --- | --- | --- | --- | --- | --- |

## Validation
- Build: pass | fail | not run
- Tests: pass | fail | not run
- Visual check: runtime | static only
```

Verdict rules: any Blocker -> FAIL; any Major -> FAIL unless the user accepts it (then PASS WITH REMARKS); only Minor or none -> PASS (WITH REMARKS if Minor findings exist).

## Checklist

- [ ] Every row of the hierarchy table is implemented, with no extra scope.
- [ ] Files are placed and named according to `angular-organizer`.
- [ ] Dependency direction `feature -> shared -> core` is respected.
- [ ] Angular standards are followed (standalone, signals, control flow, `OnPush`, typed forms).
- [ ] Rendering matches the screenshot, including states and variants.
- [ ] Specs exist and pass; build is clean.
- [ ] Findings are listed with severity, file and suggested fix.

