# OBJECTIVE
Rewrite original [joe-fx/core/*](../../Joe-Old/joe-fx/src/lib/core/*) into [@joe/core/common/types.ts

Fotget src/lib/core/types directory as it has been done in [text](spec-002_joe-fx_core_types_migration.md)
  
# TARGET
As a rewrite of an existing framework started 10 years ago the goal is to improve the code.
Don't hesitate to propose new patterns or improvement that will better fulfill the goal of Joe ( the documentation of joe-fx and Joe-viewmodels)
Rather use `type` instead of `ìnterface` 


# PREREQUISITE

- Read the documentation of joe-fx and Joe-viewmodels
  - README.md
  - /documentation/index.html
  - /additional-doc/**/*.*   

# RULES
Remove dependency on RxJs for Observable.
As we need something simple ccan write our own eventEmitter
``` typescript
type Handler<T> = (data: T) => void;

export function emitter<Events extends Record<string, unknown>>() {
  const map = new Map<keyof Events, Set<Handler<any>>>();
  return {
    on<K extends keyof Events>(type: K, fn: Handler<Events[K]>) {
      if (!map.has(type)) map.set(type, new Set());
      map.get(type)!.add(fn);
      return () => map.get(type)!.delete(fn); // unsubscribe
    },
    emit<K extends keyof Events>(type: K, data: Events[K]) {
      map.get(type)?.forEach(fn => fn(data));
    },
  };
}

```

## Naming conventions

- `Mutable<T>` is renamed `Ref<T>`: a new `Ref` instance on each update makes a `ReadableValue<Ref<T>>` recompute even when the wrapped object was mutated in place.


# OUPUT
 write a plan-003_joe-fx_core_migration.md that describe the migration/rewrite
