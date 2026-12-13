/**
 * Map type (was `Tmap`), plan-004 T20: a dictionary whose entries share the `items` type.
 */
import { PATH_ROOT } from '../common/constants.js';
import { isBlank, isObject, isPlainObject } from '../common/guards.js';
import type {
  AnyDef,
  DefOf,
  IMapType,
  IScalarBehaviour,
  IValidationState,
  IValidationSummary,
  MapDef,
  NumberDef,
  StringDef,
  ValidationErrors,
  ValidationRules,
  ValidationScope,
  ViewConstructor,
} from '../common/types/index.js';
import { ListValidationState } from '../common/validation.js';
import { lengthErrors } from './array.type.js';
import { PropertyHandler } from './property-handler.js';
import { assignDef } from './scalar/scalar.js';
import { typeOf } from './type-of.js';
import {
  applyRules,
  entriesOf,
  linkElement,
  pushChildErrors,
  pushEntries,
  stateOf,
  unlinkElement,
  type OwnErrors,
} from './validation-tree.js';

/** Items definition of a map of `T` (any definition, or a tuple, when `T` is unknown). */
export type MapItems<T> = unknown extends T ? AnyDef | readonly AnyDef[] : DefOf<T>;

/**
 * Map type.
 *
 * - Entries are the own enumerable keys of the map, Joe members (`$…`) excluded, whatever the value.
 * - Keys are checked against `key` (a number key is checked on its numeric value).
 * - Entry errors (and entry paths when prepared) are keyed by the entry key; entries are required.
 * - `items` may be a list of definitions: the entries are then tuples.
 *
 * @example
 * const Scores = new MapType({ type: 'map', title: 'Scores', key: STR_CODE, items: INT });
 */
export class MapType<T = unknown> implements IMapType<MapItems<T>> {
  readonly type = 'map' as const;
  readonly title: string;
  readonly items: MapItems<T>;
  readonly key: StringDef | NumberDef;
  declare readonly description?: string;
  declare readonly maxlength?: number;
  declare readonly minlength?: number;
  declare readonly rules?: ValidationRules<Record<string, unknown>>;
  declare viewctor?: ViewConstructor;

  readonly #item: PropertyHandler<string>;
  readonly #key: IScalarBehaviour & { readonly type: 'string' | 'number' };

  constructor(def: MapDef<MapItems<T>>) {
    this.title = def.title;
    this.items = def.items as MapItems<T>;
    this.key = def.key;
    assignDef(this, def, ['description', 'maxlength', 'minlength', 'rules']);
    const itemType = Array.isArray(def.items)
      ? typeOf({ type: 'array', title: `${def.title}_item`, items: def.items as readonly AnyDef[] })
      : typeOf(def.items as AnyDef);
    this.#item = new PropertyHandler<string>(itemType, true);
    this.#key = typeOf(def.key) as unknown as IScalarBehaviour & { readonly type: 'string' | 'number' };
  }

  get itemsTypeDef(): PropertyHandler<string> {
    return this.#item;
  }

  get containsScalars(): boolean {
    return this.#item.kind === 'scalar';
  }

  get isMultiDimension(): boolean {
    return this.#item.kind === 'list';
  }

  get isTuple(): boolean {
    return this.#item.kind === 'tuple';
  }

  get size(): number {
    return 1;
  }

  isNew(obj: unknown): boolean {
    return !isObject(obj) || entriesOf(obj).length === 0;
  }

  // ─── Lifecycle ─────────────────────────────────────────────────────────────

  defaultValue(): Record<string, T> {
    return {};
  }

  prepare(obj: unknown, parent?: unknown, path: string = PATH_ROOT): void {
    if (isPlainObject(obj) && linkElement(this, obj, parent, path) && this.#item.isElement) {
      for (const [key, value] of entriesOf(obj)) {
        this.#item.prepare(value, obj, key);
      }
    }
  }

  unprepare(obj: unknown): void {
    unlinkElement(obj, (map) => {
      for (const [, value] of entriesOf(map)) {
        this.#item.unprepare(value);
      }
    });
  }

  // ─── Validation ────────────────────────────────────────────────────────────

  #keyErrors(key: string): boolean {
    const value = this.#key.type === 'number' ? Number(key) : key;
    return this.#key.check(Number.isNaN(value) ? key : value) !== undefined;
  }

  /**
   * Validate the length, the keys, the entries, then the rules.
   *
   * - `property`: only the entry `scopeRef`,
   * - `removeChild`: the errors of the entry `scopeRef` are removed,
   * - `rule`: only the rules.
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
    if (!isObject(target) || Array.isArray(target)) {
      state.clear('items');
      own['_badtype'] = { typedef: 'map' };
      applyRules(state, target, own, undefined);
      state.initialized = true;
      return state;
    }
    const entries = entriesOf(target);
    lengthErrors(own, '_map', entries.length, this.minlength, this.maxlength);
    const invalidKeys = entries.map(([key]) => key).filter((key) => this.#keyErrors(key));
    if (invalidKeys.length > 0) {
      own['_mapKey'] = { keys: invalidKeys };
    }

    const partial = state.initialized && scope !== 'enforceState' && scope !== 'state';
    if (!partial) {
      state.clear('items');
      for (const [key, value] of entries) {
        this.#item.validate(state, value, scope, key);
      }
    } else if (typeof scopeRef === 'string' && (scope === 'property' || scope === 'removeChild')) {
      const entry = scope === 'property' ? entries.find(([key]) => key === scopeRef) : undefined;
      if (entry !== undefined) {
        this.#item.validate(state, entry[1], 'state', scopeRef);
      } else {
        state.setItemErrors(scopeRef, undefined);
      }
    }
    state.initialized = true;
    applyRules(state, target as Record<string, unknown>, own, this.rules);
    return state;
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
