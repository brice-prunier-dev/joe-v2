/**
 * Equality and sorting helpers (plan-003 C5, C6).
 */
import { isObject } from './guards.js';
import type { Comparer, KeyOf } from './types/index.js';

/** Sort key: a property name, ascending, or the property name followed by `!`, descending. */
export type SortKey<T = unknown> = KeyOf<T> | `${KeyOf<T>}!`;

/**
 * Compare two scalar values.
 * @returns `0` when equal, otherwise `-1`/`1` (inverted when `asc` is false).
 */
export function compare(a: unknown, b: unknown, asc = true): number {
  if (a === b) {
    return 0;
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const result = (a as any) < (b as any) ? -1 : 1;
  return asc ? result : -result;
}

/**
 * Comparer sorting objects on several properties: the next key is used only when the previous ones are equal.
 *
 * @example
 * people.sort(sortComparer<Person>(['lastName', 'age!']));
 */
export function sortComparer<T>(keys: readonly SortKey<T>[]): Comparer<T> {
  const criteria = keys.map((key) =>
    key.endsWith('!')
      ? { property: key.slice(0, -1), asc: false }
      : { property: key as string, asc: true },
  );
  return (a, b) => {
    const left = a as Record<string, unknown>;
    const right = b as Record<string, unknown>;
    for (const { property, asc } of criteria) {
      const result = compare(left[property], right[property], asc);
      if (result !== 0) {
        return result;
      }
    }
    return 0;
  };
}

/** `a` and `b` are the same reference, or objects with the same own keys holding the same (`===`) values. */
export function shallowEqual(a: unknown, b: unknown): boolean {
  if (a === b) {
    return true;
  }
  if (!isObject(a) || !isObject(b)) {
    return false;
  }
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) => Object.prototype.hasOwnProperty.call(b, key) && a[key] === b[key])
  );
}
