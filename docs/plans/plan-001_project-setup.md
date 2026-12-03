# Plan 001 - Joe Project Setup

Status: Implementing

## Overview
Create an npm-based Nx workspace under `Joe/` with `@joe/core`, `@joe/types-library`, `@joe/viewmodels`, and `@joe/shared-models`. Core/library may use Angular signals but must remain compatible with Jest.js and avoid Angular component, DI, HTTP, or renderer dependencies.

## Repository layout

```text
Joe/
|-- apps/
|   |-- angular/                    # Latest Angular verification app
|   `-- nextjs/                     # Latest Next.js verification app
|-- libs/
|   |-- shared-models/
|   |   |-- src/
|   |   `-- tests/
|   `-- joe/
|       |-- core/
|       |   |-- src/
|       |   `-- tests/
|       |-- library/
|       |   |-- src/
|       |   `-- tests/
|       `-- viewmodels/
|           |-- src/
|           `-- tests/
|-- jest.config.ts
|-- jest.preset.js
|-- package.json
|-- package-lock.json
|-- nx.json
`-- tsconfig.base.json
```

```mermaid
flowchart LR
  Angular["Latest Angular app"] --> VM["@joe/viewmodels"]
  Next["Latest Next.js app"] --> Library["@joe/types-library"]
  Angular --> Models["@joe/shared-models"]
  Next --> Models
  Models --> Core["@joe/core"]
  Models --> Library
  VM --> Core
  VM --> Library
  Core -->|Angular signals + Jest.js| Jest["Jest.js tests"]
```

## File impact

| File | Change | Reason |
|---|---|---|
| Root Nx, npm, Jest, TypeScript config | Create workspace configuration | Strict aliases and package boundaries |
| `Joe/libs/joe/core/src/**`, `tests/**` | Create `@joe/core` | Shared Angular-signal primitives |
| `Joe/libs/joe/library/src/**`, `tests/**` | Create `@joe/types-library` | Refactored types and models |
| `Joe/libs/joe/viewmodels/src/**`, `tests/**` | Create `@joe/viewmodels` | Angular viewmodels and store API |
| `Joe/libs/shared-models/src/**`, `tests/**` | Create shared composition library | Depends on core and types-library |
| `Joe/apps/angular/**` | Create Angular verification app | Verify Angular consumption |
| `Joe/apps/nextjs/**` | Create Next.js verification app | Verify Next.js consumption |
| `Joe/jest.config.ts`, `jest.preset.js` | Configure Jest | Shared unit-test runtime |

## Implementation checklist

1. [x] Establish an npm Nx workspace with strict TypeScript and package aliases.
2. [x] Scaffold Angular, Next.js, core, library, viewmodels, and shared-model projects.
3. [x] Place unit tests in sibling `tests/` directories for core, library, viewmodels, and shared-models.
4. [x] Pin mutually compatible Angular 22.2.7/Next.js 16.4.6 versions.
5. [x] Verify Angular signals through Jest.js in core and library tests.
6. [ ] Add migration inventory from all `Joe-Old` libraries.
7. [ ] Port core behavior and tests from `joe-fx`.
8. [ ] Merge `joe-types` and `joe-models` behavior into `@joe/types-library`.
9. [ ] Merge viewmodel/store behavior into `@joe/viewmodels`.
10. [x] Verify Angular and Next.js consumer builds.
11. [ ] Enable source maps and breakpoint debugging.
12. [x] Run the initial build, test, typecheck, sync, and dependency graph acceptance gate.

## Test plan

| Criterion | Verification |
|---|---|
| Package aliases exist | TypeScript/Jest imports for all `@joe/*` names |
| Core/library run outside Angular | Jest and Next.js Node consumption |
| Angular signals work in Jest.js | Signal/computed updates and cleanup |
| Angular viewmodels work | Angular TestBed component tests |
| Shared models compose packages | Tests import core and library |
| Apps compile | Angular and Next.js builds |
| Legacy behavior is migrated | Tests mapped to migration inventory |
| Continuous validation passes | Nx build, test, typecheck, and dependency checks |

**Test framework:** Jest.js. Angular viewmodels use Jest-Preset-Angular and Angular TestBed; core/library use Node Jest/SWC.
