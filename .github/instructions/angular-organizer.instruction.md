---
description: 'Angular-project organization'
applyTo: '**/*.ts, **/*.html, **/*.scss, **/*.css'
---

# Angular Project folder organization

The reference feature layout is `front/src/app/bia`. New features and refactors must follow it.

## Global structure under `front/src/app`

```text
app/
  app.component.ts            # root component
  app.routes.ts               # root routes, lazy-load each feature via its <feature>.routes.ts
  toolbar.component.ts        # app shell pieces
  core/                       # app-wide singletons and building blocks (no feature knowledge)
  shared/                     # reusable UI and helpers shared by several features
  <feature>/                  # one folder per business feature (bia, incidents, rcsa, ...)
```

### `core/`

App-wide, feature-agnostic code that is instantiated once or used everywhere. It must not import from `shared/` or from any feature.

```text
core/
  authentication/   # Okta provider, interceptor, config
  components/       # app-level components (e.g. notification)
  decorators/       # property decorators
  dialogs/          # generic dialogs (confirm)
  directives/       # generic directives (monetary input)
  models/           # base models and forms (item-data, data-doc, monetary, currency, external-ref)
  pipes/            # generic pipes
  services/         # singleton services (notification, confirm, user preferences)
  utils/            # pure helpers: `<topic>.utils.ts`
  title-prefix.ts
```

### `shared/`

Reusable pieces used by two or more features, with a UI or business flavour. May import from `core/`, never from a feature.

```text
shared/
  attachments/      # attachment model, form, service, list/upload/preview components
  components/       # reusable components and form controls, one folder per component
    grid-renderers/ # AG Grid cell renderers, one folder per renderer
  keyboard-nav/     # keyboard navigation helpers (with index.ts barrel)
  services/         # shared services and stores
  user.service.ts
```

### Placement rules

| Code | Where |
| --- | --- |
| Used by a single feature | In that feature folder |
| Used by several features, UI or business related | `shared/` |
| App-wide singleton, infrastructure, generic helper, base model | `core/` |
| Depends on a feature | Never in `core/` or `shared/` |

Dependency direction: `feature -> shared -> core`. Features must not import from each other; promote the common code to `shared/` (or `core/` if generic) instead.

## Feature structure (reference: `bia/`)

```text
<feature>/
  <feature>.routes.ts       # feature routes, lazy-loaded from app.routes.ts
  pages/                    # routed components, `<name>.page.ts`
    <sub-flow>/             # page group (e.g. new-bia/new-bia-step-1.page.{ts,html,scss,spec.ts})
  <feature>-detail/         # detail view and its sub-components
  controls/                 # form controls and their styles (`_<feature>-controls.scss`)
  dialogs/                  # one folder per dialog (`<name>-dialog/<name>-dialog.component.*`)
    _<feature>-dialogs.scss # shared dialog styles
  models/                   # data models, forms, referentials
  pipes/                    # feature pipes (`<name>.pipe.ts` + spec)
  services/                 # feature services and resolvers
```

Create only the sub-folders the feature needs.

## Naming conventions

| Kind | File name |
| --- | --- |
| Routed page | `<name>.page.ts` (+ `.html`, `.scss`, `.spec.ts`) |
| Component | `<name>.component.ts` |
| Dialog | `<name>-dialog.component.ts` in its own folder |
| Custom form control | `<name>.control.ts` |
| Service | `<name>.service.ts` |
| Resolver | `<name>.resolver.ts` |
| Pipe | `<name>.pipe.ts` |
| Data model (API shape) | `<name>-data.model.ts` |
| UI/domain model | `<name>.model.ts` |
| Reactive form definition | `<name>.form.ts` |
| Referential (static lists) | `<name>.referential.ts` |
| Utility | `<topic>.utils.ts` |
| Partial styles | `_<name>.scss` |
| Tests | `<name>.spec.ts` next to the file under test |

## Rules

- Use kebab-case for folders and files; one component, service or pipe per file.
- Keep a component's `.ts`, `.html`, `.scss` and `.spec.ts` together in the same folder.
- Co-locate spec files with the code they test.
- Pages (`pages/`) orchestrate; reusable UI belongs in `controls/`, `dialogs/` or `shared/components/`.
- Do not create catch-all barrels; use an `index.ts` only for cohesive helper sets (e.g. `shared/keyboard-nav`).
