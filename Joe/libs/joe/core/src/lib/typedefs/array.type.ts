/**
 * Array type (was `Tarray`, lists and multi-dimension arrays), plan-004 T7, T9, T16.
 * Tuples are {@link TupleType}.
 */
import { PATH_ROOT } from '../common/constants.js';
import { isBlank, isObject } from '../common/guards.js';
import { positionSelector } from '../common/paths/path-parser.js';
import type {
  AnyDef,
  ArrayDef,
  ArrayRules,
  DefOf,
  IArrayType,
  IIndexable,
  IndexValue,
  IValidationState,
  IValidationSummary,
  JsonObject,
  ValidationErrors,
  ValidationScope,
  ViewConstructor,
} from '../common/types/index.js';
import { ListValidationState } from '../common/validation.js';
import { PropertyHandler } from './property-handler.js';
import { assignDef } from './scalar/scalar.js';
import { typeOf } from './type-of.js';
import {
  applyRules,
  itemsOf,
  linkElement,
  pushChildErrors,
  pushEntries,
  stateOf,
  unlinkElement,
  type OwnErrors,
} from './validation-tree.js';

type IndexedType = IIndexable & { readonly title: string };

/** Length errors of a list or a map. */
export function lengthErrors(
  own: OwnErrors,
  prefix: '_lst' | '_map',
  length: number,
  minlength: number | undefined,
  maxlength: number | undefined,
): void {
  if (minlength !== undefined && length < minlength) {
    own[`${prefix}Minlength`] = { minlength, actualLength: length };
  }
  if (maxlength !== undefined && length > maxlength) {
    own[`${prefix}Maxlength`] = { maxlength, actualLength: length };
  }
}

/**
 * Array type: every item has the `items` type.
 *
 * Item errors (and item paths when prepared) are keyed by the index selector of the item, `(id)`,
 * when the item type has an index, otherwise by its position, `[i]`. Items are required.
 *
 * @example
 * const Tags = new ArrayType({ type: 'array', title: 'Tags', items: STR_WORD, maxlength: 10 });
 */
export class ArrayType<T = unknown> implements IArrayType<DefOf<T>> {
  readonly type = 'array' as const;
  readonly title: string;
  readonly items: DefOf<T>;
  declare readonly description?: string;
  declare readonly maxlength?: number;
  declare readonly minlength?: number;
  declare readonly rules?: ArrayRules;
  declare viewctor?: ViewConstructor;

  readonly #item: PropertyHandler<number>;

  constructor(def: ArrayDef<DefOf<T>>) {
    this.title = def.title;
    this.items = def.items as DefOf<T>;
    assignDef(this, def, ['description', 'maxlength', 'minlength', 'rules']);
    this.#item = new PropertyHandler<number>(typeOf(def.items as AnyDef), true);
  }

  get itemsTypeDef(): PropertyHandler<number> {
    return this.#item;
  }

  get containsScalars(): boolean {
    return this.#item.kind === 'scalar';
  }

  get hasObjectItems(): boolean {
    return this.#item.kind === 'object';
  }

  get hasScalarItems(): boolean {
    return this.#item.kind === 'scalar';
  }

  get isMultiDimension(): boolean {
    return this.#item.kind === 'list' || this.#item.kind === 'tuple';
  }

  get isTuple(): boolean {
    return false;
  }

  get size(): number {
    return this.isMultiDimension ? 1 + (this.#item.def as IArrayType).size : 1;
  }

  // ─── Index (of the items) ──────────────────────────────────────────────────

  get #indexed(): IndexedType | undefined {
    const def = this.#item.def as Partial<IndexedType>;
    return this.#item.kind === 'object' && def.withIndex === true ? (def as IndexedType) : undefined;
  }

  get withIndex(): boolean {
    return this.#indexed !== undefined;
  }

  buildIndexObjFromSelectorValue(value: IndexValue): JsonObject {
    const indexed = this.#indexed;
    if (indexed === undefined) {
      throw new Error(`${this.title}: the items have no index definition.`);
    }
    return indexed.buildIndexObjFromSelectorValue(value);
  }

  getIndexPath(obj: object, index?: number): string {
    const indexed = this.#indexed;
    if (indexed === undefined) {
      return index === undefined ? '' : positionSelector(index);
    }
    return indexed.getIndexPath(obj, index);
  }

  getIndexValue(obj: object): IndexValue | null {
    return this.#indexed?.getIndexValue(obj) ?? null;
  }

  /** Error key and path selector of an item: `(id)` for an indexed item with an id, otherwise `[i]`. */
  itemKey(item: unknown, position: number): string {
    const indexed = this.#indexed;
    return indexed !== undefined && isObject(item)
      ? indexed.getIndexPath(item, position)
      : positionSelector(position);
  }

  isNew(obj: unknown): boolean {
    return isBlank(obj) || (itemsOf(obj)?.length ?? 0) === 0;
  }

  // ─── Lifecycle ─────────────────────────────────────────────────────────────

  defaultValue(): T[] {
    return [];
  }

  prepare(obj: unknown, parent?: unknown, path: string = PATH_ROOT): void {
    if (!Array.isArray(obj)) {
      return;
    }
    if (linkElement(this, obj, parent, path) && this.#item.isElement) {
      obj.forEach((item, i) => this.#item.prepare(item, obj, this.itemKey(item, i)));
    }
  }

  unprepare(obj: unknown): void {
    unlinkElement(obj, (array) => {
      for (const item of array as unknown[]) {
        this.#item.unprepare(item);
      }
    });
  }

  // ─── Validation ────────────────────────────────────────────────────────────

  /**
   * Validate the length, the items, the unique index of the items, then the `_` rule.
   *
   * - `property`: `scopeRef` is the item key that changed (`(id)`), or the position from which the
   *   items changed (`[i]`),
   * - `removeChild`: `scopeRef` is the key of the removed item,
   * - `rule`: only the rule.
   */
  validate(target: unknown, scope: ValidationScope = 'state', scopeRef?: unknown): IValidationState {
    const state = stateOf(target, () => new ListValidationState());
    if (state.initialized && scope === 'state') {
      return state;
    }
    if (isBlank(target)) {
      state.clear();
      state.initialized = true;
      return state;
    }
    const own: OwnErrors = {};
    const items = itemsOf(target);
    if (items === undefined) {
      state.clear('items');
      own['_badtype'] = { typedef: 'array' };
      applyRules(state, target, own, undefined);
      state.initialized = true;
      return state;
    }
    lengthErrors(own, '_lst', items.length, this.minlength, this.maxlength);
    const keys = items.map((item, i) => this.itemKey(item, i));

    const partial = state.initialized && scope !== 'enforceState' && scope !== 'state';
    if (!partial || (scope === 'removeChild' && !this.withIndex)) {
      // Full pass (positions shift when an item of a positional list is removed).
      state.clear('items');
      items.forEach((item, i) => this.#item.validate(state, item, scope, keys[i] as string));
    } else if (scope === 'removeChild') {
      if (typeof scopeRef === 'string') {
        state.setItemErrors(scopeRef, undefined);
      }
    } else if (scope === 'property' && typeof scopeRef === 'string') {
      this.#validateChanged(state, items, keys, scopeRef);
    }

    if (this.withIndex) {
      const duplicates = keys.filter((key, i) => key.startsWith('(') && keys.indexOf(key) !== i);
      if (duplicates.length > 0) {
        own['_lstIndex'] = { index: [...new Set(duplicates)] };
      }
    }
    state.initialized = true;
    applyRules(state, items as unknown[], own, this.rules);
    return state;
  }

  #validateChanged(state: ListValidationState, items: readonly unknown[], keys: readonly string[], changed: string): void {
    if (changed.startsWith('[')) {
      const from = Number.parseInt(changed.slice(1), 10);
      items.forEach((item, i) => {
        if (i >= from) {
          this.#item.validate(state, item, 'state', keys[i] as string);
        }
      });
      // Positions beyond the end of the list are stale.
      for (const key of Object.keys(state.errors)) {
        if (key.startsWith('[') && Number.parseInt(key.slice(1), 10) >= items.length) {
          state.setItemErrors(key, undefined);
        }
      }
    } else {
      items.forEach((item, i) => {
        if (keys[i] === changed) {
          this.#item.validate(state, item, 'state', changed);
        }
      });
    }
  }

  fillValidationSummary(errors: ValidationErrors, summary: IValidationSummary, path: string): IValidationSummary {
    for (const [target, entries] of Object.entries(errors)) {
      if (target === '_') {
        pushEntries(summary, entries, path);
      } else {
        pushChildErrors(summary, this.#item, entries, path, target);
      }
    }
    return summary;
  }
}
