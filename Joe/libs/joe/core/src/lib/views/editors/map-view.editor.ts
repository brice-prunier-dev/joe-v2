/**
 * Editor of a map view (was `MapviewEditor`), plan-005 V10, V22.
 */
import type { ChangeOp } from '../../common/types/index.js';
import type { EntriesCache } from '../edit-cache.js';
import type { ViewBase } from '../view-base.js';
import { ViewEditor } from './view-editor.js';

/** Editing session of a map view: the original entries are kept until the session ends. */
export class MapViewEditor<T = unknown> extends ViewEditor {
  readonly #cache: EntriesCache<T>;
  readonly #entries: () => ReadonlyMap<string, T>;

  constructor(view: ViewBase, cache: EntriesCache<T>, entries: () => ReadonlyMap<string, T>) {
    super(view);
    this.#cache = cache;
    this.#entries = entries;
  }

  /** The map (`'*'`, default) or the entry `key` is modified. */
  isDirty(key = '*'): boolean {
    return key === '*' ? this.#cache.isDirty(this.#entries()) : this.#cache.state(key, this.#entries()) !== undefined;
  }

  /** Change state of a key: `new`, `del`, `upd` (also when its view holds changes). */
  changeState(key: unknown): ChangeOp | undefined {
    if (typeof key !== 'string') {
      return undefined;
    }
    return this.#cache.state(key, this.#entries()) ?? this.childState(this.#entries().get(key));
  }

  isInserted(key: string): boolean {
    return this.changeState(key) === 'new';
  }

  isDeleted(key: string): boolean {
    return this.changeState(key) === 'del';
  }
}
