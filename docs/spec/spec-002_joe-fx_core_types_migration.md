# OBJECTIVE
Rewrite original [joe-fx/core/types.ts](../../Joe-Old/joe-fx/src/lib/core/types.ts) into [@joe/core/common/types.ts
As the file is huge (over 700 line) lets create 3 files under a types directory

- core.types.ts -> common types defintion as WritableValue and ReadableValue to mock a Signal, Scalars....
- typedef.types.ts -> types related to Joe type definition
- view.types.ts -> types related to view
- an index.ts will merge those 3 filles into a js module
  
# TARGET
As a rewrite of an existing framework started 10 years ago the goal is to improve the code.
Don't hesitate to propose new patterns that will better fulfill the goal of Joe ( the documentation of joe-fx and Joe-viewmodels)
Rather use `type` instead of `ìnterface` 


# PREREQUISITE

- Read the documentation of joe-fx and Joe-viewmodels
  - README.md
  - /documentation/index.html
  - /additional-doc/**/*.*   

# RULES
All the types definition in ../../Joe-Old/joe-fx/src/lib/core/types.ts should be rewrite in the new version.
Some types can be supress if a smartter substitute is proposed.

## Naming conventions
- All interfaces start with `I` (example: `IElement`), even when declared with `type`.
  An interface is an object contract: it declares methods or is implemented by a class. Plain data shapes, unions, function types and utility types are not prefixed.
- A property typed as a signal (or its Joe substitutes `ReadableValue` / `WritableValue`) ends with `S` (example: `modelS`).
- In `view.types.ts`, every getter, setter and method of a type related to a ViewElement (`IViewElement`, `IObjectViewOps`, `IListViewOps`, `IMapViewOps`) starts with `$` (example: `$validate`, `$add`, `$get`, `$length`), to easily identify Joe behaviours and avoid collisions with data properties.
  This rule does not apply to `IViewEditor`, which is an aggregation of a ViewElement (nor to the other aggregated contracts `IElementInfo` and `IElementContext`).
- `Mutable<T>` is renamed `Ref<T>`: a new `Ref` instance on each update makes a `Signal<Ref<T>>` recompute even when the wrapped object was mutated in place.


# OUPUT
 write a plan-002_joe-fx_core_types_migration.md that describe the migration/rewrite
