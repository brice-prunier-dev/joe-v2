/**
 * Value helpers (plan-003 C3, C4).
 */
import type { Ref } from './types/index.js';

/**
 * Wrap a value in a new {@link Ref}.
 *
 * Publishing `asRef(obj)` makes a signal notify even when `obj` is the same (mutated) reference.
 */
export function asRef<T>(value: T): Ref<T> {
  return { value };
}

/**
 * Deep copy with JSON semantics: `undefined`, functions and symbols are dropped and dates become strings.
 *
 * Joe data is JSON: element metadata and view behaviours are not copied.
 */
export function clone<T>(value: T): T {
  return value === undefined ? value : (JSON.parse(JSON.stringify(value)) as T);
}

/** `value` as an array: `[]` for `undefined`, `[value]` for a single value, `value` for an array. */
export function toArray<T>(value: T | readonly T[] | undefined): T[] {
  if (value === undefined) {
    return [];
  }
  return Array.isArray(value) ? (value as T[]) : [value as T];
}

/** Remove from `list` (in place) the first occurrence of each of `items`. */
export function removeFrom<T>(list: T[], items: readonly T[]): void {
  for (const item of items) {
    const index = list.indexOf(item);
    if (index > -1) {
      list.splice(index, 1);
    }
  }
}
