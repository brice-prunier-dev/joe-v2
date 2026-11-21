# joe-viewmodels

![JOE logo](./additional-img/joe.png)

Typed, lifecycle-aware ViewModels for Angular applications.

`joe-viewmodels` helps you manage rich domain models (load/edit/validate/save/release) with explicit runtime lifecycle and dependency tracking.

> [!IMPORTANT]
> This package is built around **identity + lifecycle**. A ViewModel is resolved by its class and `query`, then managed by `ViewModelManager` through `RuntimeEntry` metadata.

## Why this library

- Handle complex object graphs without flattening your business model.
- Keep UI state and domain state synchronized.
- Preserve editing contexts across navigation.
- Use built-in runtime lifecycle (`current`, `dependent`, `static`) with automatic GC.
- Work naturally with Angular signals (`modelS`, `loadedS`, `runningS`, `editingS`).

## Core concepts

- **RuntimeEntry**: lifecycle metadata for one runtime context instance.
- **Query**: identity payload for resolving a ViewModel instance.
- **ViewModelManager**: singleton orchestrator that resolves, caches, links dependencies, and garbage-collects contexts.

Useful query helpers:

- `queryById(id)`
- `queryList(context?)`
- `queryNew(context?)`
- `queryDefault`
- `queryDefaultFor(context)`

## ViewModel flavors (clear typology)

There are two main dimensions: **model representation** and **runtime role**.

### 1) Representation flavors

| Flavor | Base class | Use when | Notes |
| --- | --- | --- | --- |
| Detail (data only) | `DetailDataModel<T>` | You need one object, mostly read-oriented | Lightweight, typed model lifecycle |
| List (data only) | `ListDataModel<T>` | You need a list of DTO-like objects | Includes sorting and paging helpers |
| Detail (editable view) | `DetailViewModel<T, V>` | You need business behavior, edit/cancel/save, changesets | `V` is a `ViewElement` (`Objview`) |
| List (editable view) | `ListViewModel<T, V>` | You need editable list views with validation and save/cancel flags | `Setview<V>` model |
| Local searchable list | `SearchableLocalListDataModel<T>` | Search over an already loaded in-memory list | Override `matches(query, item)` |
| Remote searchable list | `SearchableRemoteListDataModel<T>` | Server-side search + paging/sorting | Debounced query pipeline |
| String list | `StringListDataModel` | Specialized list of strings | Simple sorted string handling |
| Remote searchable string list | `StringSearchableRemoteListDataModel` | Remote search for string collections | Paging-aware string search |

### 2) Runtime lifecycle flavors

| Runtime flavor | Manager API | Behavior |
| --- | --- | --- |
| Current context | `resolveCurrentDataContext` | Becomes active/current in an outlet |
| Dependent context | `resolveDependentDataContext` | Attached to a parent context dependency graph |
| Static context | `resolveStaticDataContext` | Kept as static/cached runtime context |
| Child detail context | `resolveChildDataContext` | Resolves a detail VM from a child element source |

## Which flavor should I choose?

- Start with **`DetailDataModel` / `ListDataModel`** if you only need typed state + lifecycle.
- Move to **`DetailViewModel` / `ListViewModel`** when you need editing workflows (`$isEditing`, `$canSave`, changesets, persistence hooks).
- Use **local searchable** models when data is already loaded.
- Use **remote searchable** models when backend paging/sorting/search is required.
- Use **static contexts** for shared referentials; **dependent contexts** for parent-child business flows.

## Minimal usage

```ts
import {
  ViewModelManager,
  queryById,
  queryDefault,
  DEFAULT_OUTLET,
} from 'joe-viewmodels';

const manager = ViewModelManager.INSTANCE;

const catalogVm = manager.resolveStaticDataContext(CatalogListVm, queryDefault);
const customerVm = manager.resolveCurrentDataContext(CustomerDetailVm, queryById('af'), DEFAULT_OUTLET);
const priceRulesVm = manager.resolveDependentDataContext(PriceRulesVm, queryById('af'), customerVm);
```

> [!TIP]
> Keep queries explicit and stable. In this architecture, query consistency is what keeps cache hits predictable.

## Architecture snapshot

![JOE app architecture](./additional-img/joe-app-architecture.png)

## More docs

- Typology and concepts: `./additional-doc/viewmodel/viewmodel-02-typology.md`
- Extended generated docs: `./documentation/index.html`

