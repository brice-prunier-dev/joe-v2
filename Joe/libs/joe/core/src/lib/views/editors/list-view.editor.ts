/**
 * Editor of a list view (was `SetviewEditor`), plan-005 V10, V22.
 */
import type { ChangeOp } from '../../common/types/index.js';
import type { ItemsCache } from '../edit-cache.js';
import type { ViewBase } from '../view-base.js';
import { ViewEditor } from './view-editor.js';

/** Editing session of a list view: the original items are kept until the session ends. */
export class ListViewEditor<T = unknown> extends ViewEditor {
  readonly #cache: ItemsCache<T>;
  readonly #items: () => readonly T[];

  constructor(view: ViewBase, cache: ItemsCache<T>, items: () => readonly T[]) {
    super(view);
    this.#cache = cache;
    this.#items = items;
  }

  /** Items were added, removed, replaced or moved. */
  isDirty(): boolean {
    return this.#cache.isDirty(this.#items());
  }

  /** Change state of an item: `new`, `del`, or `upd` when its view holds changes. */
  changeState(item: unknown): ChangeOp | undefined {
    return this.#cache.state(item as T, this.#items()) ?? (this.#items().includes(item as T) ? this.childState(item) : undefined);
  }

  isInserted(item: T): boolean {
    return this.changeState(item) === 'new';
  }

  isDeleted(item: T): boolean {
    return this.changeState(item) === 'del';
  }
}
