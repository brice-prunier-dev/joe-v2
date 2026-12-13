# Plan 002 - joe-fx core types migration

Status: Implemented (follow-ups pending in later plans)

Spec: [spec-002_joe-fx_core_types_migration.md](../spec/spec-002_joe-fx_core_types_migration.md)

## Overview

Rewrite [Joe-Old/joe-fx/src/lib/core/types.ts](../../Joe-Old/joe-fx/src/lib/core/types.ts) (756 lines, 72 exports) into `@joe/core` as a `types/` directory with three type-only modules and an index:

```text
Joe/libs/joe/core/src/lib/common/types/
|-- core.types.ts      # signal-like values, JSON, scalars, utility types, validation contracts
|-- typedef.types.ts   # Joe type definitions (Def = data) and runtime types (Type = behaviour)
|-- view.types.ts      # view elements, editors, change sets, element context and events
`-- index.ts           # re-exports the three modules
```

`Joe/libs/joe/core/src/index.ts` re-exports `./lib/common/types/index.js`.

The spec originally named the middle file `typedef-types.ts`. It is `typedef.types.ts`, so that all three files share the `*.types.ts` suffix.

```mermaid
flowchart LR
  Core["core.types.ts"]
  Typedef["typedef.types.ts"]
  View["view.types.ts"]
  Typedef --> Core
  View --> Core
  Typedef <-.->|"import type only"| View
```

`typedef.types` and `view.types` reference each other (a type builds views, a view knows its type). This cycle is safe because every import between them is `import type`, which is erased at compile time.

## Guiding principles

1. **Type-only modules.** The three files contain only `export type`, with no runtime values. The old file mixed in runtime code (`EVENT_*` factories and `NULL_ValidationState`). Runtime code moves to the module that owns the behaviour. See [Runtime values](#runtime-values-moved-out).
2. **`type` instead of `interface`.** Contracts with methods are written as object types. Classes can still `implements` them.
3. **No framework types in contracts.** Contracts use `ReadableValue<T>` and `WritableValue<T>` in place of Angular `Signal` and RxJS `Observable` (for example `modelS: ReadableValue<Ref<V>>`). Angular signals satisfy them structurally, so `@joe/core` keeps using Angular signals internally but does not expose them in its types. This also removes the RxJS dependency from the contracts (RxJS is not a dependency of `@joe/core` today).
4. **Literal unions instead of enums.** Enums used in contracts become string-literal unions, which are erasable, readable in JSON change sets, and easy to narrow. A later enums plan supplies `as const` companion objects where code needs named constants.
5. **Separate data from behaviour.** `XxxDef` is plain, readonly, serialisable data (close to JSON Schema). `IXxxType` is the runtime object, built as `XxxDef` plus behaviour.
6. **Generics that carry `T`.** Definitions and views are checked against the TypeScript data type (`ObjectDef<PersonData>` rejects a property name that is not in `PersonData`, or a number def on a string property).
7. **`readonly` by default** on definitions, change items and messages.
8. **Remove dead code.** 20 of the 72 exports have no consumer anywhere in `Joe-Old`, and many more have a single consumer. Dead exports are dropped, and near-duplicates are merged into one generic type.
9. **Naming conventions** (spec rules):
   - **Interfaces start with `I`**, even when declared with `type`. An interface is an object contract: it declares methods or is implemented by a class (`IViewElement`, `IObjectType<T>`, and `IElementMessage`, which `RuntimeMessage` implements). The following are not prefixed: plain data shapes (`StringDef`, `ObjectDef<T>`, `ChangeOperation`, `EditCache<T>`, `ElementEvent`, `Ref<T>`), unions and aliases (`Json`, `AnyDef`, `ChangeOp`, `AnyType`), function types (`ReadableValue<T>`, `Accessor<T>`, `Comparer<T>`) and utility types (`DeepPartial<T>`).
   - **Signal-typed properties end with `S`**. This applies to properties typed as `Signal`, `ReadableValue` or `WritableValue` (`modelS`, `errorsS`).
   - **`Ref<T>`** replaces `Mutable<T>` (D2).
   - **View element members start with `$`** (D28). Every getter, setter and method of `IViewElement`, `IObjectViewOps`, `IListViewOps` and `IMapViewOps` is `$`-prefixed. `IViewEditor` (an aggregation of a view element), `IElementInfo` and `IElementContext` keep plain member names.

## Proposed changes (design decisions)

Each decision can be reviewed separately. Items marked ⚠ change behaviour or semantics, not only names.

| # | Decision | Rationale |
|---|---|---|
| D1 | Introduce `ReadableValue<T> = () => T` and `WritableValue<T> = ReadableValue<T> & { set; update }` | Signal-shaped contracts with no Angular import. `Signal<T>` and `WritableSignal<T>` are assignable to them. Plain functions can be used in tests and in Next.js. |
| D2 | Rename `Mutable<T>` → `Ref<T> = { readonly value: T }`. The helper `asMutable()` becomes `asRef()` (type-helpers follow-up) | Same pattern as before: every update creates a new `Ref` instance, so a `Signal<Ref<T>>` recomputes even when the wrapped object was mutated in place and its reference did not change. |
| D3 | Merge the nine `XxxAccessor` / `XxxListAccessor` types into `Accessor<T>` and `ValueOrAccessor<T>` | Seven of them have no consumer. One generic type replaces them all. |
| D4 | Replace `StringMap<T>` with `Record<string, T>` | It is the built-in equivalent. |
| D5 ⚠ | Replace `PartialData<T>` with a correct `DeepPartial<T>` | `T[P] extends Object` also matches functions and `Date`, and arrays are not recursed element-wise. |
| D6 | Merge `JsonScalar` into `Scalar`, and drop `ScalarObj` (unused) | The two types were identical. Dates are strings with patterns in Joe. |
| D7 ⚠ | Make `Json` strict: `JsonObject = { [k: string]: Json \| undefined }`, with no top-level `undefined`. Rename `JsonObj` to `JsonObject` and add `JsonArray` | `undefined` is not JSON. Allowing it only on optional properties matches what `$json()` produces. |
| D8 | Express definitions as a discriminated union on `type` (`AnyDef`), with a shared `DefBase<K>` (`type`, `title`, optional `description`) | Narrowing replaces the `isScalar` and `containsScalars` checks done by hand. |
| D9 ⚠ | Fix the required/optional mismatches in definitions: `NumberDef.pattern`, `ArrayDef.minlength/maxlength` and `MapDef.minlength/maxlength` become optional | The `Tnumber`/`Tarray` constructors already default them. Every literal definition had to supply them anyway. |
| D10 | Split `TupleDef` from `ArrayDef` by the shape of `items` (`AnyDef` vs `readonly AnyDef[]`). Infer the tuple element types | Replaces the runtime `isTuple` check on `AType` with a type-level one. |
| D11 | Type `ObjectDef<T>.properties` as `{ [K in keyof T]?: DefOf<T[K]> }`, where `DefOf<V>` maps `string` to a string def, `number` to a number def, arrays to array defs, and so on | Compile-time check that the definition matches the data interface. Replaces `PartialPropertiesDef` and `PropertiesDef`. |
| D12 | Type `ObjectDef<T>.required` as `readonly RequiredKeys<T>[]` | Only keys that are non-optional in `T` can be listed. The docs example `required: ['lastName','lastName']` hints at the class of error this prevents. |
| D13 | Type `IndexDef<T>.id/sort/rev` as `IndexKey<T> = (keyof T & string) \| \`${string}>${string}\`` | Top-level keys are checked. Nested Joe paths (`name>lastName`) stay allowed. |
| D14 | Rename runtime types: `AType` → `IArrayType`, `OType` → `IObjectType`, `MType` → `IMapType`, `XType` → `IUnionObjectType`. Add `IStringType`, `INumberType`, `IBooleanType`, and the unions `ScalarType`, `ElementType` and `AnyType` | Readable names. Scalar runtime types were missing, so code used `AnyDef & BaseType`. |
| D15 | Collapse `BaseType`, `BaseTypeBehaviour`, `BaseElementType`, `ElementTypeBehaviour` and `IndexableType` into `ITypeBehaviour`, `IElementTypeBehaviour` (which now includes `fillValidationSummary`, previously repeated three times) and `IIndexable` | Five base contracts become three, without duplicated members. |
| D16 | Merge `Property`, `ArrayItemProperty` and `MapProperty` into `IPropertyHandler<S>`, where `S` is the selector (`void` for an object property, `number` for an array item, `string` for a map entry). Drop `ScalarProperty` and `BaseProperty` (no consumer) | The three types differed only in the type of the selector argument. |
| D17 | Merge the five constructor aliases (`ArrayTypeConstructor` … `UnionObjectTypeConstructor`, `Objview/Setview/MapviewConstructor`) into `TypeConstructor<D, T>` and `ViewConstructor<V, D>` | They had identical shapes. |
| D18 | Move `getIndexObjFromValue` and `getType` out of `UnionObjectDef`. Definitions keep only data plus a `resolve(obj)` discriminator function | Moves behaviour out of the definition. `resolve` is the only function that has to stay. |
| D19 | Turn the enums used in contracts into unions: `PropertyKind` (`'scalar'\|'object'\|'list'\|'tuple'\|'map'`), `ValidationScope`, `MessageSeverity`, `ChangeOp` (`'new'\|'del'\|'upd'`), `ElementNotification` and `ModelNotification` | See principle 4. The `none` member of `EStateChanges` is removed from `ChangeOp`, because a change entry is never `none`. |
| D20 ⚠ | Make `ChangeItem` the discriminated union `ChangeOperation` on `op`. Merge `type` and `$type` into `typeName` | `$type` and `type` are always given the same value in the editors (`objview-editor.ts:207-291`). |
| D21 | Make `IElementMessage` (getters only) a readonly data contract with plain fields, and fix the `qualier` typo (`qualifier`). Rename `IRuntimeSummary` to `IValidationSummary` | Plain data that is easy to serialise and compare in tests. Keeps the `I` prefix because `RuntimeMessage` implements it. |
| D22 ⚠ | Type `IValidationState<T>.errors` as `ValidationErrors<T>` (`{ _?: ErrorEntries } & { [K in keyof T]?: ErrorEntries }`) and expose it reactively as `errorsS: ReadableValue<Ref<ValidationErrors<T>>>`, which every implementation already has outside the contract | Typed error map, with a reactive read in the contract itself. |
| D23 ⚠ | Remove `onViewChanged?: Observable<DataPayload>` from views. Remove `DataPayload` with it | Only `Setview` sets it. Change notification already goes through `IElementContext.notifyChanges`, so this leaves one channel and no RxJS in the contracts. `DataAction` moves to the enums plan if viewmodels still need it. |
| D24 | Keep the `I` prefix on interfaces (principle 9). Also rename three of them for clarity: `IObjElementOf` / `ISetElementOf` / `IMapElementOf` → `IObjectViewOps` / `IListViewOps` / `IMapViewOps`, `IEditor` → `IViewEditor`, and `IDataInfo` → `IElementInfo` | The new names say what each contract is for. |
| D25 | In `IElementInfo`, replace `isArray`, `isMap` and `isObject` with `kind: 'object' \| 'array' \| 'map'` | One discriminant instead of three exclusive booleans. |
| D26 | Make `ElementEvent` a discriminated union, and drop the `EVENT_*` factories (4 of 5 have no consumer) | An object literal `{ type: 'dataChanged', source }` type-checks as well as the factories did. |
| D27 | Drop `NotificationPayload`, `ElementDef`, `ReferenceTypeKey`, `ScalarTypeKey`, `PropertyDef` and `PropertiesInfo` as separate aliases. Each is unused or replaced by `AnyDef` / `TypeKey` / `Record<string, IPropertyHandler>` | No consumers. |
| D28 ⚠ | Prefix every remaining member of the view element contracts with `$`: `validate` → `$validate` (`IViewElement`), `length`/`add`/`remove`/`removeAt` → `$length`/`$add`/`$remove`/`$removeAt` (`IListViewOps`), `get`/`set` → `$get`/`$set` (`IMapViewOps`). Not applied to `IViewEditor`, which is an aggregation of a view element. The `Symbol.iterator` protocol of list views is unchanged | Joe behaviours are identified at a glance and never collide with data properties (the old `validate` exception is removed). |

## Mapping: old → new

`—` = dropped. The number in brackets is how many `Joe-Old` files reference the old name (outside `types.ts`).

### core.types.ts

| Old | New | Note |
|---|---|---|
| `Signal<Mutable<V>>` (in contracts) | `ReadableValue<Ref<V>>` | D1, D2 |
| `Mutable<T>` (4) | `Ref<T>` | D2 |
| — | `WritableValue<T>` | D1 |
| `Json` (9), `JsonObj` (12) | `Json`, `JsonObject`, `JsonArray` | D7 |
| `JsonScalar` (1), `Scalar` (19), `ScalarObj` (0) | `Scalar` | D6 |
| `StringMap<T>` (11) | `Record<string, T>` | D4 |
| `PartialData<T>` (10) | `DeepPartial<T>` | D5 |
| `ValueAccessor`, `String/Number/Date(List)Accessor` (0-1) | `Accessor<T>`, `ValueOrAccessor<T>` | D3 |
| `SortComparer` (2) | `Comparer<T = unknown>` | Generic |
| — | `Ctor<T, A extends unknown[] = any[]>` | Base for D17 |
| — | `RequiredKeys<T>`, `OptionalKeys<T>` | Support for D12 |
| `ValidationState<T>` (21) | `IValidationState<T>` | D22 |
| — | `ValidationErrors<T>`, `ErrorEntries` | D22 |
| `ValidationScopes` enum (in signatures) | `ValidationScope` union | D19 |
| `IElementMessage` (1) | `IElementMessage` (readonly fields) | D21 |
| `ElementMessageType` enum (in signatures) | `MessageSeverity` union | D19 |
| `IRuntimeSummary` (1) | `IValidationSummary` | D21 |
| `NotificationPayload` (0) | — | D27 |

### typedef.types.ts

| Old | New | Note |
|---|---|---|
| `AnyTypeKey`, `ScalarTypeKey`, `ReferenceTypeKey` | `TypeKey`, `ScalarTypeKey`, `ElementTypeKey` (derived from `AnyDef['type']`) | Single source of truth |
| — | `DefBase<K>` | D8 |
| `StringDef`, `NumberDef`, `BooleanDef` | same names, readonly, with `default?: ValueOrAccessor<…>` | D3, D9 |
| `ArrayDef` (6), `TupleDef` (1) | `ArrayDef<I>`, `TupleDef<I>` | D9, D10 |
| `MapDef` (4) | `MapDef<I>` | D9 |
| `ObjectDef<T>` (20) | `ObjectDef<T>` | D11, D12, D13 |
| `UnionObjectDef<T>` (5) | `UnionObjectDef<T>` | D18 |
| `IndexDef` (2) | `IndexDef<T>` | D13 |
| `AnyDef` (21), `ScalarDef`, `ElementDef`, `PropertyDef` | `AnyDef`, `ScalarDef`, `ElementDef` (`PropertyDef` dropped) | D27 |
| `PropertiesDef`, `PartialPropertiesDef` (0-1) | `DefOf<V>`, `PropertyDefs<T>` | D11 |
| `BaseType`, `BaseTypeBehaviour`, `BaseElementType`, `ElementTypeBehaviour`, `IndexableType` | `ITypeBehaviour`, `IElementTypeBehaviour`, `IIndexable` | D15 |
| — | `IStringType`, `INumberType`, `IBooleanType`, `ScalarType` (union) | D14 |
| `AType`, `OType`, `MType`, `XType` | `IArrayType`, `IObjectType<T>`, `IMapType`, `IUnionObjectType<T>`, plus the unions `ElementType` and `AnyType` | D14 |
| `BaseProperty`, `Property`, `ScalarProperty`, `ArrayItemProperty`, `MapProperty` | `IPropertyHandler<S>` | D16 |
| `Properties<T>`, `PropertiesInfo` | `PropertyHandlers<T>` (map of `IPropertyHandler`) | D16, D27 |
| `PropertyTypology` enum (in signatures) | `PropertyKind` union | D19 |
| `Array/Map/Object/UnionObjectTypeConstructor` | `TypeConstructor<D, T>` | D17 |

### view.types.ts

| Old | New | Note |
|---|---|---|
| `IViewElement` (33) | `IViewElement<T = unknown>` (`validate` → `$validate`) | D23, D24, D28 |
| `IObjElementOf<T>`, `ISetElementOf<T>`, `IMapElementOf<T>` | `IObjectViewOps<T>`, `IListViewOps<T>`, `IMapViewOps<T>` (all members `$`-prefixed) | D24, D28 |
| `IEditor` (4) | `IViewEditor` | D24 |
| `IDataInfo<T>` (7) | `IElementInfo<T>` | D24, D25 |
| `IElementContext<V>` (3), member `modelS: Signal<Mutable<V>>` | `IElementContext<V>`, member `modelS: ReadableValue<Ref<V>>` | D1, D2 |
| `ElementEvent` (4) | `ElementEvent` (discriminated union) | D26 |
| `ElementNotifications`, `ModelNotifications` enums (in signatures) | `ElementNotification`, `ModelNotification` unions | D19 |
| `ChangeItem` (3), `ChangeSet` (7) | `ChangeOperation`, `ChangeSet` | D20 |
| `EStateChanges` enum (in signatures) | `ChangeOp` union | D19 |
| `EditCache<T>` (2) | `EditCache<T>` (readonly fields) | Kept |
| `DataPayload` (2) | — | D23 |
| `Objview/Setview/MapviewConstructor` | `ViewConstructor<V, D>` | D17 |

### Runtime values moved out

| Old | Destination |
|---|---|
| `NULL_ValidationState` | Validation module migration (`validations.ts` plan), as `nullValidationState()`, typed by `IValidationState` |
| `EVENT_DataChanged` (1 consumer) | Inlined as an object literal at its call site when views are migrated |
| `EVENT_CustomOperation`, `EVENT_Refresh`, `EVENT_StartOperation`, `EVENT_END_OPERATION` (0 consumers) | Dropped (D26) |

## Sketch of key types

Illustrative only. Exact signatures are settled during implementation and covered by type tests.

```ts
// core.types.ts
export type ReadableValue<T> = () => T;
export type WritableValue<T> = ReadableValue<T> & {
  set(value: T): void;
  update(fn: (value: T) => T): void;
};
/** New instance on each update so that Signal<Ref<T>> recomputes after an in-place mutation. */
export type Ref<T> = { readonly value: T };
export type Scalar = string | number | boolean;
export type Json = Scalar | null | JsonObject | JsonArray;
export type JsonObject = { [key: string]: Json | undefined };
export type JsonArray = Json[];
export type Accessor<T> = (context?: unknown) => T;
export type ValueOrAccessor<T> = T | Accessor<T>;
export type DeepPartial<T> =
  T extends Scalar | Date | ((...a: never[]) => unknown) ? T
  : T extends readonly (infer U)[] ? DeepPartial<U>[]
  : { [K in keyof T]?: DeepPartial<T[K]> };
export type RequiredKeys<T> = { [K in keyof T]-?: object extends Pick<T, K> ? never : K }[keyof T];
export type IValidationState<T = unknown> = {
  readonly errorsS: ReadableValue<Ref<ValidationErrors<T>>>;
  isValid(property?: keyof T): boolean;
  // ...
};

// typedef.types.ts
export type DefBase<K extends string> = { readonly type: K; readonly title: string; readonly description?: string };
export type StringDef = DefBase<'string'> & {
  readonly default?: ValueOrAccessor<string>;
  readonly enum?: readonly string[];
  readonly minlength?: number; readonly maxlength?: number;
  readonly pattern?: string; readonly patternModel?: string;
};
export type ObjectDef<T = unknown> = DefBase<'object'> & {
  readonly extends?: readonly ObjectDef[];
  readonly properties: PropertyDefs<T>;
  readonly required: readonly RequiredKeys<T>[];
  readonly index?: IndexDef<T>;
};
export type IPropertyHandler<S = void> = {
  readonly kind: PropertyKind;
  readonly required: boolean;
  defaultValue(asEntity?: boolean): unknown;
  validate(state: IValidationState, target: unknown, scope: ValidationScope, scopeRef?: unknown): void;
  readAsView(obj: unknown, selector: S, parent: IViewElement): unknown;
  assignNewViews(obj: unknown, view: IViewElement, isRootAssign: boolean): void;
};

// view.types.ts
export type ChangeOperation =
  | { readonly op: 'new'; readonly path: string; readonly selector?: string; readonly typeName: string; readonly value: Json }
  | { readonly op: 'upd'; readonly path: string; readonly selector?: string; readonly typeName: string; readonly value: Json }
  | { readonly op: 'del'; readonly path: string; readonly selector?: string; readonly typeName: string; readonly value?: Json };
export type ChangeSet = ChangeOperation[];
export type IElementContext<V = unknown> = {
  readonly modelS: ReadableValue<Ref<V>>;
  notifyChanges(event: ElementEvent): void;
};
```

## File impact

| File | Change |
|---|---|
| `Joe/libs/joe/core/src/lib/common/types/core.types.ts` | Create |
| `Joe/libs/joe/core/src/lib/common/types/typedef.types.ts` | Create |
| `Joe/libs/joe/core/src/lib/common/types/view.types.ts` | Create |
| `Joe/libs/joe/core/src/lib/common/types/index.ts` | Create (barrel) |
| `Joe/libs/joe/core/src/index.ts` | Re-export the types barrel |
| `Joe/libs/joe/core/tests/types/*.spec.ts` | Create type-level tests |

No new dependency is needed. `@angular/core` is used only in tests, to check that a `signal()` is assignable to `ReadableValue` and `WritableValue`.

## Implementation checklist

1. [x] Review and accept decisions D1-D27 (D2 revised to `Ref<T>`; naming conventions added in principle 9).
2. [x] Create the `common/types/` directory and `index.ts` barrel (`export type *`). Wire it into `src/index.ts`.
3. [x] Write `core.types.ts`: values and `Ref<T>` (D1, D2), JSON and scalars (D6, D7), utility types (D3-D5, `Comparer`, `Ctor`, key helpers), and validation contracts (D19, D21, D22).
4. [x] Write `typedef.types.ts`: type keys, definitions (D8-D13, D18), runtime types (D14, D15), property handlers (D16) and constructors (D17).
5. [x] Write `view.types.ts`: `IViewElement` and its operation types (D23, D24), `IViewEditor`, `IElementInfo` (D25), `IElementContext`, events (D26), change sets (D20), `EditCache` and `ViewConstructor`.
6. [x] Make every cross-file import `import type`, and check that the build output for `common/types/*.js` is empty of runtime code (each file compiles to `export {}`).
7. [x] Check the naming conventions (principle 9): `I` prefix on interfaces, `S` suffix on signal-typed properties.
8. [x] Add type-level tests (see Test plan): `Joe/libs/joe/core/tests/types/`.
9. [x] Run `npx nx run-many -t build typecheck test -p @joe/core` and fix any failures (also green for the whole workspace).
10. [x] Apply D28: `$` prefix on every member of the view element contracts (not `IViewEditor`), with a type test enforcing it.
11. [x] Record the follow-ups below in the plans that own them (enums, validations, views, type helpers). Enums, validations and type helpers are done in plan-003; the views/types follow-up stays listed here until spec-004/005 have plans.

## Implementation notes (deviations from the sketches)

- **Recursive definitions.** `ArrayDef<I>`, `TupleDef<I>` and `MapDef<I>` default `I` to `never` with no constraint, and resolve the real default (`AnyDef`) inside `items` (`ItemsOr<I, AnyDef>`). A type alias resolves its type arguments eagerly, so `I = AnyDef` or `I extends AnyDef` made the `AnyDef` union circular (`type` cannot use the lazy resolution of `interface`).
- **`AnyDef` accepts any typed object definition.** `ElementDef` contains `ObjectDef<any>` and `UnionObjectDef<any>`: the variance of `T` cannot be measured through the conditional types it feeds (`IndexKey<T>`, `PropertyDefs<T>`), so `ObjectDef<PersonData>` was not assignable to `ObjectDef<unknown>`.
- **Additions:** `KeyOf<T>` (string keys, or `string` when `T` is unknown), `ValidationClearScope`, `IndexKey<T>`, `IndexValue`, `IPreparable` (`prepare`/`unprepare`, shared by element types and property handlers), `DefaultValueOptions`.
- **`IPropertyHandler.defaultValue(options?)`** takes `{ asEntity?, variant? }`: the old signatures conflicted (`defaultValue(asEntity?)` vs `defaultValue(typename?, asEntity?)`).
- **Union values:** `ValidationScope` = `'state' | 'enforceState' | 'property' | 'removeChild' | 'rule'`; `ElementNotification` renames `'silence-editing'` to `'silentEditing'`; `MessageSeverity` uses lower-case names of the old numeric enum.
- **`IElementMessage`** keeps `msg` and `type` (only the `qualier` typo is fixed).
- **Test config:** `tsconfig.spec.json` includes `tests/**/*.ts` so that the `type-assert.ts` helper is part of the typecheck program.

## Test plan

Type contracts are verified at compile time inside Jest specs, using `expectTypeOf`-style assertions written with plain TypeScript (`// @ts-expect-error` and assignment checks). No new test library is needed.

| Criterion | Verification |
|---|---|
| Angular signals satisfy the value contracts | `const r: ReadableValue<number> = signal(1)`, and the same for `WritableValue` |
| `Ref<T>` makes the signal fire on in-place mutation | `computed(() => s().value.x)` recomputes after `s.set({ value: sameObj })` (`asRef()` once it exists) |
| View element members start with `$` (D28) | `Exclude<keyof IViewElement & string, \`$${string}\`>` is `never` (same for the three `*ViewOps`); `IViewEditor` keeps `endEdit` |
| Signal-typed members end in `S` | `IElementContext.modelS` and `IValidationState.errorsS` are assignable from Angular signals |
| Definitions are checked against `T` | `ObjectDef<{ name: string }>` accepts a string def and rejects (`@ts-expect-error`) a number def or an unknown key |
| `required` only accepts required keys | `@ts-expect-error` on an optional key |
| `DeepPartial` handles arrays, dates and functions | Assignment checks |
| `ChangeOperation` narrows on `op` | `value` is required for `'upd'` and optional for `'del'` |
| `ElementEvent` narrows on `type` | Exhaustive `switch` compiles |
| Modules are type-only | Compiled `common/types/*.js` contains only `export {}` |
| Public API | `import type { … } from '@joe/core'` resolves for every new name |

There are no `Joe-Old` tests to port for `types.ts`: it was type-only apart from the dropped factories.

## Follow-ups (outside this plan)

- **Amended by [plan-005](plan-005_joe-fx_views_migration.md) (W1-W6):** `IViewElement` gains `$versionS`, `$clone`, `$validateAsync` and defaults to `IViewElement<any>`; list views gain `$items`, `$at`, `$replace`, `$getByIndex`; map views are iterable and gain `$has`, `$keys`, `$delete`; `$assign` takes `AssignOptions`; object `$newChild` takes a property; `IViewEditor` gains `changeState`.

- **Amended by [plan-004](plan-004_joe-fx_typedef_migration.md) (A1-A12):** `IPropertyHandler` loses `readAsView`/`assignNewViews` (views build views), `DefaultValueOptions.asEntity` is gone, definitions carry `rules`/`asyncRules`, property definitions may be lazy (`DefOrThunk`), scalar types gain `check`, `NumberDef.pattern` is a `NumberPattern` union, `IElementInfo` gains `retype`, and `ElementType` uses `IObjectType<any>`.

- ~~**Enums plan:**~~ Done in [plan-003](plan-003_joe-fx_core_migration.md) C22: no `as const` companions, `DataAction` dropped, `SelectorTypes` → `Selector['kind']`.
- ~~**Validations plan:**~~ Done in [plan-003](plan-003_joe-fx_core_migration.md) C18-C21 (`ValidationState`, `ListValidationState`, `nullValidationState()`).
- ~~**Type-helpers plan:**~~ Done in [plan-003](plan-003_joe-fx_core_migration.md) C3 (`asRef()`).
- **Views/types plans:** adopt `IPropertyHandler<S>`, `ViewConstructor` and `ChangeOperation.typeName`.
