/**
 * Edit caches of the view editors (plan-005 V10): what an editing session changed, compared with
 * the source JSON. The caches are private to the editors (V22).
 */
import { isBlank } from '../common/guards.js';
import type { ChangeOp } from '../common/types/index.js';

/** Original value of a property that was absent (module-private sentinel, plan-003 C13). */
const UNSET: unique symbol = Symbol('joe.unset');

/** Changes of an object view: new value and original value of each modified property. */
export class PropertyCache {
  readonly #values = new Map<string, unknown>();
  readonly #originals = new Map<string, unknown>();

  get size(): number {
    return this.#values.size;
  }

  has(property: string): boolean {
    return this.#values.has(property);
  }

  get(property: string): unknown {
    return this.#values.get(property);
  }

  /** Original value of a modified property (`undefined` when it was absent or is unmodified). */
  original(property: string): unknown {
    const value = this.#originals.get(property);
    return value === UNSET ? undefined : value;
  }

  /** Record a new value; setting the original value back removes the change. */
  set(property: string, value: unknown, original: unknown): void {
    if (!this.#originals.has(property)) {
      this.#originals.set(property, original === undefined ? UNSET : original);
    }
    if (value === this.original(property)) {
      this.discard(property);
    } else {
      this.#values.set(property, value);
    }
  }

  /** Forget the change of a property. */
  discard(property: string): void {
    this.#values.delete(property);
    this.#originals.delete(property);
  }

  entries(): [string, unknown][] {
    return [...this.#values.entries()];
  }

  /** Change state of a property. */
  state(property: string): ChangeOp | undefined {
    if (!this.#values.has(property)) {
      return undefined;
    }
    if (isBlank(this.#values.get(property))) {
      return 'del';
    }
    return isBlank(this.original(property)) ? 'new' : 'upd';
  }
}

/** Changes of a list view: the items when the session started. */
export class ItemsCache<T> {
  readonly #original: T[];

  constructor(items: readonly T[]) {
    this.#original = [...items];
  }

  get original(): readonly T[] {
    return this.#original;
  }

  /** Replace an original item (its source was refreshed). */
  replace(previous: T, item: T): void {
    const index = this.#original.indexOf(previous);
    if (index >= 0) {
      this.#original[index] = item;
    }
  }

  /** The items differ from the original ones (identity and order). */
  isDirty(items: readonly T[]): boolean {
    return items.length !== this.#original.length || items.some((item, i) => item !== this.#original[i]);
  }

  /** Change state of an item (`upd` is decided by the item editor). */
  state(item: T, items: readonly T[]): ChangeOp | undefined {
    const before = this.#original.includes(item);
    const after = items.includes(item);
    if (before === after) {
      return undefined;
    }
    return after ? 'new' : 'del';
  }
}

/** Changes of a map view: the entries when the session started. */
export class EntriesCache<T> {
  readonly #original: Map<string, T>;

  constructor(entries: ReadonlyMap<string, T>) {
    this.#original = new Map(entries);
  }

  get original(): ReadonlyMap<string, T> {
    return this.#original;
  }

  /** Replace an original entry (its source was refreshed). */
  replace(key: string, value: T): void {
    if (this.#original.has(key)) {
      this.#original.set(key, value);
    }
  }

  /** Change state of a key: falsy scalars are values, not absent entries (B13). */
  state(key: string, entries: ReadonlyMap<string, T>): ChangeOp | undefined {
    const before = this.#original.has(key);
    const after = entries.has(key);
    if (before && !after) {
      return 'del';
    }
    if (!before && after) {
      return 'new';
    }
    return before && this.#original.get(key) !== entries.get(key) ? 'upd' : undefined;
  }

  isDirty(entries: ReadonlyMap<string, T>): boolean {
    if (entries.size !== this.#original.size) {
      return true;
    }
    for (const [key, value] of entries) {
      if (!this.#original.has(key) || this.#original.get(key) !== value) {
        return true;
      }
    }
    return false;
  }
}
