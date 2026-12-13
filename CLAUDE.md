# Joe v2

Rewrite of the original Joe framework. No backward compatibility is expected: the goal is a deep refactoring of 6-year-old design choices, and challenging the existing architecture is welcome.

## Repository layout

- `Joe/` — the new framework: an npm-based Nx workspace (Angular 22, Next.js 16, Jest 30, TypeScript 6). See [Joe/CLAUDE.md](Joe/CLAUDE.md) for Nx usage rules.
- `Joe-Old/` — the original framework, **read-only reference**. Never modify it.
  - Libraries: `joe-fx`, `joe-types`, `joe-models`, `joe-viewmodels`, `joe-store-api`.
  - Extra purpose documentation: `Joe-Old/joe-fx/documentation` and `Joe-Old/joe-viewmodels/documentation`.
- `docs/spec/` — specs (`spec-NNN_<topic>.md`): the agreed behavior and requirements.
- `docs/plans/` — implementation plans (`plan-NNN_<topic>.md`) derived from specs, with checklists kept up to date as work progresses.

## Packages in `Joe/`

| Import alias | Path | Merges from `Joe-Old` | Runtime |
|---|---|---|---|
| `@joe/core` | `Joe/libs/joe/core` | `joe-fx` | Angular + Next.js (Node) |
| `@joe/types-library` | `Joe/libs/joe/library` | `joe-types` + `joe-models` | Angular + Next.js (Node) |
| `@joe/viewmodels` | `Joe/libs/joe/viewmodels` | `joe-viewmodel` + `joe-store-api` | Angular only |
| `@joe/shared-models` | `Joe/libs/shared-models` | — (composition of core + library) | Angular + Next.js |

Verification apps consuming the libraries: `Joe/apps/angular`, `Joe/apps/nextjs`.

Aliases are defined in `Joe/tsconfig.base.json` and resolve to `src/index.ts` via the `@joe/source` custom condition.

## Architecture constraints

- `@joe/core` has **no dependency on Angular** (nor RxJS), in its sources or its tests. Reactive values are created through its injected signal factory (`configureReactivity`); `@joe/viewmodels` plugs in Angular's `signal` at bootstrap.
- `@joe/types-library` must stay usable from both Angular and Next.js: it may use Angular **signals** (`@angular/core` signal/computed/effect primitives) but must not depend on Angular components, DI, HTTP, or the renderer.
- `@joe/viewmodels` may use full Angular.
- Each library exposes its public API only through `src/index.ts`.

## Testing

- Jest is the test framework. Unit tests live in a sibling `tests/` directory of each library (not next to the sources).
- core/library/shared-models: Node Jest with SWC. viewmodels: `jest-preset-angular` + Angular TestBed.
- Migrated behavior must be validated by unit tests; port relevant tests from `Joe-Old/*/test` when migrating.

## Commands

Run from `Joe/`, always through Nx with the local npm binary:

```sh
npx nx test @joe/core      # one project (names: @joe/core, @joe/types-library, @joe/viewmodels, @joe/shared-models, angular, nextjs)
npx nx run-many -t test     # all projects
npx nx run-many -t build typecheck
npx nx graph                # dependency graph
```

## Workflow

- Work is driven by spec → plan → implementation. Before a non-trivial change, read the relevant spec in `docs/spec/` and plan in `docs/plans/`; tick off plan checklist items as they are completed.
- Signal explicitly before adding any new dependency.
- The `.github/` instructions are a generic template from another project (they mention a "static corporate website" and `docs/specs/`); don't treat them as authoritative for this repo.
