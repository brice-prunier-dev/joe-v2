# Plan 005 - joe-fx views migration

Status: Implemented (viewmodels follow-ups pending)

Spec: [spec-005_joe-fx_views_migration.md](../spec/spec-005_joe-fx_views_migration.md)

Depends on: [plan-002](plan-002_joe-fx_core_types_migration.md) (view contracts), [plan-003](plan-003_joe-fx_core_migration.md) (metadata, paths, validation states, emitter, reactivity), [plan-004](plan-004_joe-fx_typedef_migration.md) (typedefs, `ElementInfo`, `propagateToParents`, index model).

## Overview

Rewrite [Joe-Old/joe-fx/src/lib/views/](../../Joe-Old/joe-fx/src/lib/views/) (8 files, 3,399 lines) into `@joe/core`. As for the typedefs (plan-004 T1), CLAUDE.md maps `joe-fx` to `@joe/core`, so the spec's `@joe/views` target becomes the `views/` folder of that package. Views need no Angular: they stay framework-free, and Angular reactivity comes through `configureReactivity` (plan-003).

A view element is a typed proxy over a JSON element (joe-fx documentation, *JOE View Element*). It reads its JSON source until edited, keeps the changes in an editor, writes them back on `endEdit()`, drops them on `cancelEdit()`, validates through its type, and publishes change sets.

| Old file | Lines | Content |
|---|---|---|
| `objview.ts` | 664 | `Objview<T>`: object view, property accessors, child view cache, tracking, notifications, assign, refresh, validation |
| `objview-editor.ts` | 311 | `ObjviewEditor<T>`: edit cache, end/cancel edit, change sets |
| `setview.ts` | 596 | `Setview<T>`: list view (extends `Array`) |
| `setview-editor.ts` | 525 | `SetviewEditor<T>`: inserted/deleted/modified items, sorted insertion, change sets |
| `mapview.ts` | 594 | `Mapview<T>`: map view (entries stored as own properties) |
| `mapview-editor.ts` | 526 | `MapviewEditor<T>`: inserted/deleted/modified keys, change sets |
| `data-info.ts` | 176 | `DataInfo`: already migrated as `ElementInfo` (plan-004 T11) |

New layout:

```text
Joe/libs/joe/core/src/lib/
|-- common/                       # plan-003 (+ ElementInfo, plan-004)
|-- typedefs/                     # plan-004
`-- views/
    |-- view-base.ts              # ViewBase: parent, tracking, notifications, validation, release, version
    |-- object-view.ts            # ObjectView<T> (was Objview)
    |-- list-view.ts              # ListView<T> (was Setview)
    |-- map-view.ts               # MapView<T> (was Mapview)
    |-- editors/
    |   |-- object-view.editor.ts # ObjectViewEditor<T>
    |   |-- list-view.editor.ts   # ListViewEditor<T>
    |   `-- map-view.editor.ts    # MapViewEditor<T>
    |-- materialize.ts            # createView, readChild: views built from handlers (replaces readAsView, view factories)
    |-- accessors.ts              # property accessors installed once per view class
    |-- changeset.ts              # change operation builders, applyChangeSet dispatch
    |-- edit-cache.ts             # UNSET sentinel, typed edit records
    `-- index.ts
```

```mermaid
flowchart LR
  Common["common/"]
  Typedefs["typedefs/"]
  Base["view-base"]
  Obj["object-view"]
  List["list-view"]
  Map["map-view"]
  Editors["editors/*"]
  Mat["materialize"]
  CS["changeset"]
  Obj & List & Map --> Base
  Obj & List & Map --> Editors
  Obj & List & Map & Editors -.->|"child views"| Mat
  Editors --> CS
  Base & Mat & CS --> Typedefs
  Base & Mat & CS & Editors --> Common
```

`typedefs/` never imports `views/` (plan-004 principle 1): the only link is `type.viewctor`, a value the views set.

## Guiding principles

1. **One way in, one way out.** Every change goes through the editor (accessor write, `$add`, `$set`, `$assign`, `applyChangeSet`), and every commit goes through one commit routine per view kind. The old views had several write paths (`push`/`splice` on the `Array` subclass, own-property writes on maps) that bypassed the edit cache.
2. **Share the behaviour, not copies of it.** Tracking, notification, root/parent navigation, validation and release are copied almost verbatim in the three views: they move to `ViewBase`. Building a child view is one function (`materialize.ts`) instead of 9 `readAsView`, 4 `assignNewViews` and 3 `$newChild` switches.
3. **No data collision.** Joe members are `$`-prefixed (plan-002 D28); data never lives in the same namespace as Joe members (map entries are no longer own properties of the view; list items are no longer array slots of the view).
4. **Typed, explicit hooks.** No reflection (`xxxChanged()` looked up by name), no `Symbol` flags stored on instances, no `'RELEASED_ITEM'` string returned as a value.
5. **Fix, then port.** Defects found while reading are listed in [Defects fixed](#defects-fixed), each with a regression test. The view-level `Joe-Old` tests (`edition`, `changeset`, view parts of `path`, `core`, `validations`) are ported.
6. **No Angular, no RxJS** (plan-003). Reactive state comes from `createSignal`.

## Proposed changes (design decisions)

Items marked ⚠ change behaviour or public API, not only names.

| # | Decision | Rationale |
|---|---|---|
| V1 | Put the views in `@joe/core` under `src/lib/views/`, re-exported from the package root | Same reasoning as plan-004 T1: `@joe/core` is the new `joe-fx`, and views depend on core and typedefs only. |
| V2 ⚠ | **Rename the classes**: `Objview` → `ObjectView`, `Setview` → `ListView`, `Mapview` → `MapView`, editors → `ObjectViewEditor`, `ListViewEditor`, `MapViewEditor` | Same vocabulary as the contracts (`IObjectViewOps`, `IListViewOps`, `IMapViewOps`, plan-002 D24) and the types (`ObjectType`, `ArrayType`, `MapType`). |
| V3 | **`ViewBase`**: abstract base class holding `#parent`, `#tracking`, `#released`, `$validation`, `$editor`, `$versionS`, and the shared members `$tracking`, `$isRoot`, `$parent`, `$root`, `$src`, `$notify`, `$validate`, `$release`, `$canSave`, `$isEditing` | Removes three copies of the same code (principle 2). Possible now that `ListView` no longer extends `Array` (V4). |
| V4 ⚠ | **`ListView` no longer extends `Array`.** It is iterable (`for…of`, Angular `@for`), exposes `$length`, `$at(i)`, `$items` (a `readonly T[]` snapshot for `find`/`filter`/`map`) and mutates only through `$add`, `$remove`, `$removeAt`, `$replace` (plan-002 D28) | An `Array` subclass exposes `push`, `splice`, `sort`, `length = 0`… which bypass the editor, and `map`/`filter` call the constructor through `Symbol.species` without a type (the old constructor returned early). |
| V5 ⚠ | **`MapView` keeps its entries in a private `Map<string, T>`**, with `$get`, `$has`, `$keys`, `$set`, `$delete` and an iterator of `[key, value]` entries. The `MAPKEY` symbol written on child views is dropped: the key of a child is its `$src.path` | Entries stored as own properties collide with the view members (a key `get`, `length`, `clear`, `keys` or `$edit` broke the view), and writing `MAPKEY` on a scalar entry throws in strict mode (B10). |
| V6 ⚠ | **Property accessors are installed once per view class**, on its prototype, the first time the class is instantiated (`accessors.ts`, cached per constructor). The constructor no longer `delete`s and redefines every property on every instance. A data property declared without `declare` (an own field that would shadow the accessor) raises an explicit error | Cheaper construction and no per-instance property definitions. The documentation already uses `declare` for view properties. |
| V7 ⚠ | **A view no longer assigns `type.viewctor`** in its constructor (the old `Objview` did `type.viewctor = this.constructor` on every construction, so the last constructed subclass won). The views register explicitly: `PersonType.viewctor = PersonView`, or `defineView(PersonType, PersonView)` which also installs the accessors (V6) | Construction must not mutate a shared type. Explicit registration is what the documentation shows. |
| V8 | **One materializer** (`materialize.ts`): `createView(type, data?, parent?)` builds the view of an element type (its `viewctor`, else the generic `ObjectView`/`ListView`/`MapView`; a union type uses `viewctor(obj)`), and `readChild(handler, value, parent, selector)` returns a scalar as is or the child view. It replaces `readAsView`, `assignNewViews`, `ArrayViewFactory.Create`, `MapViewFactory.Create` and the `$newChild` switches | Principle 2. Plan-004 T2 moved view building out of the types; this is where it lands. |
| V9 ⚠ | **Absent optional element properties read as `undefined`**: a child view is created for an absent property only when it is required (the old `readAsView` created a default child view for every absent element property). A new optional child is created with `$newChild(property)` or by assignment | The old default views made optional sub-objects invalid (their required fields were empty), which `Tobject.validate` worked around by skipping "optional pristine child views" (plan-004 deviation). The data type already says `address?: AddressView`. |
| V10 | **Typed edit caches** (`edit-cache.ts`): the `NULL_ViewElement` stub becomes a module-private `UNSET` `unique symbol` (plan-003 C13); the object cache is a `Map<string, unknown>`; the list cache tracks inserted/deleted/replaced items in `Set`s and a `Map`; the map cache holds one record per key, `{ state: 'new' \| 'upd' \| 'del', value, original }` | One record per key replaces three dictionaries and the duplicated 4 × 4 `switch` of `MapviewEditor.set`/`assign`. Falsy scalars (`0`, `false`, `''`) are no longer mistaken for absent entries (B13). |
| V11 ⚠ | **One commit routine per view kind**: `endEdit` commits children first, then writes their `$src.obj` (not the view, not the `void` result of `endEdit`), prepares new children under their final path, and clears the editor. `cancelEdit` restores the source, releases inserted views and revalidates the root once | Fixes the commit defects B1-B4, which lost or corrupted edited children. |
| V12 ⚠ | **Change sets**: every view writes `ChangeOperation`s (`'new' \| 'del' \| 'upd'`, plan-002 D20) with document paths, and `applyChangeSet` applies the three operations on the three views (the old views ignored `upd` on lists, `del` on objects, and set raw JSON as map entries). Round trip: `applyChangeSet(writeChangeSet(view))` on a fresh view of the same source gives the same `$json()` | Fixes B5-B8; makes change sets a reliable sync protocol for `joe-store-api`. |
| V13 ⚠ | **`$validate(scope, scopeRef)`** (plan-002 D28; was `validate`) runs the type validation, propagates to the parents (`propagateToParents`, plan-004 T18) and notifies. **`$validateAsync(property?)`** returns the type's `Promise` (plan-004 T17); the `delay` timer is dropped (debouncing belongs to the caller) | Contract alignment; an awaitable asynchronous validation. |
| V14 ⚠ | **`$versionS`**: a `ReadableValue<number>` (from `createSignal`) incremented on each notification, replacing the private `_ver_` counter. Angular `computed`s can depend on a single view instead of the whole view model | The counter existed already; making it reactive costs one signal per view and gives fine-grained change detection. |
| V15 ⚠ | **Property change hook**: `protected $propertyChanged(property: KeyOf<T>, value: unknown): void`, called after a write, replaces the `xxxChanged()` method looked up by name | Typed and discoverable (principle 4). One consumer in `joe-viewmodels` to migrate. |
| V16 | **Tracking** keeps its semantics (a view follows its parent unless frozen; re-enabling revalidates with `enforceState`) but uses a private `#tracking: boolean \| undefined` instead of a `Symbol` property | Principle 4. |
| V17 ⚠ | **A released view throws** an explicit error on any read or write (`#released`), instead of returning the string `'RELEASED_ITEM'` as a property value | A wrong value silently flowed into templates and validation. |
| V18 | **`$refresh(data)` / `$refreshChild(selector, data)`** prepare and link the new source with `linkInfo` (the info `obj` is read-only), release the old one with `releaseInfo`, and re-apply pending changes when `keepChanges` is set | Fixes B9, B11, B12. |
| V19 ⚠ | **Lists**: indexed object lists are kept sorted with the item type's `IndexModel.comparer()` (binary insertion); scalar lists accept duplicate values (only views are checked by identity); `$replace(index, item)` works on every list (the old `update` only handled tuples and silently did nothing otherwise); `$getByIndex(...values)` and `$indexOfPath(path)` use `buildIndexObjFromSelectorValue` + `matchesIndexObject` | Fixes B14-B16 and reuses the plan-003/004 index helpers. |
| V20 | **`$assign(value, options?)`** takes `DeepPartial<T>` and `{ root?: boolean; reset?: boolean }` instead of positional booleans; lists match assigned items by index value, maps by key, and only `reset` removes the unmatched ones | Readable call sites; behaviour kept. |
| V21 | **`$clone(parent?)`** builds `createView(type, clone(json), parent)` for every view | Fixes B17 (the old `Objview.$clone` passed the JSON as the type argument). |
| V22 | **Editors expose the `IViewEditor` contract** plus read-only queries (`changeState(item)`, `isInserted`, `isDeleted`); the edit cache is private | The old public `editCache` let callers corrupt the editor state. |
| V23 | **Events**: `$notify(event)` keeps its routing (bubble to the parent, then `info.viewmodel.notifyChanges({ type, source })`); `'silentEditing'` replaces `editingWithoutNotification` (plan-002 `ElementNotification`) | Contract alignment, no new channel (plan-002 D23). |

## Contract changes (plan-002 amendments)

Edits to `common/types/view.types.ts` (type-only).

| # | Contract | Change | Decision |
|---|---|---|---|
| W1 | `IViewElement` | Add `$versionS: ReadableValue<number>`, `$clone(parent?)`, `$validateAsync(property?): Promise<IValidationState<T>>` | V13, V14, V21 |
| W2 | `IListViewOps` | Add `$items: readonly T[]`, `$at(index)`, `$replace(index, item)`, `$getByIndex(...values)`; `$assign(value, options?)` | V4, V19, V20 |
| W3 | `IMapViewOps` | Add `$has`, `$keys`, `$delete`; iterable of `[string, T]`; `$assign(value, options?)` | V5, V20 |
| W4 | `IObjectViewOps` | `$newChild(property)` (was `$newChild(childType)`); `$assign(value, options?)` | V8, V9, V20 |
| W5 | `IViewEditor` | Add `changeState(item)`; `writeChangeSet(changeset, path?)` keeps its shape | V22 |
| W6 | New `AssignOptions = { readonly root?: boolean; readonly reset?: boolean }` | | V20 |

## Mapping: old → new

The number in brackets is how many uses `Joe-Old/joe-viewmodels` (vm) or the `joe-fx` tests (test) make of the old name.

### Classes and functions

| Old | New | Note |
|---|---|---|
| `Objview<T>` (vm 2, test 23) | `ObjectView<T>` | V2 |
| `Setview<T>` (vm 11, test 14) | `ListView<T>` | V2, V4 |
| `Mapview<T>` (test 2) | `MapView<T>` | V2, V5 |
| `ObjviewEditor`, `SetviewEditor`, `MapviewEditor` | `ObjectViewEditor`, `ListViewEditor`, `MapViewEditor` | V2, V10 |
| `DataInfo` | `ElementInfo` (done in plan-004) | |
| `ArrayViewFactory.Create` (vm 2), `MapViewFactory.Create` | `createView(type, data?, parent?)` | V8 |
| `readAsView`, `assignNewViews` (plan-004 A1) | `readChild(handler, value, parent, selector)` | V8 |
| `corelateValidationWithParents` | `propagateToParents` (plan-004) | V13 |
| `NULL_ViewElement`, `cacheValueAsValue` | `UNSET` sentinel (module-private) | V10 |
| `freezedSym`, `setfreezedSym`, `mapfreezedSym` | `#tracking` | V16 |
| `MAPKEY` | `$src.path` | V5 |

### View members

| Old | New | Note |
|---|---|---|
| `validate(scope, scopeRef, raiseNotif)` (test 9) | `$validate(scope, scopeRef)` | V13, D28 |
| `validateAsync(property, delay)` | `$validateAsync(property?)` | V13 |
| `add`, `remove`, `removeAt`, `update` (vm 2, test 9) | `$add`, `$remove`, `$removeAt`, `$replace` | V19, D28 |
| `length`, `contains`, index access `list[i]` | `$length`, `$items.includes`, `$at(i)` | V4 |
| `get`, `tryGet`, `set`, `keys`, `keyOf`, `clear` | `$get`, `$get`, `$set`/`$delete`, `$keys`, `$src.path` of the child, — | V5 |
| `$containsScalars()` (map method) / getter (list) | `$containsScalars` getter on both | V5 |
| `$assign(value, isRootAssign, reset)` (test 10) | `$assign(value, { root, reset })` | V20 |
| `$newChild(childType)` (object), `$newChild(initData)` (list) (test 7) | `$newChild(property)` (object), `$newChild(initData?)` (list, map) | V8, V9 |
| `$edit(withTracking, doNotification)` | same | |
| `$refresh(data, keepChanges)`, `$refreshChild` | same, fixed | V18 |
| `$getByIndex` (test 8), `$indexOfPath` | same, on the index helpers | V19 |
| `$clone` | same, fixed | V21 |
| `onViewChanged` | — (plan-002 D23) | |
| `xxxChanged()` (vm 1) | `$propertyChanged(property, value)` | V15 |
| `_ver_` | `$versionS` | V14 |
| `editCache` (public) | private | V22 |
| `itemChangeState`, `isInsertedItem`, `isDeletedItem`, `isModifiedItem` | `changeState(item)`, `isInserted`, `isDeleted` | V22 |
| `MapviewEditor.assign` (duplicate of `set`), `cancel(property)`, `validate()` (returns `undefined`) | — | Dead code |

## Sketches

Illustrative only.

### Declaring a view

```ts
export class AddressView extends ObjectView<AddressData> implements AddressData {
  declare oid: string;
  declare city: string;
  declare info: AddressInfoRegView | AddressInfoDepView;

  constructor(data?: DeepPartial<AddressData>, parent?: IViewElement) {
    super(AddressType, data, parent);
  }

  protected override $propertyChanged(property: KeyOf<AddressData>): void {
    if (property === 'city') {
      this.$validateAsync('city');
    }
  }
}
defineView(AddressType, AddressView); // AddressType.viewctor = AddressView + accessors

export class SocietyView extends ObjectView<SocietyData> implements SocietyData {
  declare oid: string;
  declare addresses: ListView<AddressView>;
  constructor(data?: DeepPartial<SocietyData>, parent?: IViewElement) {
    super(SocietyType, data, parent);
  }
}
defineView(SocietyType, SocietyView);
```

### Editing

```ts
const view = new SocietyView(json);
const main = view.addresses.$getByIndex('sg-main')!;
main.city = 'PARIS';                 // editor created, property validated, 'dataChanged' raised
view.addresses.$add(view.addresses.$newChild({ oid: 'sg-new', kind: 'new', city: 'LYON', street: 'x', info: { region: 'R' } }));

const changes: ChangeSet = [];
view.$editor?.writeChangeSet(changes);
// [{ op: 'upd', path: '$>addresses>(sg-main)', selector: '*', value: { city: 'PARIS' }, … },
//  { op: 'new', path: '$>addresses', selector: '(sg-new)', value: { … }, … }]
view.$endEdit();                     // JSON source updated, editors released
```

### Materializer

```ts
export function readChild(handler: IPropertyHandler<unknown>, value: unknown, parent: IViewElement, selector: string): unknown {
  if (handler.kind === 'scalar') return value;
  if (isBlank(value)) return handler.required ? createView(handler.def as ElementType, undefined, parent, selector) : undefined;
  return createView(handler.def as ElementType, value as object, parent, selector);
}
```

## Defects fixed

| # | Old location | Defect | Fix |
|---|---|---|---|
| B1 | `objview-editor.ts` `endEdit` | An assigned child view still editing is committed with `valueObj = value.$editor.endEdit(...)`, which returns `void`: the property is written `undefined` | V11 |
| B2 | `mapview-editor.ts` `endEdit` | Every editing entry is written as the `void` result of `endEdit` (all edited entries wiped); inserted entries are written as views, not JSON; modified keys are read from `inserted` | V11 |
| B3 | `mapview-editor.ts` `endEdit` | `JoeLogger.indent()` without `unindent()`: the log indentation grows on every commit | V11 |
| B4 | `mapview-editor.ts` `cancelEdit` | Reassigns the editor's own `_keys`, not the view's: the view keeps inserted keys after a cancel | V5, V11 |
| B5 | `setview-editor.ts` `writeChangeSet` | A deleted indexed item is written with `value: deleletedView.$json` (the function, not its result) | V12 |
| B6 | `mapview-editor.ts` `writeChangeSet` | Modified entries are written only when there are deletions (`delKeys.some(d => d !== s)` is false for an empty list); an inserted editing entry is written twice | V12 |
| B7 | `objview-editor.ts` `writeChangeSet` | A deleted child is written with the relative `src.path` instead of the document path | V12 |
| B8 | `*-editor.ts` `_applyChange` | `del` is ignored on objects, `upd` on lists; maps set the raw JSON value as an entry instead of a view | V12 |
| B9 | `setview.ts`, `mapview.ts` `$refreshChild` | The scalar test is inverted (`if (!containsScalars) return`): object entries are never refreshed, and scalar entries crash on `$src` | V18 |
| B10 | `mapview.ts` constructor | `entity[MAPKEY] = p` on a scalar entry throws in strict mode: maps of scalars cannot be viewed | V5 |
| B11 | `mapview.ts` `$release`, `$refresh` | Use the browser globals `self` and `parent` (`clearTypeInfo(self)`, `if (!parent)`) instead of the view | V3, V18 |
| B12 | `objview.ts` `$refreshChild` | Calls `otype.prepare(obj, data, property)` with the parent type and swapped arguments | V18 |
| B13 | `mapview-editor.ts` `changeState` | Truthiness checks: an entry `0`, `false` or `''` is seen as absent | V10 |
| B14 | `setview.ts` constructor | A tuple list is never filled (`if (!atype.isTuple)` guards the whole fill) | V8, V19 |
| B15 | `setview-editor.ts` `add` | A scalar list cannot hold the same value twice (`indexOf > -1` returns early) | V19 |
| B16 | `setview-editor.ts` `update` | Only tuples are updated; other lists ignore the call silently | V19 |
| B17 | `objview.ts` `$clone` | `new viewctor(this.$src.obj, cloneObj, parent)`: the source is passed as the data and the clone as the parent | V21 |
| B18 | `mapview.ts` `$newChild` | A map child view is created from `[]` instead of `{}` | V8 |
| B19 | `objview.ts` constructor | `type.viewctor = this.constructor` on every construction: constructing a subclass reassigns the type's view | V7 |
| B20 | `setview.ts` constructor | `(this as any)[setfreezedSym] === undefined;` is a comparison, not an assignment (dead statement) | V16 |

## File impact

| File | Change |
|---|---|
| `Joe/libs/joe/core/src/lib/views/**` | Create (see layout) |
| `Joe/libs/joe/core/src/lib/common/types/view.types.ts` | Contract amendments W1-W6 |
| `Joe/libs/joe/core/src/index.ts` | Re-export `./lib/views/index.js` |
| `Joe/libs/joe/core/tests/views/**` | Create; view fixtures ported from `Joe-Old/joe-fx/test/_type-*.ts` (society, address, person, API with a tuple list, employee) on top of the plan-004 type fixtures |
| `docs/plans/plan-002_…md`, `plan-004_…md` | Note the amendments and close the spec-005 follow-ups |

No new dependency.

## Implementation checklist

1. [x] Review and accept decisions V1-V23 and amendments W1-W6 (accepted by the "implement" request).
2. [x] Contract amendments W1-W6 (see deviations for the extra members); the plan-002 view type tests still pass (every view member is `$`-prefixed).
3. [x] `edit-cache.ts`, `accessors.ts` (V6, V10), with tests (accessors on the prototype, `declare` check).
4. [x] `view-base.ts` (V3, V13, V14, V16, V17, V23), tests: tracking inheritance and freeze, notification bubbling to the parent and the view model, `$versionS`, release.
5. [x] `materialize.ts` (V8, V9), tests: generic views, registered views, union variant, list, tuple, map; absent required child.
6. [x] `ObjectView` + `ObjectViewEditor` (V6, V7, V11, V15, V20, V21), tests: read through, edit, rollback of a property, end/cancel edit, assigned child view committed (B1), `$propertyChanged`, `$clone` (B17), local end edit.
7. [x] `ListView` + `ListViewEditor` (V4, V19), tests: iteration, sorted insertion, duplicates in scalar lists (B15), `$replace` (B16), tuple lists (B14), remove/re-add rollback, cancel restores order, commit in place.
8. [x] `MapView` + `MapViewEditor` (V5, V10), tests: reserved keys (`get`, `length`, `$edit`), scalar maps (B10, B13), end edit (B2), cancel (B4), object child (B18).
9. [x] Change sets (V12), tests: write then apply round trip on lists, tuple lists, objects, object maps and scalar maps (B5-B8); `new` for a new root.
10. [x] `$refresh` / `$refreshChild` (V18), tests B9, B12, child refresh, `keepChanges`.
11. [x] Validation on views (V13): view cases of `validations.test.ts`; parents receive child errors through `errorsS`; frozen view; `$validateAsync` awaited.
12. [x] Port `edition.test.ts`, `changeset.test.ts`, the view parts of `path.test.ts` and the `$getByIndex` cases of `core.test.ts`.
13. [x] `views/index.ts` wired into `src/index.ts`; no import side effect (the plan-004 side-effect test still passes).
14. [x] Run `npx nx run-many -t build typecheck test`, whole workspace (core: 286 tests, 71 in `tests/views/`).
15. [x] Update plan-002/plan-004; the viewmodels follow-ups are unchanged (below).

## Implementation notes (deviations)

Layout as planned, plus `views/internal.ts` (symbol-keyed members shared by views and editors: commit, rollback, apply, relink...) and `views/editors/view-editor.ts` (editor base class). The editors are thin: the views hold their edit caches privately and hand them to their editor.

- **`IViewElement<T = any>`**: a bare `IViewElement` means "any view". `IValidationState<T>` is invariant in `T`, so a typed view (`AddressView`) was not assignable to `IViewElement<unknown>`, which broke `createView<AddressView>()`, `ViewConstructor` and `ListView<AddressView>`.
- **Extra contract members** (beyond W1-W6): `$newChild(property, initData?)` on objects; `$refresh(data, keepChanges?)` on the three views; `$containsScalars` and `$length` on map views; `IViewEditor.changeState(member)` takes a property, an item or a key. `ListView` and `MapView` extend an untyped `ViewBase` (their `T` is the item type).
- **Sorted insertion** inserts before the first greater item (linear scan) instead of a binary search: the source order of an indexed list is not necessarily sorted, and the linear scan keeps an item at its place when it is removed and assigned again. Only lists of indexed object items are sorted; tuples and positional lists append.
- **Positional lists write one `upd *`** with all their items (scalar lists, tuple lists, non indexed object lists): position selectors shift on every change, so per-item operations would not replay reliably. Indexed lists write `del`/`new` by index selector, then the changes of their kept items.
- **A new root writes a single `new`** at `$` (its JSON), which `applyChangeSet` assigns: this is what the ported "re-apply after create" test needs.
- **`endEdit` keeps the validation state** (the old views cleared it): it still describes the committed data. `cancelEdit` revalidates the document with `enforceState`.
- **A required element read while absent is written by the parent commit** (its default view was materialized and may have been edited).
- **The `declare` check runs in `createView`**: a constructor cannot see the fields its subclass defines after `super()`. A view built with `new XView()` is not checked. The Jest SWC config compiles fields as assignments (`loose`), so the test reproduces the define semantics of the tsc build explicitly.
- **A child `$refresh`** delegates to the parent's `$refreshChild`, which relinks the existing child view in place (its identity is kept); the old child source is unprepared.
- **Map views**: a blank (`null`/`undefined`) value deletes the entry; an empty string is a value (required error), as for any required item.
- **`$validateAsync`** resolves to `$validate()` on list and map views (only object types have asynchronous rules).
- **A view cannot be the source of another view** (the constructor throws; use `$clone()`).
- **Core tweaks**: the path resolver reads list views with `$at` and writes them with `$replace`; `entriesOf` iterates map views; the map type validates a `property` scope through the entries (no `in` on the view).
- No new dependency.

## Test plan

Tests live in `Joe/libs/joe/core/tests/views/` (Node Jest + SWC). Reactivity uses the default signal factory, and a counting factory where publication counts matter (as in plan-003). A fake `IElementContext` records the events a view model would receive.

| Area | Ported from `Joe-Old/joe-fx/test` | New |
|---|---|---|
| Edition | `edition.test.ts`: new child is detached, added child path is its index, cancel restores Society SG and Person BP, API adds an operation (tuple list), assign equals view (object, map), refresh, assign restores at the same index | Rollback of a property, assigned child view committed, optional child absent |
| Change sets | `changeset.test.ts`: read after update, read after creation, re-apply with update, re-apply after create | Round trip on lists and maps, deletions, scalar maps |
| Paths | `path.test.ts`: view paths of "SG society", indexed object views write `$>addresses>(sg-main)`, assign equals view | Paths after insertion, removal and re-insertion |
| Index search | `core.test.ts`: get address by index, get operation by index (tuple list) | `$indexOfPath`, composite index |
| Validation | `validations.test.ts`: invalid child address on a view, more than 4 addresses, removed invalid address | Parents updated through `errorsS`, async validation |
| Collections | — | Reserved map keys, falsy scalars, duplicates, sorted insertion, `$replace` |
| Base | — | Tracking freeze/unfreeze, notifications, `$versionS`, released view throws |

## Follow-ups (outside this plan)

- **viewmodels (`@joe/viewmodels`):** `provideJoe()` calls `configureReactivity({ signal })` (plan-003 follow-up); `ListViewModel` builds its model with `createView(arrayType, data)` instead of `viewctor(data, arrayType)` / `ArrayViewFactory.Create`; `BaseModel.onChanged` (`Subject<ElementEvent>`) becomes an `IEmitter`; the `xxxChanged()` consumer moves to `$propertyChanged`; `Setview<V>` → `ListView<V>`.
- **`@joe/types-library`:** the `t` catalog of types (plan-004 follow-up) may also offer generic views for its collection types.
- **`joe-store-api`:** consume the corrected change sets (V12): `op` is `'new' | 'del' | 'upd'` and `typeName` replaces `$type`/`type` (plan-002 D20).
