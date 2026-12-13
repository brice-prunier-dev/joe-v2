# Plan 004 - joe-fx typedef migration

Status: Implemented (spec-005 follow-ups done in [plan-005](plan-005_joe-fx_views_migration.md); `@joe/types-library` and viewmodels pending)

Spec: [spec-004_joe-fx_typedef_migration.md](../spec/spec-004_joe-fx_typedef_migration.md)

Depends on: [plan-002](plan-002_joe-fx_core_types_migration.md) (type contracts), [plan-003](plan-003_joe-fx_core_migration.md) (runtime core: validation states, paths, metadata, messages).

## Overview

Rewrite [Joe-Old/joe-fx/src/lib/types/](../../Joe-Old/joe-fx/src/lib/types/) (25 files, 3,770 lines) into `@joe/core`. CLAUDE.md maps `joe-fx` to `@joe/core`, so the spec's `@joe/typedefs` target becomes the `typedefs/` folder of that package, and the classes implement the plan-002 contracts (`IStringType`, `IObjectType<T>`, `IArrayType`, `IMapType`, `IUnionObjectType<T>`, `IPropertyHandler<S>`).

| Old files | Lines | Content |
|---|---|---|
| `string.ts`, `number.ts`, `bool.ts` | 375 | Scalar types `Tstring`, `Tnumber`, `Tbool` |
| `object.ts` | 822 | `Tobject<T>`: properties, inheritance, index, rules, async rules, prepare, validation, summary |
| `xobject.ts` | 144 | `Txobject<T>`: union of object types |
| `array.ts` | 381 | `Tarray<T>`: list, tuple and multi-dimension arrays |
| `map.ts` | 313 | `Tmap<T>`: dictionaries |
| `object-property.*.ts` (4) | 484 | Property handlers of an object: simple, union, array, map |
| `array-item.*.ts` (3) | 635 | Item handlers of an array: simple, array, tuple |
| `map-item.*.ts` (2) | 303 | Item handlers of a map: simple, array |
| `factory-*.ts` (7) | 253 | Service locators (`InitializeConstructor`) for types and views, array sort helpers |
| `common.ts` | 33 | `corelateValidationWithParents` |

New layout:

```text
Joe/libs/joe/core/src/lib/
|-- common/                       # plan-003 (+ element info, error texts: T11, T13)
`-- typedefs/
    |-- scalar/
    |   |-- string.type.ts        # StringType
    |   |-- number.type.ts        # NumberType, NumberPattern
    |   `-- boolean.type.ts       # BooleanType
    |-- object.type.ts            # ObjectType<T>
    |-- union-object.type.ts      # UnionObjectType<T>
    |-- array.type.ts             # ArrayType<T> (list, multi-dimension)
    |-- tuple.type.ts             # TupleType
    |-- map.type.ts               # MapType<T>
    |-- property-handler.ts       # PropertyHandler<S>: one class for every child slot
    |-- index-def.ts              # normalised index, index values, index comparer
    |-- type-of.ts                # typeOf(def): AnyDef -> AnyType (replaces TypeFactory)
    |-- validation-tree.ts        # child scope, propagation to parent views
    `-- index.ts
```

`Joe/libs/joe/core/src/index.ts` re-exports `./lib/typedefs/index.js`.

```mermaid
flowchart LR
  Common["common/ (plan-003)"]
  TypeOf["type-of"]
  Scalars["scalar/*"]
  Object["object.type"]
  Union["union-object.type"]
  Array["array.type"]
  Tuple["tuple.type"]
  Map["map.type"]
  Handler["property-handler"]
  Index["index-def"]
  Tree["validation-tree"]
  TypeOf --> Scalars & Object & Union & Array & Tuple & Map
  Object & Array & Tuple & Map --> Handler
  Object & Array & Tuple & Map & Union -.->|"typeOf(child def)"| TypeOf
  Object & Array --> Index
  Object & Array & Tuple & Map --> Tree
  Scalars & Object & Union & Array & Tuple & Map & Handler & Index & Tree --> Common
```

The container types and `type-of` import each other (an object can hold an array, which can hold objects). The cycle is safe: `typeOf` is only called from constructors, never at module evaluation, and `@joe/core` is loaded as a whole before any user module declares a type. `common/` never imports `typedefs/`.

## Guiding principles

1. **Types know data, views know views.** A type validates, creates default values, prepares JSON (links element info) and computes index values. It never instantiates a view. View building (`readAsView`, `assignNewViews`, `ArrayViewFactory`, `MapViewFactory`) moves to the views (spec-005), which read `viewctor` and the property handlers. This removes the service-locator factories, which existed only to break the types ↔ views import cycle.
2. **A type is an immutable, data-first object.** A type is built from its definition once. The definition is data (plan-002 principle 5), rules included (T4). The only member assigned after construction is `viewctor`, which views register. Runtime-only state uses `#private` fields, so `{ ...type }` is a valid definition again (T5).
3. **One handler, containers iterate.** The 9 old handler classes differed by *where* the child lives (property, list item, tuple slot, map entry), not by *what* it is. One `PropertyHandler<S>` wraps a child type. Each container type does its own iteration and computes its own error keys (T8).
4. **Uniform validation rules.** Every type follows the same rules: blank values are the container's concern (`required`), `EnforceState` recomputes the whole subtree, and every write goes through `ValidationState` so that `errorsS` notifies (T9).
5. **No import side effect** (plan-003 principle 6). No `RuntimeError.register(...)` at module level and no `InitializeConstructor` call: error texts are a default table (T13), and the element info factory is the default (T11).
6. **Fix, then port.** Defects found while reading are listed in [Defects fixed](#defects-fixed). Each one gets a regression test. The `Joe-Old` tests that exercise types on JSON are ported here; the ones that need views go to spec-005.
7. **No Angular, no RxJS** (plan-003 principles 2-3). The typedefs depend on `common/` only.

## Proposed changes (design decisions)

Items marked ⚠ change behaviour, not only names. Decisions that change a plan-002 contract are listed again in [Contract changes](#contract-changes-plan-002-amendments).

| # | Decision | Rationale |
|---|---|---|
| T1 | Put the typedefs in `@joe/core` under `src/lib/typedefs/`, re-exported from the package root | CLAUDE.md: `@joe/core` merges `joe-fx`. A separate `@joe/typedefs` package would split `joe-fx` in two, and the typedefs cannot run without `common/`. |
| T2 ⚠ | **Split type logic from view building.** `PropertyHandler` keeps `kind`, `required`, `def`, `defaultValue`, `prepare`, `unprepare` and `validate`. `readAsView` and `assignNewViews` move to the views (spec-005), as a materializer that switches on `handler.kind` and uses `viewctor`. `DefaultValueOptions.asEntity` (default value *as a view*) goes with them | Types become usable without views (Node, NestJS, server-side validation), and testable alone. The only types → views link left is `viewctor`, a value set by the views. |
| T3 | **Remove the service locators.** `ArrayTypeFactory`, `ObjectTypeFactory`, `MapTypeFactory`, `XObjectTypeFactory` and `TypeFactory` become a single `typeOf(def)` (AnyDef → AnyType; an existing runtime type is returned as is). `ArrayViewFactory` and `MapViewFactory` move to the views. The sort helpers (`SortFromTypeDef`, `PropertiesComparer`) become `indexComparer(sortKeys)` and `sortByIndex(items, type)` in `index-def.ts` | The locators existed to break import cycles with the views (T2). Five registration calls at import time disappear. |
| T4 ⚠ | **Rules are part of the definition.** `ObjectDef<T>` gains `rules?: ValidationRules<T>` and `asyncRules?: AsyncValidationRules<T>`; `ArrayDef`/`TupleDef`/`MapDef` gain `rules?` for their own target (`_`) and, for maps, per key. The rules are `ValidationRule<T>` (plan-003 C17). Assigning `Type.rules = {...}` after construction is no longer possible | A type is complete when constructed. A rule may still reference a class declared later (ex. `AddressView.prototype.$asString`): rules are called lazily, at validation time. |
| T5 | **Types are spreadable definitions.** Derived data (compiled `RegExp`, normalised index, property handlers) lives in `#private` fields or getters, so `{ ...STR_WORD, title: 'Code', maxlength: 10 }` is a valid `StringDef`. `extendAs(title, options)` is dropped (0 consumers outside `types/`; it spread `this`, methods and compiled `RegExp` included) | Deriving a type is a plain object spread, with full type-checking. |
| T6 | **Rename the classes** after their contracts: `Tstring` → `StringType`, `Tnumber` → `NumberType`, `Tbool` → `BooleanType`, `Tobject<T>` → `ObjectType<T>`, `Tarray<T>` → `ArrayType<T>` (and `TupleType`), `Tmap<T>` → `MapType<T>`, `Txobject<T>` → `UnionObjectType<T>` | Same names as the plan-002 contracts (`IObjectType<T>`, …), and readable without knowing the `T` prefix convention. |
| T7 ⚠ | **Tuples are their own class**, `TupleType`, selected by the shape of `items` (a list of definitions, plan-002 D10). The old rule `minlength === maxlength === items.length` is dropped. Each slot has its own `PropertyHandler<number>` (`slots`) | With the old rule, an array whose `items` is a list but whose bounds did not match got no item handler and crashed on first use. |
| T8 | **One `PropertyHandler<S>` class** replaces `TobjectSimpleProperty`, `TxobjectSimpleProperty`, `TobjectArrayItemProperty`, `TobjectMapProperty`, `TarraySimpleItem`, `TarrayArrayItem`, `TarrayTupleItem`, `TmapSimpleItem` and `TmapArrayItem`. It wraps `(type, required)`: `kind` comes from `propertyKindOf`, `validate` delegates to the child type (or to `$validate` when the child is a view) and writes the result with `setItemErrors`, `prepare` delegates when the child is an element type. The unused `innertype()`, `typology`, `item` and `size` members are dropped | One validation and one prepare path instead of nine near-copies, which is where most of the defects below came from. |
| T9 ⚠ | **Uniform validation semantics**: (a) a scalar type returns no error for `null`/`undefined` (required is checked by the container with `checkRequired`); (b) `childScope(scope)` maps `enforceState` to `enforceState` and everything else to `state`, in one helper; (c) `enforceState` revalidates every item and property; (d) every write goes through `setItemErrors`/`setItemError`/`checkRequired` (no direct `errors[...] =`); (e) item error keys are the index selector `(id)` for indexed items and the position `[i]` otherwise | The old types disagreed on all five points (see B4, B9-B12). |
| T10 ⚠ | **Scalar validation is a pure function**: `StringType`, `NumberType` and `BooleanType` expose `check(value): ErrorEntries \| undefined`. `validate()` (contract) wraps it in a `ValidationState` | plan-003 C19: a scalar has no state, and containers only need the entries. |
| T11 ⚠ | **`ElementInfo` moves to `common/metadata.ts`** (from `views/data-info.ts`) and becomes the default info factory. `registerElementInfoFactory` stays for tests. `ElementInfo` implements `IElementInfo` (`kind` instead of `isArray`/`isMap`/`isObject`, `parent` is `undefined` at the root, `viewmodel` held through a `WeakRef`), plus `retype(type)`: `linkInfo` calls it when the view's type differs (the old `_type` overwrite) | `prepare()` cannot run without an info implementation, and `DataInfo` depends only on core. This amends plan-003 C11 and closes its spec-005 follow-up on union retyping. |
| T12 ⚠ | **`defaultValue()` is pure**: it no longer prepares the value it returns (old `Tobject.defaultValue` called `unsureTypeInfo`, `Tarray.defaultValue` called `getTypeInfoSafe`). Callers prepare explicitly | Creating a value should not register metadata. Views (spec-005) call `prepare` where they link a value. |
| T13 | **All built-in error texts move to `common/error-texts.ts`**, the default table that `errorText()` falls back to (plan-003 C9). The ids are the ones written by the types: `_str*`, `_num*`, `_lst*`, `_map*`, `_badtype`, `_required`, `asyncrule`, `_indexrule`. Argument names are aligned with what the types write (B6) | Error ids are core vocabulary; keeping the texts in `common/` keeps `common/` independent of `typedefs/` while avoiding import-time registration. |
| T14 ⚠ | **`ObjectType` construction**: properties keep the declaration order (inherited first) instead of the broken alphabetical sort (B13); `extends` merges properties, `required`, `index` (the most derived wins) and `rules`; recursive types are declared with a **lazy definition** (`properties: { parent: () => PersonType }`), resolved when `allProperties` is first read. The "property def has the same title as me" self-reference hack is dropped | Declaration order is what forms display. Lazy definitions support self and mutual recursion without a title comparison, which also matched unrelated types sharing a title. |
| T15 ⚠ | **Index**: the index definition is normalised once (`id` and `sort` as arrays of normalised paths, `rev` as a path). `getIndexValue`, `getIndexPath`, `buildIndexObjFromSelectorValue` and `getRev` share it. `getId` (which did `throw console.error(...)`) merges into `getIndexValue`. `getIndexObjFromValue` merges into `buildIndexObjFromSelectorValue` (they built the same object with different key formats). `indexComparer` reads sort paths with `readPath` and compares strings with `localeCompare(…, { sensitivity: 'base' })` | One normalised index instead of four re-reads. `matchesIndexObject` (plan-003) supports path keys, so one key format is enough. |
| T16 ⚠ | **Unique index check** (`_lstIndex`) runs on `state`/`enforceState` validation of an indexed list, not only on `property` scope, and is cleared once duplicates are gone | Old code reported duplicates only for the item just edited and never cleared the error. |
| T17 ⚠ | **Async rules**: `validateAsync` returns `Promise<void>`, resolved when every started rule has settled (a fire-and-forget `void` could not be awaited or tested). A rule already running for the same target is not started twice. The two duplicated branches of the old method become one | Testable, and no duplicated server calls. |
| T18 ⚠ | **Validation propagation**: `corelateValidationWithParents` becomes `propagateToParents(view)` in `validation-tree.ts`. It writes the parent errors with `setItemErrors`, so every parent `errorsS` notifies | The old function wrote `parent.$validation.errors[path] = …` directly: no notification. |
| T19 ⚠ | **`UnionObjectType`** follows the plan-002 definition: `oneOf` (was `anyOf`) and `resolve(obj)` (was `getType`). It passes the validation scope through (it always used `State`) and reports `_badtype` (it wrote `badtype`). `defaultValue({ variant })` picks the variant by title | Contract alignment and two defects (B15, B16). |
| T20 ⚠ | **Map**: entries are all own enumerable keys except Joe-reserved ones (`$…`), whatever their value type; keys are validated with `key` (a string or number definition); item errors are written to the map state under `[key]`; length errors use the `_mapMinlength`/`_mapMaxlength` ids. A map with a list of definitions as `items` (tuple values) is supported through `TupleType` | Fixes B1-B3: map items were never validated, maps of scalars always counted 0 entries, and map length errors never reached the summary. |
| T21 ⚠ | **Number**: no implicit bounds (they used to default to `Number.MIN_VALUE`, the smallest *positive* number); a bound equal to `0` is enforced; `NumberPattern` becomes a literal union `'int' \| 'uint' \| 'uint+' \| 'double' \| 'udouble' \| 'udouble+'`, each pattern enforced by `check`; the constructor no longer mutates its input (`title = 'integer'`) | Fixes B4, B5 and B7. |
| T22 | **String**: `pattern` is compiled once into a `#private` `RegExp` (flag `i` kept); `enum` keeps the comma-separated flags behaviour (`'Bb, Cc'`), documented and tested; length checks use `!== undefined` so that `minlength: 0` is valid | Keeps the tested behaviour, fixes the falsy-bound edge case. |
| T23 | **Drop dead members** (0 consumers outside `types/`): `options()`, `propType()`, `withTupleIndex`, `setIndex()` (fluent mutation, T2), `readAsViewAsync`, `getSortValue` (internal to `getLabel`), `innertype()`, `typology`, `Tnumber.title = 'integer'` mutation. Keep the used ones: `isNew` (5), `getLabel` (2), `getRev` (1), `hasObjectItems`/`hasScalarItems` (2) | Plan-003 principle 7. |

## Contract changes (plan-002 amendments)

These edit `common/types/typedef.types.ts` and `view.types.ts` (type-only).

| # | Contract | Change | Decision |
|---|---|---|---|
| A1 | `IPropertyHandler<S>` | Remove `readAsView` and `assignNewViews` | T2 |
| A2 | `DefaultValueOptions` | Remove `asEntity` (keep `variant`) | T2 |
| A3 | `ObjectDef<T>` | Add `rules?: ValidationRules<T>`, `asyncRules?: AsyncValidationRules<T>`. New types `ValidationRules<T> = { readonly [K in KeyOf<T> \| '_']?: ValidationRule<T> }` and `AsyncValidationRules<T>` | T4 |
| A4 | `ArrayDef`, `TupleDef`, `MapDef` | Add `rules?` (`_` for arrays and tuples; `_` and keys for maps) | T4 |
| A5 | `PropertyDefs<T>` | Each value may also be a thunk `() => DefOf<T[K]>` (lazy definition) | T14 |
| A6 | `IObjectType<T>` | `validateAsync(...)` returns `Promise<void>`; remove `getIndexObjFromValue`; add `isNew(obj)`, `getLabel(obj)`, `getRev(obj)` | T15, T17, T23 |
| A7 | `IUnionObjectType<T>` | Remove `getIndexObjFromValue`; `validateAsync` returns `Promise<void>` | T15, T17 |
| A8 | `IStringType`, `INumberType`, `IBooleanType` | Add `check(value: unknown): ErrorEntries \| undefined` | T10 |
| A9 | `IArrayType` | Add `slots?: readonly IPropertyHandler<number>[]` (tuples) and `isNew(obj)` | T7, T23 |
| A10 | `IMapType` | Add `isNew(obj)` | T23 |
| A11 | `NumberDef.pattern` | Type `NumberPattern` instead of `string` | T21 |
| A12 | `IElementInfo` | Add `retype(type: ElementType): void` | T11 |

## Mapping: old → new

`—` = dropped or moved out. The number in brackets is how many `Joe-Old` files outside `types/` reference the old name.

### Types

| Old | New | Note |
|---|---|---|
| `Tstring` | `StringType` | T6, T10, T22 |
| `Tnumber`, `NumberPattern` (2) | `NumberType`, `NumberPattern` union | T6, T10, T21 |
| `Tbool` | `BooleanType` | T6, T10 |
| `Tobject<T>` | `ObjectType<T>` | T6, T14, T15 |
| `Txobject<T>` (2) | `UnionObjectType<T>` | T6, T19 |
| `Tarray<T>` | `ArrayType<T>`, `TupleType` | T6, T7 |
| `Tmap<T>` | `MapType<T>` | T6, T20 |
| `extendAs()` (0) | object spread | T5 |
| `Tobject.rules`, `.asyncrules` (1) | `ObjectDef.rules`, `.asyncRules` | T4 |
| `Tarray.rules`, `Tmap.rules` | `ArrayDef.rules`, `MapDef.rules` | T4 |
| `getId` (0), `getIndexValue` (1) | `getIndexValue` | T15 |
| `getIndexObjFromValue` (1), `buildIndexObjFromSelectorValue` (1) | `buildIndexObjFromSelectorValue` | T15 |
| `getSortValue` (0) | internal | T23 |
| `isNew` (5), `getLabel` (2), `getRev` (1), `getIndexPath` (3) | same | |
| `withIndex`, `containsScalars`, `isTuple`, `isMultiDimension` (1), `hasObjectItems` (2), `hasScalarItems` (1) | same | Used by views |
| `options()` (1), `propType()`, `withTupleIndex`, `setIndex()` | — | T23 (the `options()` consumer reads the definition fields directly) |
| `viewctor` | `viewctor` | Set by the views |

### Property handlers

| Old | New | Note |
|---|---|---|
| `TobjectSimpleProperty`, `TxobjectSimpleProperty`, `TobjectArrayItemProperty`, `TobjectMapProperty` | `PropertyHandler<void>` in `ObjectType.allProperties` | T8 |
| `TarraySimpleItem`, `TarrayArrayItem` | `PropertyHandler<number>` in `ArrayType.itemsTypeDef` | T8 |
| `TarrayTupleItem` (1) | `PropertyHandler<number>[]` in `TupleType.slots` | T7, T8 |
| `TmapSimpleItem`, `TmapArrayItem` | `PropertyHandler<string>` in `MapType.itemsTypeDef` | T8 |
| `readAsView`, `assignNewViews`, `assignView` | Views materializer (spec-005) | T2 |
| `innertype()`, `typology`, `item`, `size` | — | T8 |

### Factories and helpers

| Old | New | Note |
|---|---|---|
| `TypeFactory.TYPEDEF` (1), `TypeFactory.XTYPEDEF` | `typeOf(def)` | T3 |
| `ArrayTypeFactory` (1), `ObjectTypeFactory` (1), `MapTypeFactory`, `XObjectTypeFactory` | — (direct construction) | T3 |
| `ArrayViewFactory.Create` (6), `MapViewFactory.Create` (2) | Views (spec-005) | T2, T3 |
| `ArrayViewFactory.SortFromTypeDef` (1), `SortFromPropertyList` (2), `PropertiesComparer` (1), `PropertyComparer` | `sortByIndex(items, type?)`, `indexComparer(sortKeys)` | T3, T15 |
| `corelateValidationWithParents` (3) | `propagateToParents(view)` | T18 |
| `DataInfo` (`views/data-info.ts`) | `ElementInfo` (`common/metadata.ts`) | T11 |
| `RuntimeError.register(...)` at module level (13 ids) | `common/error-texts.ts` default table | T13 |

## Sketches

Illustrative only. Exact signatures are settled during implementation and covered by tests.

### Declaring types

```ts
// Scalars: a type is its definition plus behaviour.
export const STR_WORD = new StringType({ type: 'string', title: 'S_WORD', maxlength: 35 });
export const STR_CODE = new StringType({ ...STR_WORD, title: 'S_CODE', maxlength: 10 }); // T5

export type PersonData = { oid: string; name: string; manager?: PersonData; tags: string[] };

export const PersonType: ObjectType<PersonData> = new ObjectType<PersonData>({
  type: 'object',
  title: 'Person',
  properties: {
    oid: STR_CODE,
    name: STR_WORD,
    manager: () => PersonType,                       // T14: lazy, self-reference
    tags: { type: 'array', title: 'Tags', items: STR_WORD },
  },
  required: ['oid', 'name', 'tags'],
  index: { id: 'oid', sort: 'name' },
  rules: {                                           // T4
    _: { prerequisites: ['name'], rule: (p) => (p.name === p.oid ? { _sameAsOid: {} } : undefined) },
  },
});

// Views (spec-005) register their constructor; nothing else is assigned after construction.
PersonType.viewctor = PersonView;
```

### One property handler

```ts
export class PropertyHandler<S = void> implements IPropertyHandler<S> {
  readonly kind: PropertyKind;
  constructor(readonly def: AnyType, readonly required: boolean) {
    this.kind = propertyKindOf(def);
  }
  defaultValue(options?: DefaultValueOptions): unknown {
    return isUnion(this.def) ? this.def.defaultValue(options) : this.def.defaultValue();
  }
  prepare(value: unknown, parent: unknown, path: string): void {
    if (this.kind !== 'scalar' && isObject(value)) (this.def as ElementType).prepare(value, parent, path);
  }
  validate(state: IValidationState, value: unknown, scope: ValidationScope, target: string): void {
    const result = isViewElement(value) ? value.$validate(childScope(scope)) : this.def.validate(value, childScope(scope));
    state.setItemErrors(target, result.result() as ErrorEntries | undefined);
  }
}
```

The containers own the iteration and the error keys (T9 e):

| Container | Iterates | Error key |
|---|---|---|
| `ObjectType` | `allProperties` | property name |
| `ArrayType` | items | `(index)` when the item type has an index, else `[i]` |
| `TupleType` | `slots` | `[i]` |
| `MapType` | own keys (not `$…`) | `[key]` |

## Defects fixed

| # | Old location | Defect | Fix |
|---|---|---|---|
| B1 | `map-item.simple.ts`, `map-item.array.ts` `validate` | Item errors are collected in a local `ListValidationState` that is never written to the map state: map items are never validated | T20 |
| B2 | `map.ts`, `map-item.*.ts` | Only keys whose value is an object are counted and validated: a map of scalars always has 0 entries for `minlength`/`maxlength` | T20 |
| B3 | `map.ts` | Length errors are written as `mapMinlength`/`mapMaxlength`, but `fillValidationSummary` keeps only `_mapMinlength`/`_mapMaxlength`: they never reach the summary | T20 |
| B4 | `number.ts` | Bounds default to `Number.MIN_VALUE` (5e-324, the smallest positive number): `0` and every negative number fail `_numMinimum` unless a minimum is declared | T21 |
| B5 | `number.ts` | A bound equal to `0` is ignored (`if (this.minimum && …)`) | T21 |
| B6 | `number.ts`, `map.ts` | Error texts read `minExclusive`/`maxExclusive`/`length`, the types write `minexclusive`/`maxexclusive`/`actualLength`: texts show `undefined` | T13 |
| B7 | `number.ts` | `UINT` and `UINT_STRICT` have the same value, and no unsigned pattern is enforced (only `INT` is) | T21 |
| B8 | `array.ts`, `array-item.tuple.ts` | An array whose `items` is a list but whose bounds do not satisfy `minlength === maxlength === items.length` gets no item handler and crashes | T7 |
| B9 | `array-item.array.ts`, `array-item.tuple.ts` `validate` | The `switch` handles `property` and `state` only: under `enforceState` no item is validated | T9 |
| B10 | `array-item.simple.ts` `validate` | Items are validated only when the state is not initialized: `enforceState` (cancel edit) does not revalidate them | T9 |
| B11 | `array-item.simple.ts` | Scalar item errors use the key `[i]!` (stray `!`) and non-indexed objects the key `i` (no brackets) | T9 |
| B12 | `string.ts` | `validate(undefined)` reports `_badtype`, while `Tnumber` and `Tbool` accept blank values | T9 |
| B13 | `object.ts` constructor | The property sort comparator `~~(a > b)` never returns `-1`: the order depends on the engine | T14 |
| B14 | `object.ts` `fillValidationSummary` | Reads `properties` instead of `allProperties` (inherited properties are reported as unknown), and repeats the `_` errors once per unknown key | T13, T14 |
| B15 | `xobject.ts` `validate` | The scope is replaced by `State` (no `enforceState` on union values) | T19 |
| B16 | `xobject.ts` `validate` | Unresolved variants report `badtype` instead of `_badtype` (no text, not in the summary) | T19 |
| B17 | `array-item.tuple.ts` `readAsView` | Builds the child view from the whole tuple (`obj`) instead of the slot, and the `array`/`map` branches are unreachable | T2 (rewritten in spec-005) |
| B18 | `array.ts` `validate` | A blank target sets `validationContext.errors = {...}` directly: no notification. The array branch returns before setting `initialized` | T9 |
| B19 | `common.ts` | `corelateValidationWithParents` writes parent errors without notification | T18 |
| B20 | `array-item.simple.ts` `validate` | Duplicate index (`_lstIndex`) is detected only on `property` scope and never cleared | T16 |
| B21 | `object.ts` `getId` | `throw console.error(...)` throws `undefined` | T15 |

## File impact

| File | Change |
|---|---|
| `Joe/libs/joe/core/src/lib/typedefs/**` | Create (see layout) |
| `Joe/libs/joe/core/src/lib/common/types/typedef.types.ts`, `view.types.ts` | Contract amendments A1-A12 |
| `Joe/libs/joe/core/src/lib/common/metadata.ts` | Add `ElementInfo`, make it the default factory, `retype` in `linkInfo` (T11) |
| `Joe/libs/joe/core/src/lib/common/error-texts.ts` | Create; `messages.ts` falls back to it (T13) |
| `Joe/libs/joe/core/src/index.ts` | Re-export `./lib/typedefs/index.js` |
| `Joe/libs/joe/core/tests/typedefs/**` | Create (see Test plan), with JSON fixtures ported from `Joe-Old/joe-fx/test/_type-*.ts` (type definitions only, no views) |
| `docs/plans/plan-002_…md`, `plan-003_…md` | Note the amendments (A1-A12, T11) |

No new dependency.

## Implementation checklist

1. [x] Review and accept decisions T1-T23 and amendments A1-A12 (accepted by the "implement" request).
2. [x] Apply the contract amendments A1-A12; update the plan-002 type tests.
3. [x] `common/error-texts.ts` (T13) and `ElementInfo` in `common/metadata.ts` (T11), with tests (paths, `attached`/`detached`, `docPath`, `retype`, `write` detaching the previous value).
4. [x] Scalars: `StringType`, `NumberType`, `BooleanType` with `check` (T10, T21, T22), tests including B4-B7, B12 and the ported enum tests.
5. [x] `property-handler.ts` (T8), `validation-tree.ts` (T9 b, T18), `index-def.ts` (T15), `type-of.ts` (T3).
6. [x] `ObjectType<T>` (T4, T14, T15, T17), tests: inheritance, declaration order, lazy recursion, index values/paths, rules with prerequisites, async rules awaited, summary (B13, B14, B21).
7. [x] `ArrayType<T>` and `TupleType` (T7, T9, T16), tests: list/multi-dimension/tuple validation keys, `enforceState`, duplicate index set and cleared (B8-B11, B18, B20).
8. [x] `MapType<T>` (T20), tests: scalar and object maps, key validation, length errors in the summary (B1-B3).
9. [x] `UnionObjectType<T>` (T19), tests: resolve, scope pass-through, `_badtype`, default value by variant (B15, B16).
10. [x] `prepare`/`unprepare` on every element type, tests on a JSON graph: paths of nested objects, indexed items (`$>addresses>(main)`), tuples and maps; `readPath` resolves them (plan-003 resolver).
11. [x] Port the JSON-level cases of `Joe-Old/joe-fx/test/validations.test.ts` with the fixtures.
12. [x] `typedefs/index.ts` barrel wired into `src/index.ts`; check that importing `@joe/core` has no side effect (no registration at module level).
13. [x] Run `npx nx run-many -t build typecheck test`, whole workspace (core: 215 tests).
14. [x] Update plan-002/plan-003 with the amendments; record follow-ups.

## Implementation notes (deviations)

Layout as planned, plus `typedefs/scalar/scalar.ts` (shared scalar helpers). `linkElement`/`unlinkElement` (preparation helpers) live in `validation-tree.ts`; `index-def.ts` holds the `IndexModel` class.

- **Map entry keys are the plain key**, not `[key]` as the table in [One property handler](#one-property-handler) said: a position selector cannot hold a text key, and `readPath` reads map entries with a property selector. The error key and the prepared path stay identical, which `propagateToParents` relies on.
- **`validateAsync` returns `Promise<IValidationState<T>>`** instead of `Promise<void>` (A6, A7): a JSON target has no state of its own, so the caller needs the result.
- **`ElementType` uses `IObjectType<any>` and `IUnionObjectType<any>`**, like plan-002's `ElementDef`: a typed `ObjectType<T>` was not assignable to `IObjectType<unknown>` (variance through `rules`, `index`, `required`). `ArrayType<T>` and `MapType<T>` type their `items` as `DefOf<T>` so that they fit typed property definitions.
- **An error with empty arguments is not an error** (`{ _x: {} }`): plan-003's `hasErrors` is content based. Rules must return arguments (`{ _x: true }` or `{ _x: { … } }`). This is easy to miss and deserves a decision.
- **Rules run at the end of every validation pass**, gated by their prerequisites (the old array ran its rule on `rule` scope only). A target rule's previous result is removed before it runs again, so a fixed value clears it even when another property triggered the validation.
- **New error ids:** `_numPattern` (number patterns), `_tplLength` (tuple length), `_mapKey` (invalid map keys, on `_`). `_lstItemRequired` is gone: a blank item gets `_required` on its own key.
- **Every element type accepts a blank target as valid** (T9 a, applied to elements too: the old array wrote `{ _: REQUIRED_ERROR }`).
- **Tuple slots and collection items are required**; object properties follow `required`.
- **`prepare` throws when the parent is not prepared** (the old code dereferenced `undefined`). `ElementInfo.path` is the selector in the parent, `docPath` the full path, and `parent` is `undefined` at the root.
- **Dropped: the optional pristine child view skip** of `Tobject.validate` (an optional child view that was not being edited was not validated). It is a view concern, to decide in spec-005. Decided in plan-005 V9: an absent optional element reads `undefined`, so there is no default child view to skip.
- **New helpers:** `ObjectType.isA(type)`, `ObjectType.indexDef` (merged index), `UnionObjectType.variantOf(obj)` and `variant(name)`, `ArrayType.itemKey(item, i)`, `NUMBER_PATTERNS`.
- **Core tests import `@joe/core` from `dist/`** (Jest does not use the `@joe/source` condition): build core before running `nx test @joe/core` alone. `run-many -t build typecheck test` handles it.

## Test plan

Tests live in `Joe/libs/joe/core/tests/typedefs/` (Node Jest + SWC). Element info is the real `ElementInfo` (T11); views are hand-written fakes implementing `$validate`/`$validation`/`$parent` where a test needs them.

| Area | Ported from `Joe-Old` | New |
|---|---|---|
| Scalars | `validations.test.ts`: the 4 `S_ENUM` cases | One test per constraint and per number pattern; blank values; spread derivation (T5) |
| Object | `validations.test.ts`: valid society, `name = undefined`, invalid child address, removed invalid address (on JSON) | Inheritance, lazy recursion, rules and prerequisites, async rules, index values/paths/labels, `isNew` |
| Array / tuple | `core.test.ts` index search (on JSON with `readPath`) | Keys `(id)`/`[i]`, `enforceState`, duplicate index, tuple slots, multi-dimension |
| Map | — | Scalar and object entries, key validation, length errors |
| Union | — | Variant resolution, defaults, errors |
| Prepare | `path.test.ts`: element paths of "SG society" (on JSON) | Nested paths, detach and re-prepare, `retype` |
| Summary | `validations.test.ts`: summary has messages | Messages for inherited properties, map and list errors |
| Side effects | — | Importing the module registers nothing (registry and factory untouched) |

The view-level tests (`edition.test.ts`, `changeset.test.ts`, view parts of `path.test.ts` and `validations.test.ts`) are ported in spec-005.

## Follow-ups (outside this plan)

- **spec-005 (views):** implement the view materializer (`readAsView`/`assignNewViews` logic switching on `handler.kind`), `ArrayViewFactory`/`MapViewFactory` equivalents, `viewctor` registration; call `prepare` explicitly where `defaultValue()` used to prepare (T12); use `sortByIndex` for sorted collections; port the view-level tests.
- **`@joe/types-library`:** rebuild the `t` catalog (`t.string.word`, `t.object.as`, `t.array.of`, …) on the new classes. Consider replacing its global mutable `get`/`set` maps with an explicit, typed type registry.
- **viewmodels:** `isNew`, `getLabel`, `getIndexPath` and `validateAsync` (now a `Promise`) are the type APIs they use.
