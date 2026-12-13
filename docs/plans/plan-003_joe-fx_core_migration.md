# Plan 003 - joe-fx core migration

Status: Implemented (follow-ups pending in spec-004, spec-005 and viewmodels)

Spec: [spec-003_joe-fx_core_ migration.md](<../spec/spec-003_joe-fx_core_ migration.md>)

Depends on: [plan-002](plan-002_joe-fx_core_types_migration.md) (type contracts in `common/types/`).

## Overview

Rewrite the runtime part of [Joe-Old/joe-fx/src/lib/core/](../../Joe-Old/joe-fx/src/lib/core/) into `@joe/core`, under `Joe/libs/joe/core/src/lib/common/`. `types.ts` is out of scope: plan-002 already migrated it.

| Old file | Lines | Content |
|---|---|---|
| `constants.ts` | 78 | Joe path grammar symbols |
| `enums.ts` | 178 | 8 runtime enums |
| `types-helper.ts` | 127 | `as*`/`is*` checks, `asMutable`, `clone`, `toArray`, `removeFrom` |
| `types-tester.ts` | 322 | more `is*` checks, string/array/object comparison, sort comparers |
| `types-info.ts` | 220 | `MetadataHelper` (element info attached to JSON), `NULL_ViewElement`, `NULL_Editor` |
| `loggers.ts` | 287 | `Logger` class and the `JoeLogger` singleton |
| `messages.ts` | 258 | `RuntimeError` (error-text registry), `RuntimeMessage`, `RuntimeSummary` |
| `paths.ts` | 611 | Joe path grammar: parse, encode/decode selectors, `readPath`/`writePath` |
| `validations.ts` | 470 | `ElementValidationState`, `ListValidationState`, `ValidationHandler`, error constants |

New layout:

```text
Joe/libs/joe/core/src/lib/common/
|-- types/              # plan-002 (type-only) + additions listed in C17
|-- constants.ts        # path grammar symbols
|-- guards.ts           # type guards (types-helper + types-tester, deduplicated)
|-- utils.ts            # asRef, clone, toArray, removeFrom
|-- compare.ts          # equality helpers and sort comparers
|-- emitter.ts          # typed event emitter (replaces RxJS Subject)
|-- reactivity.ts       # injected signal factory (no Angular import)
|-- logger.ts           # Logger + JoeLogger
|-- messages.ts         # error-text registry, element messages, ValidationSummary
|-- validation.ts       # ValidationState, ListValidationState, error constants
|-- metadata.ts         # element info store (replaces MetadataHelper)
|-- paths/
|   |-- path-parser.ts  # pure string grammar: split, parse, format, encode/decode
|   |-- path-resolver.ts# readPath / writePath on views and prepared JSON
|   `-- index.ts
`-- index.ts            # barrel of the runtime modules
```

`Joe/libs/joe/core/src/index.ts` re-exports `./lib/common/index.js` next to the types barrel. The placeholder `lib/core.ts` (`core()`, `createJoeSignal`, `createJoeComputed`) is removed with its spec once nothing uses it.

```mermaid
flowchart LR
  Types["types/ (type-only)"]
  Constants["constants"]
  Guards["guards"]
  Utils["utils"]
  Compare["compare"]
  Emitter["emitter"]
  Logger["logger"]
  Messages["messages"]
  Validation["validation"]
  Metadata["metadata"]
  Parser["paths/path-parser"]
  Resolver["paths/path-resolver"]
  Utils --> Guards
  Compare --> Guards
  Messages --> Guards
  Validation --> Guards
  Validation --> Constants
  Validation --> Logger
  Validation --> Parser
  Validation --> Utils
  Validation --> Reactivity["reactivity"]
  Metadata --> Guards
  Parser --> Constants
  Resolver --> Parser
  Resolver --> Metadata
  Types -.->|"import type"| Messages & Validation & Metadata & Resolver & Emitter
```

There are no cycles. The old `core/` had one (`types-helper` ↔ `types-tester`, `paths` ↔ `types-info`).

## Guiding principles

1. **Implement the plan-002 contracts.** Runtime classes implement the `I*` types from `common/types/` (`IValidationState`, `IValidationSummary`, `IElementMessage`, `IElementInfo`). The contracts are not changed to fit the old code.
2. **No RxJS.** `@joe/core` never imports `rxjs`. State is exposed as a signal (`ReadableValue`); discrete events go through `emitter()` (C7). Rule of thumb: *if a late subscriber needs the current value, it is state (a signal); if it only needs to know that something happened, it is an event (an emitter)*.
3. **No Angular dependency.** `@joe/core` does not import `@angular/core`, in its sources or its tests, and `@angular/core` is removed from its `package.json`. Reactive values are created through an injected signal factory (C24): core ships a minimal default, and `@joe/viewmodels` plugs in Angular's `signal()` at bootstrap so that Angular `computed`/`effect` track Joe state.
4. **`unknown` instead of `any`** in public signatures, with real type guards (`v is T`) so that callers narrow instead of casting.
5. **Functions over static classes.** `MetadataHelper`, `RuntimeError` were static-only classes; they become module functions (tree-shakable, easy to test). Classes stay where there is per-instance state (`Logger`, `ValidationState`, `ValidationSummary`).
6. **No import side effects.** The old `messages.ts` registered translators at import time and `data-info.ts` registered its factory at import time. Built-in translators become a default table (C9); `package.json` gets `"sideEffects": false`.
7. **Remove dead code, fix known bugs.** 36 of the 111 exports have no consumer outside `core/` in `Joe-Old`. They are dropped unless the rewrite needs them internally. Defects found while reading are listed in [Defects fixed](#defects-fixed) and each one gets a regression test.
8. **`type` instead of `interface`**, `I` prefix for object contracts, `S` suffix for signal-typed members, `$` prefix for view element members (plan-002 naming conventions).
9. **Data stays JSON.** Element metadata is no longer written on the JSON objects (C11), and `clone()` keeps JSON semantics (C4).

## Proposed changes (design decisions)

The `C` numbering keeps these decisions apart from plan-002's `D1`-`D28`. Items marked ⚠ change behaviour, not only names.

| # | Decision | Rationale |
|---|---|---|
| C1 | Split by responsibility. `types-helper.ts` and `types-tester.ts` are merged, deduplicated and re-split into `guards.ts` (predicates), `utils.ts` (value helpers) and `compare.ts` (equality and sorting) | The two old files overlapped (`asString`/`isString`, `asDate`/`isDate`, `asFunction`/`isFunction`/`isType`) and depended on each other circularly. |
| C2 | One guard per concept, typed `isX(value: unknown): value is X`. Duplicates removed (see [mapping](#guardsts)). Names that hid their meaning are made explicit: `asArray` → `isNonEmptyArray`, `isStringAssigned` → `isNonBlankString`, `isObjAssigned` → `isNonEmptyObject` | `asX` read like conversions but were predicates. `asArray` tested *non-empty* arrays, which `isArray` did not. |
| C3 | `asMutable()` → `asRef()` returning a `Ref<T>` | Plan-002 D2 follow-up. |
| C4 | Keep `clone()` with JSON semantics (`JSON.parse(JSON.stringify())`) and type it `clone<T>(value: T): T` with that semantics documented | Joe data is JSON. JSON cloning also drops non-JSON members, which is wanted when cloning a prepared object. `structuredClone` would copy `Date`s and fail on functions. |
| C5 ⚠ | `compare(a, b, asc)` returns `0` when `a === b`. `compareObj` (limited to 5 keys, all keys computed eagerly) becomes `sortComparer<T>(keys)`, which accepts any number of keys and stops at the first non-zero result. The `!` suffix (descending) is kept and typed: `SortKey<T> = KeyOf<T> \| \`${KeyOf<T>}!\`` | `compare` never returned `0`, so multi-key sorts never fell through to the second key. |
| C6 | Drop the unused string/array helpers (`sameString`, `sameStringEnding`, `containsString`, `sameArrays`, `ensureStarting`). `sameObject` becomes `shallowEqual` | No consumer. They are one-liners with `localeCompare` / `includes` if a later plan needs them. |
| C7 | Add `emitter<Events>()` (spec rule) returning an `IEmitter<Events>`: `on` (returns the unsubscribe function), `once`, `emit`, `clear(type?)`. `emit` iterates over a snapshot of the handlers, and the `data` argument is optional when the event payload is `void` | Replaces RxJS `Subject` for `Setview.onViewChanged`-like and viewmodel `onChanged` notifications. A snapshot lets a handler unsubscribe itself during `emit`. See [Emitter](#emitter). |
| C8 ⚠ | `Logger`: replace `isProd` with `level: 'off' \| 'error' \| 'info' \| 'debug'` (default `'info'`), apply `%c` CSS styling only in a browser, make the console sink injectable (`new Logger({ sink })`), and let `debug()` take a lazy `() => unknown` (absorbs `debug2`). Drop the unused `data`, `debug2`, `groupKO`, `groupOK`, `separator` and `env` | Old `%c` output prints raw CSS in Node (Next.js). `isProd` silenced everything except `error`, which maps to `level: 'error'`. An injected sink makes logging testable. |
| C9 ⚠ | `RuntimeError` static class → module functions: `registerErrorText(id, fn)`, `errorText(id, args)`, `errorsText(entries)`, `toErrorText(payload, maxLength = 100)` (was `asString`), `toError(payload)` (was `asError`). The registry is a `Map`. Built-in texts (`_required`, `_badtype`) live in a default table that `errorText` falls back to, so nothing runs at import | No side effect at import; registered texts override the built-in ones. |
| C10 ⚠ | `RuntimeMessage` class → `elementMessage(msg, path, qualifier, type = 'error')`, which returns a frozen `IElementMessage`. `RuntimeSummary` → `ValidationSummary implements IValidationSummary`. `isValid` is derived from the messages instead of a separate flag. `fill(view)` → `fillFromView(view)` and `fillErrors(errors: ValidationErrors)` | Plan-002 D21 made messages plain data. Fixes the `qualier` typo. |
| C11 ⚠ | `MetadataHelper` (a `Symbol` property written on each JSON object and view) → `metadata.ts` functions backed by a module-private `WeakMap<object, IElementInfo>`: `getInfo`, `ensureInfo`, `linkInfo`, `clearInfo`, `isPrepared`, `releaseInfo` (was `releaseDoc`), `detachInfo`, `isView`. The info factory stays injected (`registerElementInfoFactory`), since `ElementInfo` is a views class (spec-005). Calling `ensureInfo` with no factory registered throws an explicit error | User JSON is no longer modified: frozen or sealed objects work, and nothing leaks into spreads or `Object.assign`. The `WeakMap` releases info together with the object. |
| C12 | `toPropertyTypology(def)` → `propertyKindOf(def): PropertyKind`, which narrows on `def.type` and tells a tuple from a list by the shape of `items` (plan-002 D10). `isSchema` → `isTypeDef(value): value is AnyDef`, checked against a `TYPE_KEYS` constant declared `satisfies readonly TypeKey[]` with an exhaustiveness test. `isJoeType` → `isRuntimeType(value): value is AnyType`. `readTypeName` → `typeNameOf(obj)` | The old list had `integer` and `date`, which are not Joe type keys. Deriving it from `TypeKey` keeps the list in step with the definitions. |
| C13 | Move `NULL_ViewElement`, `NULL_Editor` and `cacheValueAsValue` to the views plan (spec-005). Recommend replacing the `NULL_ViewElement` edit-cache marker with a module-private `unique symbol` there | They are internals of `Objview` and its editor, used as an "explicitly unset" marker in the edit cache. A full `IViewElement` stub is the wrong tool for that. |
| C14 ⚠ | Paths: split into a **pure parser** (`path-parser.ts`, string → `Selector[]` and back) and a **resolver** (`path-resolver.ts`, which walks views or prepared JSON). `SelectorTypes` and the untyped `SelectorDef` become a discriminated union `Selector` (see [Paths](#paths)). Add `formatPath(selectors)` as the inverse of `parsePath` | The selector value is typed per kind (no `any`). A round trip `formatPath(parsePath(p)) === normalizePath(p)` can be tested. |
| C15 ⚠ | One traversal for read and write: `writePath` resolves the parent with the same code as `readPath`, then sets the last segment. It supports every selector kind and uses `$get`/`$set`/`$parent`/`$root` on views (plan-002 D28) | The old `_write` duplicated the read switch, called `result.set(value)` without the key, did not support `(index)` selectors, and called `parent()` instead of `$parent()`. |
| C16 ⚠ | `splitPath` rewritten as a single-pass scanner with a nesting depth for `()`, `[]` and `{}`: `>` splits only at depth 0 | The old state machine lost what it had accumulated when a nested `(` opened inside a parenthesis. The 3 ported `splitPath` tests plus deeper nesting cases cover it. |
| C17 | Type-only additions to `common/types/core.types.ts`: `IEmitter<Events>`, `ValidationRule<T>`, `ValidationFn<T>`, `AsyncValidationFn<T>`. `ValidationRule.prerequisits` is renamed `prerequisites` and typed `readonly string[]` (no `string \| string[]`) | These are contracts used by typedefs (spec-004), so they belong with the other type-only contracts. |
| C18 ⚠ | Validation: one reactive base class `ValidationState<T>` (was `ElementValidationState`) implements `IValidationState<T>`; its `errorsS` is created with `createSignal` (C24). **Every** mutation publishes a new `Ref` on `errorsS` through one private `commit()`. `ListValidationState extends ValidationState` adds `merge`, `getItemState`, `setItemError` and `setItemState`. `ValidationHandler` is dropped (see C19). Shared logic becomes pure functions on `ValidationErrors`: `hasErrors`, `isUnassigned`, `matchPrerequisites` | The three classes repeated `clear`, `isValid`, `result`, `unassigned`, `withError`, `debug` and `matchPrerequisits`. Several mutations did not notify the signal (see [Defects](#defects-fixed)). |
| C19 | Scalar validation (`string`, `number`, `boolean`, `xobject` types, which used a non-reactive `ValidationHandler`) should return `ErrorEntries \| undefined` directly. This is recommended to spec-004. Until then, those types use `ValidationState`; a signal per call is cheap | A scalar has no state to keep: its validation is a pure function. |
| C20 ⚠ | "Required" and "async running" errors are recognised by their content (`isRequiredError(entries)`: has `_required`; `isCheckingError(entries)`: has `asyncrule.running`), not by `=== REQUIRED_ERROR` identity. The constants stay exported, deep-frozen and typed `ErrorEntries` | Identity breaks as soon as errors are cloned, serialised or come back from a server. Freezing stops callers from mutating the shared constant. |
| C21 | `nullValidationState()` returns a shared frozen `IValidationState` that is always valid and ignores writes | Plan-002 follow-up. It replaces `NULL_ValidationState`. |
| C22 | `enums.ts` is not migrated. The unions from plan-002 replace the enums, with **no** `as const` companion objects (`'state'` reads as well as `ValidationScopes.State`). `DataAction` is dropped (no consumer since D23). `SelectorTypes` becomes the internal `Selector['kind']` (C14) | Closes the plan-002 "enums plan" follow-up. Companion objects can be added later if a consumer needs to iterate over the values. |
| C24 ⚠ | **Injected reactivity.** Add `reactivity.ts`: `SignalFactory = <T>(initial: T) => WritableValue<T>`, `configureReactivity({ signal })` and `createSignal(initial)`. The default factory is a minimal non-tracking `WritableValue` (a getter closure with `set`/`update`). `@joe/viewmodels` calls `configureReactivity({ signal })` with Angular's `signal` in its `provideJoe()` environment initializer. Angular's `WritableSignal<T>` already satisfies `WritableValue<T>` (plan-002 D1), so no adapter code is needed. `createSignal` is read when a state is built, so configuration must happen before any model is loaded; a dev-mode warning is logged if it is called after states exist | `@joe/core` stays framework-free (Next.js/Node use the default), while Angular consumers keep fine-grained reactivity on `errorsS` and `modelS`. Rejected alternatives: the TC39 signals polyfill (new dependency, and Angular would not track it), and dropping `errorsS` from the contracts in favour of emitter events (larger contract change, and viewmodels would rebuild signals by hand). |
| C25 | Remove the Angular-based placeholder `lib/core.ts` (`core`, `createJoeSignal`, `createJoeComputed`) and its spec. `@joe/types-library`'s placeholder `createLibrarySignal` uses `createSignal` instead. Move the plan-002 type tests that check Angular `signal()` against `ReadableValue`/`WritableValue`/`modelS`/`errorsS` to `@joe/viewmodels/tests`, where Angular is a legitimate dependency. Remove `@angular` from `transformIgnorePatterns` in `core/jest.config.cts` | Closes the last imports of `@angular/core` in the package. The contract stays checked against Angular, in the package that relies on it. |
| C23 | Constants stay named exports (`PATH_ROOT`, …). The unused ones are dropped (`DOUBLE_PREFIX`, a duplicate of `NUMERIC_PREFIX`, `QUOTE`, `DOUBLEQUOTE`, `REFRESH_DATAPATH`). Every constant is typed as its literal (`const PATH_ROOT = '$'`) | Literal types let the parser narrow on them. |

## Mapping: old → new

`—` = dropped. The number in brackets is how many `Joe-Old` files outside `core/` reference the old name.

### constants.ts

| Old | New | Note |
|---|---|---|
| `PATH_UNASSIGNED` (7), `PATH_ROOT` (17), `PATH_LOCAL` (2), `PATH_PARENT` (0), `PATH_NEXT` (4) | same | C23 (`PATH_PARENT` used by the parser) |
| `KEYVALUE_SEPARATOR`, `KEYVALUEPAIR_SEPARATOR`, `NUMERIC_PREFIX` (0) | same | Used by the parser |
| `DOUBLE_PREFIX`, `QUOTE`, `DOUBLEQUOTE`, `REFRESH_DATAPATH` (0) | — | C23 |

### enums.ts

| Old | New | Note |
|---|---|---|
| `ValidationScopes` (21) | `ValidationScope` union (plan-002) | C22 |
| `PropertyTypology` (18) | `PropertyKind` union (plan-002) | C22 |
| `ElementNotifications` (10), `ModelNotifications` (3) | `ElementNotification`, `ModelNotification` unions | C22 |
| `EStateChanges` (4) | `ChangeOp` union | C22 |
| `ElementMessageType` (3) | `MessageSeverity` union | C22 |
| `SelectorTypes` (0) | `Selector['kind']` | C14 |
| `DataAction` (0) | — | C22 |

### guards.ts

| Old | New | Note |
|---|---|---|
| `isBlank` (17) | `isBlank(v): v is null \| undefined` | |
| `isAssigned` (9) | `isAssigned<T>(v: T): v is NonNullable<T>` | |
| `isString` (1), `asString` (11) | `isString` | C2 |
| `isNumber` (1), `asNumber` (0) | `isNumber` | C2 |
| `isBoolean` (1), `asBoolean` (0) | `isBoolean` | C2 |
| `isDate` (0), `asDate` (0) | `isValidDate` | Rejects `Invalid Date` |
| `isFunction` (4), `asFunction` (0), `isType` (0) | `isFunction` | C2 |
| `asObject` (4), `isJsObject` (1), `isStringMap` (0) | `isObject(v): v is Record<PropertyKey, unknown>` | `isJsObject` also accepted functions. No consumer relied on that |
| `isStrictStringMap` (0) | `isPlainObject` | Kept for `isDataAssigned` |
| `isPrimitive` (0) | — | |
| `isScalar` (3) | `isScalar(v): v is Scalar` | ⚠ Now `false` for `undefined`, `symbol` and `bigint` |
| `isArray` (9) | `Array.isArray` (dropped) | Built-in |
| `asArray` (6), `isArrayAssigned` (4) | `isNonEmptyArray<T>(v): v is [T, ...T[]]` | C2 |
| `isEmptyArray` (1) | `isEmptyArray` | |
| `isStringAssigned` (5) | `isNonBlankString` | C2 |
| `isEmptyString` (1) | `isBlankString` | Whitespace only |
| `isObjAssigned` (3), `isEmptyObj` (1) | `isNonEmptyObject`, `isEmptyObject` | |
| `isDataAssigned` (4) | `isDataAssigned` | Same semantics, documented. Port test |
| `isPromise` (8) | `isPromiseLike<T>(v): v is PromiseLike<T>` | |
| `isSchema` (1), `isJoeType` (1) | `isTypeDef`, `isRuntimeType` | C12 |
| `isViewElement` (8) | `isViewElement(v): v is IViewElement` (in `metadata.ts`) | Checks `$src` |

### utils.ts and compare.ts

| Old | New | Note |
|---|---|---|
| `asMutable` (3) | `asRef` | C3 |
| `clone` (6) | `clone` | C4 |
| `toArray` (2) | `toArray<T>(v: T \| readonly T[] \| undefined): T[]` | |
| `removeFrom` (0) | `removeFrom` | Needed by list views (spec-005) |
| `ensureStarting` (0) | — | |
| `compare` (1) | `compare` | C5 ⚠ returns 0 on equality |
| `compareObjProp`, `compareObj` (0) | `sortComparer<T>(keys: readonly SortKey<T>[]): Comparer<T>` | C5 |
| `sameObject` (1) | `shallowEqual` | C6 |
| `sameString`, `sameStringEnding`, `containsString`, `sameArrays` (0) | — | C6 |

### logger.ts

| Old | New | Note |
|---|---|---|
| `Logger` (2), `JoeLogger` (20) | `Logger`, `JoeLogger` | C8 |
| `isProd` (7 usages) | `level` | `isProd = true` ≈ `level = 'error'` |
| `action`, `debug`, `error`, `group`, `endgroup`, `groupedInfo`, `header`, `indent`, `unindent`, `info`, `log`, `reset` | same | Used |
| `debug2` | `debug(() => …)` | C8 |
| `data`, `groupKO`, `groupOK`, `separator`, `env` | — | No consumer |

### messages.ts

| Old | New | Note |
|---|---|---|
| `RuntimeError.register` (19 usages) | `registerErrorText` | C9 |
| `RuntimeError.errorText` (9) | `errorText` | C9 |
| `RuntimeError.asText` | `errorsText` | C9 |
| `RuntimeError.asString` (4) | `toErrorText` | C9 |
| `RuntimeError.asError` (3) | `toError` | C9 + bug fix |
| `TranslatorFn` (0) | `ErrorTextFn = (args: JsonObject) => string` | |
| `RuntimeMessage` (3) | `elementMessage()` | C10 |
| `RuntimeSummary` (4) | `ValidationSummary` | C10 |

### validation.ts

| Old | New | Note |
|---|---|---|
| `ElementValidationState<T>` (2) | `ValidationState<T>` | C18 |
| `ListValidationState` (7) | `ListValidationState` | C18 |
| `ValidationHandler` (4) | — | C19 |
| `ListValidationState.FROM` | `new ListValidationState(errors)` | Fixes the stale signal |
| `matchPrerequisits` | `matchPrerequisites` | Spelling. One implementation |
| `matchesRequiredConstraint` | `checkRequired(target, required, value)` | Now notifies |
| `checking(error)` | `isCheckingError(entries)` | C20 |
| `REQUIRED_ERROR` (2), `ASYNCRULE_RUNNING_ERROR` (1) | same, deep-frozen, `ErrorEntries` | C20 |
| `ASYNCRULE_UNIQUEINDEX_ERROR` (0) | — | |
| `ElementErrorResults<T>` (0) | `ValidationErrors<T>` (plan-002) | |
| `ValidationRule<T>` (3), `ValidationFunc<T>` (0), `AsyncValidationRule<T>` (1) | `ValidationRule<T>`, `ValidationFn<T>`, `AsyncValidationFn<T>` in `core.types.ts` | C17 |
| `NULL_ValidationState` (from `types.ts`) | `nullValidationState()` | C21 |

### metadata.ts (was types-info.ts)

| Old | New | Note |
|---|---|---|
| `MetadataHelper.initTypeInfoFactory` | `registerElementInfoFactory` | C11 |
| `DataInfoConstructor` (0) | `ElementInfoFactory = (obj: object, type: ElementType) => IElementInfo` | A function, not a constructor |
| `getTypeInfo`, `getTypeInfoWithCheck` | `getInfo(obj: unknown): IElementInfo \| undefined` | One safe accessor |
| `getTypeInfoSafe`, `unsureTypeInfo` | `ensureInfo(obj, type)` | |
| `isNotPrepared` | `isPrepared` (negated) | |
| `clearTypeInfo`, `link`, `releaseDoc`, `detach`, `asView` | `clearInfo`, `linkInfo`, `releaseInfo`, `detachInfo`, `isView` | |
| `toPropertyTypology` (4) | `propertyKindOf` | C12 |
| `readTypeName` (1) | `typeNameOf` | C12 |
| `NULL_ViewElement` (1), `NULL_Editor` (0), `cacheValueAsValue` (2) | Views plan (spec-005) | C13 |

### paths/

| Old | New | Note |
|---|---|---|
| `SelectorDef` (internal), `SelectorTypes` | `Selector` (exported union) | C14 |
| `parsePart` (0) | `parsePath(path): readonly Selector[]` | C14 |
| — | `formatPath(selectors): string` | C14 |
| `splitPath` (2) | `splitPath` | C16 |
| `readPath` (8) | `readPath<T>(current, path, options?: { skipLast?: number })` | `forgetLast` → `skipLast` |
| `writePath` (1) | `writePath` | C15 |
| `normalizePath` (2), `pathFromParent` (3) | same | |
| `toPath` (1) | `joinPath(parent, segment)` | Same rule (no duplicate segment), documented |
| `encodeSelector` (2), `decodeIndexValues` (2), `decodeOneSelectorValue` (1) | `encodeIndexValue`, `decodeIndexValue`, `decodeScalarSelector` | Typed with `IndexValue` (plan-002) |
| `decodeKeyValues` (1) | `decodeIndexObject` | |
| `indexObjAsIndexSelector` (1), `wrapAsIndexSelector` (2), `wrapAsPositionSelector` (5), `decodePositionSelector` (1) | `indexSelector(value)`, `positionSelector(n)`, `parsePositionSelector(s)` | One builder per selector kind |
| `isMatchingIndexObj` (2), `isMatchingSelector` (1) | `matchesIndexObject`, `hasPath` | |
| `extractContent` (3), `isTextArray` (1), `isTextObject` (1), `countChar` (1) | internal to the parser | Covered through `parsePath` tests |
| `getParentProperty`, `isPath` (0) | — (`isPath` internal) | |

## Sketches

Illustrative only. Exact signatures are settled during implementation and covered by tests.

### Emitter

```ts
// types/core.types.ts
export type EventHandler<T> = (data: T) => void;
export type EmitArgs<T> = [T] extends [void | undefined] ? [data?: T] : [data: T];
export type IEmitter<Events extends Record<string, unknown>> = {
  on<K extends keyof Events>(type: K, handler: EventHandler<Events[K]>): () => void;
  once<K extends keyof Events>(type: K, handler: EventHandler<Events[K]>): () => void;
  emit<K extends keyof Events>(type: K, ...args: EmitArgs<Events[K]>): void;
  clear(type?: keyof Events): void;
};

// emitter.ts
export function emitter<Events extends Record<string, unknown>>(): IEmitter<Events> {
  const map = new Map<keyof Events, Set<EventHandler<any>>>();
  const off = (type: keyof Events, fn: EventHandler<any>) => {
    const set = map.get(type);
    if (set?.delete(fn) && set.size === 0) map.delete(type);
  };
  return {
    on(type, fn) {
      let set = map.get(type);
      if (!set) map.set(type, (set = new Set()));
      set.add(fn);
      return () => off(type, fn);
    },
    once(type, fn) {
      const unsubscribe = this.on(type, (data) => { unsubscribe(); fn(data); });
      return unsubscribe;
    },
    emit(type, ...args) {
      const set = map.get(type);
      if (set) for (const fn of [...set]) fn(args[0]); // snapshot: handlers may unsubscribe
    },
    clear(type) {
      type === undefined ? map.clear() : map.delete(type);
    },
  };
}

// usage (viewmodels, later plan)
type ViewModelEvents = { changed: ElementEvent; released: void };
const events = emitter<ViewModelEvents>();
const off = events.on('changed', (e) => …);
events.emit('released');
```

A handler that throws stops the `emit` loop and the error reaches the emitter, as with a synchronous RxJS `Subject`. Error isolation can be added later if viewmodels need it.

### Paths

```ts
export type Selector =
  | { readonly kind: 'root' }                                   // $
  | { readonly kind: 'local' }                                  // .
  | { readonly kind: 'parent' }                                 // ..
  | { readonly kind: 'property'; readonly name: string }        // name
  | { readonly kind: 'position'; readonly index: number }       // [2]
  | { readonly kind: 'indexValues'; readonly value: IndexValue }  // (Xxx,#12)
  | { readonly kind: 'indexObject'; readonly match: Readonly<Record<string, string | number>> }; // {kind: main}

parsePath('$>addresses>(sg-main)>city');
// [{kind:'root'}, {kind:'property',name:'addresses'}, {kind:'indexValues',value:'sg-main'}, {kind:'property',name:'city'}]
```

`readPath` steps through the selectors. On a view (`isViewElement`) it uses `$root()`, `$parent()` and `$get()`, and plain member access for properties. On prepared JSON it goes through `getInfo(obj)`. `indexValues` finds the item type through `getInfo(items[0]).type` (an `IObjectType` with `buildIndexObjFromSelectorValue`) and matches with `matchesIndexObject`.

### Validation

```ts
export class ValidationState<T = unknown> implements IValidationState<T> {
  #errors: ValidationErrors<T>;
  // createSignal comes from reactivity.ts (C24): Angular's signal() when configured, else the default.
  readonly #errorsS: WritableValue<Ref<ValidationErrors<T>>> = createSignal(asRef({} as ValidationErrors<T>));
  get errorsS(): ReadableValue<Ref<ValidationErrors<T>>> { return this.#errorsS; }
  initialized = false;

  constructor(errors?: ValidationErrors<T>) { this.#errors = errors ?? ({} as ValidationErrors<T>); this.#commit(); }
  get errors() { return this.#errors; }

  setItemErrors(target: KeyOf<T> | '_', entries: ErrorEntries | undefined): void {
    /* mutate this.#errors */ this.#commit();
  }
  protected replace(errors: ValidationErrors<T>) { this.#errors = errors; this.#commit(); }
  #commit() { this.#errorsS.set(asRef(this.#errors)); }
  // clear, isValid, result, unassigned, withError, matchPrerequisites, checkRequired, debug
}
```

## Defects fixed

Each one gets a regression test.

| # | Old location | Defect | Fix |
|---|---|---|---|
| B1 | `types-tester.ts` `compare` | Never returns `0`, so `compareObj` never uses its 2nd-5th keys | C5 |
| B2 | `types-tester.ts` `compareObj` | Computes every key eagerly, and throws beyond 5 keys | C5 |
| B3 | `validations.ts` `ValidationHandler.merge` | Tests `validation.withError` (the function, always truthy) instead of calling it | Class dropped (C19). `ListValidationState.merge` is tested |
| B4 | `validations.ts` `ListValidationState.merge` | Mutates the caller's `childrenErrors` (`delete childrenErrors['_']`) and replaces `errors` without notifying `errorsS` | Copies its input and commits |
| B5 | `validations.ts` `ListValidationState.FROM` | Replaces `errors` after the signal was created with the old object | Constructor argument, then commit |
| B6 | `validations.ts` `matchesRequiredConstraint` | Mutates `errors` without notifying `errorsS` | `checkRequired` commits |
| B7 | `validations.ts` `ListValidationState.matchPrerequisits` | Ignores the single-string form handled by the element variant | One shared `matchPrerequisites` (C17 makes it an array) |
| B8 | `messages.ts` `asError` | Missing `else`: a string `payload.error` falls through to `payload.error.detail` | Rewritten as `toError` |
| B9 | `paths.ts` `_write` | Last segment calls `result.set(value)` without the key | C15 |
| B10 | `paths.ts` `_write` | `(index)` selectors are not supported, and the `{…}` branch passes an object to `buildIndexObjFromSelectorValue` | C15 |
| B11 | `paths.ts` `splitPath` | A nested `(` inside an open parenthesis resets the accumulated part | C16 |
| B12 | `paths.ts` `isPath` | `path.startsWith` throws on `undefined`, although `(path \|\| '')` guards the first test | Typed `string`, internal |
| B13 | `paths.ts` `isMatchingIndexObj` | Returns `false` for an empty selector, and a selector key missing from the instance keeps the previous `matching` value | Every key must match. An empty selector matches nothing, explicitly |
| B14 | `types-tester.ts` `isSchema` | Accepts `integer` and `date`, which are not Joe type keys | C12 |
| B15 | `validations.ts` `matchPrerequisits` | Returns `true` as soon as the first prerequisite has no error, so the following ones are never checked (a rule's prerequisites are `[target, ...extra]`, the extra ones were ignored) | `matchPrerequisites` requires every prerequisite to be free of errors |

## File impact

| File | Change |
|---|---|
| `Joe/libs/joe/core/src/lib/common/{constants,guards,utils,compare,emitter,logger,messages,validation,metadata}.ts` | Create |
| `Joe/libs/joe/core/src/lib/common/paths/{path-parser,path-resolver,index}.ts` | Create |
| `Joe/libs/joe/core/src/lib/common/index.ts` | Create (runtime barrel) |
| `Joe/libs/joe/core/src/lib/common/types/core.types.ts` | Add `IEmitter`, `EventHandler`, `EmitArgs`, `ValidationRule`, `ValidationFn`, `AsyncValidationFn` (C17) |
| `Joe/libs/joe/core/src/index.ts` | Re-export `./lib/common/index.js` |
| `Joe/libs/joe/core/src/lib/common/reactivity.ts` | Create (C24) |
| `Joe/libs/joe/core/src/lib/core.ts`, `Joe/libs/joe/core/tests/core.spec.ts` | Remove (C25) |
| `Joe/libs/joe/library/src/lib/library.ts` | Use `createSignal` instead of `createJoeSignal`/`createJoeComputed` (C25) |
| `Joe/libs/joe/core/tests/types/{core,view}.types.spec.ts` | Move the Angular `signal()` assignability checks to `Joe/libs/joe/viewmodels/tests/` (C25) |
| `Joe/libs/joe/core/jest.config.cts` | Drop `@angular` from `transformIgnorePatterns` (C25) |
| `Joe/libs/joe/core/package.json` | Remove the `@angular/core` dependency. Add `"sideEffects": false` |
| `Joe/libs/joe/viewmodels/src/` | `provideJoe()` environment initializer calling `configureReactivity({ signal })` (C24) |
| `CLAUDE.md` | `@joe/core` constraint: no Angular dependency at all |
| `Joe/libs/joe/core/tests/common/*.spec.ts` | Create (see Test plan) |
| `docs/plans/plan-002_joe-fx_core_types_migration.md` | Tick the enums, validations and type-helpers follow-ups, with a pointer to this plan |

No new dependency. `@angular/core` is **removed** from `@joe/core`.

## Implementation checklist

1. [x] Review and accept decisions C1-C25.
2. [x] Remove Angular from `@joe/core` (C25): delete `lib/core.ts` and its spec, update the `library.ts` placeholder, move the Angular assignability type tests to `@joe/viewmodels`, clean `jest.config.cts` and `package.json`, update CLAUDE.md.
3. [x] `reactivity.ts` (C24), with tests: default factory `set`/`update`/read, `configureReactivity` swaps the factory (a fake factory counting calls), states built afterwards use it. The Angular side (`configureReactivity({ signal })` tracked by `computed`, default not tracked) is tested in `viewmodels/tests/joe-core-reactivity.spec.ts`. `configureReactivity` logs a `JoeLogger.info` message when values were created with the previous factory.
4. [x] `constants.ts` (C23).
5. [x] `guards.ts` (C1, C2, C12 guards), `utils.ts` (C3, C4) and `compare.ts` (C5, C6), with tests, including B1, B2 and B14.
6. [x] Add the C17 types to `core.types.ts`, plus type tests (`EmitArgs` makes `data` optional only for `void` events).
7. [x] `emitter.ts` (C7), with tests: subscribe, unsubscribe, `once`, unsubscribe during `emit`, `clear`, typed payloads.
8. [x] `logger.ts` (C8), with tests using an injected sink: levels, indentation, lazy `debug`, no `%c` under Node.
9. [x] `messages.ts` (C9, C10), with tests: registry override, built-in fallback, `toError`/`toErrorText` shapes (B8), `ValidationSummary.fillErrors`.
10. [x] `validation.ts` (C18-C21), with tests: every mutation notifies `errorsS` (B4-B6), `matchPrerequisites` (B7), structural required/checking detection, `nullValidationState`.
11. [x] `metadata.ts` (C11, C12), with tests: register a fake factory, then ensure/link/clear/release; a frozen JSON object can be prepared; `propertyKindOf` for each def kind.
12. [x] `paths/path-parser.ts` (C14, C16), with ported `splitPath`/`countChar`/`decodeIndexValues` tests, nesting cases (B11) and a `parsePath`/`formatPath` round trip.
13. [x] `paths/path-resolver.ts` (C15), with tests on prepared JSON using a fake `IElementInfo` and on a hand-written fake view (`$get`/`$set`/`$parent`/`$root`), including B9, B10 and B13. The `Joe-Old` tests that need `Tobject`/`Objview` are ported in spec-004/005.
14. [x] `common/index.ts` barrel, wired into `src/index.ts`. Add `sideEffects: false`.
15. [x] Check that no file under `Joe/libs/joe/core/{src,tests}` imports `rxjs` or `@angular/*` (test or lint rule) and that no public signature uses `any`.
16. [x] Run `npx nx run-many -t build typecheck test -p @joe/core`, then the whole workspace.
17. [x] Update plan-002 follow-ups and record the follow-ups below.

## Implementation notes (deviations from the plan)

- **B15** was found during implementation (see [Defects fixed](#defects-fixed)).
- **Validation** depends on `paths/path-parser` (`splitPath`): prerequisites such as `addresses>(x, $>y>(z))` are split at the top level only.
- **`ListValidationState`:** `getItemState` (which returned a `ValidationHandler`) becomes `getItemErrors(target): ErrorEntries | undefined`. `setPropertyValidation` is dropped (same as `setItemState`).
- **`linkInfo` does not change the type of an existing info.** The old `link` overwrote the private `_type` of a `DataInfo`, which `IElementInfo` (readonly `type`) does not allow. See the spec-005 follow-up.
- **`detachInfo`** uses `IElementInfo.unsetParent()` instead of `setParent(PATH_ROOT, undefined)`.
- **`readPath`:** an unprepared JSON object is its own root (`$` used to throw). An empty array is no longer a special case. `forgetLast` is the `skipLast` option.
- **`writePath`** returns `true` when written. An item selector as last segment replaces the item.
- **`matchesIndexObject`** reads members with `instance[key]` (getters of views included) instead of `hasOwnProperty`, which never matched view getters.
- **Messages:** `registerErrorText` returns its unregister function. `errorsText` and `toErrorText` return `undefined` instead of `null`.
- **Guards:** `isDataAssigned` accepts a valid `Date`. `isEmptyObject(undefined)` is `false` (it was `true` for `isEmptyObj`).
- **Additional exports:** `SelectorKind`, `IndexObject`, `ReadPathOptions`, `parseSelector`, `formatSelector`, `isPath`, `LogLevel`, `LogSink`, `LoggerOptions`, `ErrorTextFn`, `ElementInfoFactory`, `defaultSignal`, `SignalFactory`, `ReactivityConfig`.
- **Tests:** `tests/common/` holds 11 suites (133 tests with the type tests). `fakes.ts` provides a fake `IElementInfo`. `dependencies.spec.ts` fails if a source or test imports `@angular/*` or `rxjs`, or if `package.json` gets a dependency other than `tslib`.

## Test plan

Tests live in `Joe/libs/joe/core/tests/common/` (Node Jest + SWC).

| Module | Ported from `Joe-Old` | New |
|---|---|---|
| `guards` | `core.test.ts`: `isDataAssigned` object with properties | One test per guard, including its narrowing (type test) |
| `compare` | — | B1, B2: multi-key and descending sort, `0` on equality |
| `emitter` | — | See checklist 5 |
| `logger` | — | See checklist 6 |
| `messages` | — | See checklist 7 |
| `validation` | — (the `validations.test.ts` cases need `Tobject`, so spec-004) | See checklist 8 |
| `metadata` | — | See checklist 9 |
| `path-parser` | `path.test.ts`: `countChar` (through `splitPath`), 3 `splitPath` cases. `core.test.ts`: decode `"#12, tyty, ##1.23"` | Round trip, every selector kind, nesting |
| `path-resolver` | — (`readPath` on views needs `Objview`, so spec-005) | Fakes for `IElementInfo` and views |

Coverage target: every exported function of `common/` has at least one test, and every defect B1-B14 has a regression test.

## Follow-ups (outside this plan)

- ~~**spec-004 (typedefs):** scalar types return `ErrorEntries | undefined` (C19). Use `propertyKindOf`, `ValidationState`, `ListValidationState`, `registerErrorText` (move the `_str*`, `_num*`, … texts next to their types). Port the `validations.test.ts` and `core.test.ts` index-search cases.~~ Done in [plan-004](plan-004_joe-fx_typedef_migration.md): the texts are a default table in `common/error-texts.ts` (plan-004 T13).
- **spec-005 (views):** ~~decide how a union object (`xobject`) info is retyped to its resolved object type: `linkInfo` no longer overwrites the type of an existing info. `ElementInfo` implements `IElementInfo` and registers through `registerElementInfoFactory`.~~ Done in plan-004 T11: `ElementInfo` is the default factory in `common/metadata.ts`, and `linkInfo` retypes an existing info (`IElementInfo.retype`). `NULL_ViewElement`, `NULL_Editor` and `cacheValueAsValue` are migrated there, ideally as a `unique symbol` sentinel (C13). `Setview.onViewChanged` is gone (plan-002 D23). Use `emitter()` if a view still needs events. Port `path.test.ts` (view paths), `edition.test.ts` and `changeset.test.ts`.
- **viewmodels:** `provideJoe()` calls `configureReactivity({ signal })` with Angular's `signal` (C24), and hosts the Angular assignability type tests moved out of core (C25). Replace `Subject<ElementEvent>` (`onChanged`) with `IEmitter`. Replace the `Observable` inputs of `loadAsyncRequest` with `Promise` (or a minimal `Subscribable` type if RxJS sources must still be accepted at the app boundary). Replace `debounceTime` in the remote search with a small debounce helper or a signal-based effect.
