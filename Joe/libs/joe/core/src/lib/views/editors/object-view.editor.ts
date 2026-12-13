/**
 * Editor of an object view (was `ObjviewEditor`), plan-005 V10, V22.
 */
import type { ChangeOp } from '../../common/types/index.js';
import type { PropertyCache } from '../edit-cache.js';
import type { ViewBase } from '../view-base.js';
import { ViewEditor } from './view-editor.js';

/** Editing session of an object view: its property changes are kept until the session ends. */
export class ObjectViewEditor extends ViewEditor {
  readonly #cache: PropertyCache;
  readonly #read: (property: string) => unknown;

  constructor(view: ViewBase, cache: PropertyCache, read: (property: string) => unknown) {
    super(view);
    this.#cache = cache;
    this.#read = read;
  }

  /** The view (`'*'`, default) or the property is modified. */
  isDirty(property = '*'): boolean {
    return property === '*' ? this.#cache.size > 0 : this.#cache.has(property);
  }

  /** Change state of a property: `new`, `del` or `upd` (also when its child view holds changes). */
  changeState(property: unknown): ChangeOp | undefined {
    if (typeof property !== 'string') {
      return undefined;
    }
    return this.#cache.state(property) ?? this.childState(this.#read(property));
  }
}
