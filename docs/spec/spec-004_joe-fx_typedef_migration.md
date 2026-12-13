# OBJECTIVE
Rewrite original [joe-fx/core/*](../../Joe-Old/joe-fx/src/lib/types/*) into [@joe/typedefs/*


  
# TARGET
As a rewrite of an existing framework started 10 years ago the goal is to improve the code.
Don't hesitate to propose new patterns or improvement that will better fulfill the goal of Joe ( the documentation of joe-fx and Joe-viewmodels)
Rather use `type` instead of `ìnterface` 


# PREREQUISITE

- Read the documentation of joe-fx and Joe-viewmodels
  - README.md
  - /documentation/index.html
  - /additional-doc/**/*.*   


## Naming conventions

- `Mutable<T>` is renamed `Ref<T>`: a new `Ref` instance on each update makes a `ReadableValue<Ref<T>>` recompute even when the wrapped object was mutated in place.


# OUPUT
 write a plan-003_joe-fx_typedef_migration.md that describe the migration/rewrite
