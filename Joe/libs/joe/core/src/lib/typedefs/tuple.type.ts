/**
 * Tuple type (plan-004 T7): a fixed size array whose item type depends on its position.
 * A tuple is an array definition whose `items` is a list of definitions (plan-002 D10).
 */
import { PATH_ROOT } from '../common/constants.js';
import { isBlank } from '../common/guards.js';
import { positionSelector } from '../common/paths/path-parser.js';
import type {
  AnyDef,
  ArrayRules,
  IArrayType,
  IndexDef,
  IndexValue,
  IValidationState,
  IValidationSummary,
  JsonObject,
  TupleDef,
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

/**
 * Tuple type: item `i` has the type `items[i]`; every slot is required.
 * Slot errors (and paths when prepared) are keyed by position, `[i]`.
 *
 * @example
 * const Point = new TupleType({ type: 'array', title: 'Point', items: [NUM, NUM] });
 */
export class TupleType<T extends unknown[] = unknown[]> implements IArrayType<readonly AnyDef[]> {
  readonly type = 'array' as const;
  readonly title: string;
  readonly items: readonly AnyDef[];
  declare readonly description?: string;
  declare readonly index?: IndexDef;
  declare readonly rules?: ArrayRules;
  declare viewctor?: ViewConstructor;

  readonly #slots: readonly PropertyHandler<number>[];

  constructor(def: TupleDef) {
    if (def.items.length === 0) {
      throw new Error(`${def.title}: a tuple needs at least one item type.`);
    }
    this.title = def.title;
    this.items = def.items;
    assignDef(this, def, ['description', 'index', 'rules']);
    this.#slots = def.items.map((item) => new PropertyHandler<number>(typeOf(item), true));
  }

  /** Item handlers, by position. */
  get slots(): readonly PropertyHandler<number>[] {
    return this.#slots;
  }

  get maxlength(): number {
    return this.#slots.length;
  }

  get minlength(): number {
    return this.#slots.length;
  }

  get containsScalars(): boolean {
    return this.#slots.every((slot) => slot.kind === 'scalar');
  }

  get isMultiDimension(): boolean {
    return false;
  }

  get isTuple(): boolean {
    return true;
  }

  get size(): number {
    return 1;
  }

  // ─── Index: tuple items are identified by position ────────────────────────

  get withIndex(): boolean {
    return false;
  }

  buildIndexObjFromSelectorValue(_value: IndexValue): JsonObject {
    throw new Error(`${this.title}: tuple items are identified by position.`);
  }

  getIndexPath(_obj: object, index?: number): string {
    return index === undefined ? '' : positionSelector(index);
  }

  getIndexValue(_obj: object): IndexValue | null {
    return null;
  }

  isNew(obj: unknown): boolean {
    return isBlank(obj) || (itemsOf(obj)?.length ?? 0) === 0;
  }

  // ─── Lifecycle ─────────────────────────────────────────────────────────────

  /** One default value per slot (`null` for a slot without default). */
  defaultValue(): T {
    return this.#slots.map((slot) => slot.defaultValue() ?? null) as T;
  }

  prepare(obj: unknown, parent?: unknown, path: string = PATH_ROOT): void {
    if (Array.isArray(obj) && linkElement(this, obj, parent, path)) {
      this.#slots.forEach((slot, i) => slot.prepare(obj[i], obj, positionSelector(i)));
    }
  }

  unprepare(obj: unknown): void {
    unlinkElement(obj, (array) => {
      this.#slots.forEach((slot, i) => slot.unprepare((array as unknown[])[i]));
    });
  }

  // ─── Validation ────────────────────────────────────────────────────────────

  /** Validate the length, each slot (only slot `scopeRef`, `[i]`, on `property` scope), then the `_` rule. */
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
    if (items.length !== this.#slots.length) {
      own['_tplLength'] = { length: this.#slots.length, actualLength: items.length };
    }
    const partial = state.initialized && (scope === 'property' || scope === 'rule');
    if (!partial || scope === 'property') {
      this.#slots.forEach((slot, i) => {
        const key = positionSelector(i);
        if (!partial || key === scopeRef) {
          slot.validate(state, items[i], scope, key);
        }
      });
    }
    state.initialized = true;
    applyRules(state, items as unknown[], own, this.rules);
    return state;
  }

  fillValidationSummary(errors: ValidationErrors, summary: IValidationSummary, path: string): IValidationSummary {
    for (const [target, entries] of Object.entries(errors)) {
      if (target === '_') {
        pushEntries(summary, entries, path);
      } else {
        const position = Number.parseInt(target.slice(1), 10);
        pushChildErrors(summary, this.#slots[position], entries, path, target);
      }
    }
    return summary;
  }
}
