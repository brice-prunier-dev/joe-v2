/**
 * Object type (was `Tobject`), plan-004 T4, T14, T15, T17.
 */
import { PATH_ROOT } from '../common/constants.js';
import { isBlank, isBlankString, isObject } from '../common/guards.js';
import { toErrorText } from '../common/messages.js';
import { getInfo, isViewElement } from '../common/metadata.js';
import { positionSelector } from '../common/paths/path-parser.js';
import type {
  AnyType,
  AsyncValidationFn,
  AsyncValidationRules,
  ErrorEntries,
  IndexDef,
  IndexValue,
  IObjectType,
  IValidationState,
  IValidationSummary,
  IViewElement,
  JsonObject,
  ObjectDef,
  PropertyDefs,
  PropertyHandlers,
  ValidationErrors,
  ValidationRule,
  ValidationRules,
  ValidationScope,
  ViewConstructor,
} from '../common/types/index.js';
import { ASYNCRULE_RUNNING_ERROR, hasErrors, ValidationState } from '../common/validation.js';
import { IndexModel, mergeIndexDef } from './index-def.js';
import { PropertyHandler } from './property-handler.js';
import { assignDef } from './scalar/scalar.js';
import { resolveDef, typeOf } from './type-of.js';
import {
  applyRules,
  propagateToParents,
  pushChildErrors,
  pushEntries,
  linkElement,
  stateOf,
  unlinkElement,
  type LinkedType,
  type OwnErrors,
} from './validation-tree.js';

/** Members computed from the definition and its bases, on first use. */
type ObjectModel<T> = {
  readonly handlers: Readonly<Record<string, PropertyHandler>>;
  readonly indexDef: IndexDef | undefined;
  readonly index: IndexModel | undefined;
  readonly rules: Readonly<Record<string, ValidationRule<T> | undefined>>;
  readonly asyncRules: Readonly<Record<string, AsyncValidationFn<T> | undefined>>;
  /** This type and every type it extends. */
  readonly lineage: ReadonlySet<object>;
};

/** Types whose default value is being built (guards required recursive properties). */
const buildingDefaults = new Set<object>();

/** Asynchronous rules running, by validation state. */
const runningRules = new WeakMap<ValidationState, Set<string>>();

/**
 * Object type: validates, prepares and creates instances of the data type `T`.
 *
 * - Properties are listed in declaration order, inherited ones first (`extends`).
 * - A property definition may be lazy (`() => Type`) to reference a type declared later or itself.
 * - Rules and asynchronous rules are part of the definition.
 *
 * @example
 * const PersonType: ObjectType<PersonData> = new ObjectType<PersonData>({
 *   type: 'object',
 *   title: 'Person',
 *   properties: { oid: STR_CODE, name: STR_WORD, manager: () => PersonType },
 *   required: ['oid', 'name'],
 *   index: { id: 'oid', sort: 'name' },
 *   rules: { name: { rule: (p) => (p.name === p.oid ? { _sameAsOid: {} } : undefined) } },
 * });
 */
export class ObjectType<T = unknown> implements IObjectType<T> {
  readonly type = 'object' as const;
  readonly title: string;
  readonly properties: PropertyDefs<T>;
  readonly required: ObjectDef<T>['required'];
  declare readonly description?: string;
  declare readonly extends?: ObjectDef<T>['extends'];
  declare readonly index?: IndexDef<T>;
  declare readonly rules?: ValidationRules<T>;
  declare readonly asyncRules?: AsyncValidationRules<T>;
  declare viewctor?: ViewConstructor;

  #model: ObjectModel<T> | undefined;

  constructor(def: ObjectDef<T>) {
    this.title = def.title;
    this.properties = def.properties;
    this.required = def.required;
    assignDef(this, def, ['description', 'extends', 'index', 'rules', 'asyncRules']);
  }

  // ─── Model ─────────────────────────────────────────────────────────────────

  get #m(): ObjectModel<T> {
    return (this.#model ??= this.#build());
  }

  #build(): ObjectModel<T> {
    const types = new Map<string, AnyType>();
    const required = new Set<string>();
    const rules: Record<string, ValidationRule<T> | undefined> = {};
    const asyncRules: Record<string, AsyncValidationFn<T> | undefined> = {};
    const lineage = new Set<object>([this]);
    let indexDef: IndexDef | undefined;

    const visit = (def: ObjectDef<unknown>, isSelf: boolean): void => {
      if (!isSelf && def instanceof ObjectType) {
        const base = (def as ObjectType<unknown>).#m;
        for (const [name, handler] of Object.entries(base.handlers)) {
          types.set(name, handler.def);
          if (handler.required) {
            required.add(name);
          }
        }
        Object.assign(rules, base.rules);
        Object.assign(asyncRules, base.asyncRules);
        base.lineage.forEach((type) => lineage.add(type));
        indexDef = mergeIndexDef(indexDef, base.indexDef);
        return;
      }
      for (const base of def.extends ?? []) {
        visit(base as ObjectDef<unknown>, false);
      }
      for (const [name, propertyDef] of Object.entries(def.properties)) {
        if (propertyDef !== undefined) {
          types.set(name, typeOf(resolveDef(propertyDef)));
        }
      }
      def.required.forEach((name) => required.add(name));
      Object.assign(rules, def.rules);
      Object.assign(asyncRules, def.asyncRules);
      indexDef = mergeIndexDef(indexDef, def.index as IndexDef | undefined);
    };
    visit(this as ObjectDef<unknown>, true);

    const handlers: Record<string, PropertyHandler> = {};
    for (const [name, type] of types) {
      handlers[name] = new PropertyHandler(type, required.has(name));
    }
    return {
      handlers,
      indexDef,
      index: IndexModel.of(indexDef),
      rules,
      asyncRules,
      lineage,
    };
  }

  /** Property handlers, including inherited ones, in declaration order (inherited first). */
  get allProperties(): PropertyHandlers<T> {
    return this.#m.handlers as unknown as PropertyHandlers<T>;
  }

  get containsScalars(): boolean {
    return false;
  }

  /** Index definition merged with the inherited ones. */
  get indexDef(): IndexDef | undefined {
    return this.#m.indexDef;
  }

  /** This type is `type` or extends it. */
  isA(type: unknown): boolean {
    return this.#m.lineage.has(type as object);
  }

  // ─── Index ─────────────────────────────────────────────────────────────────

  get withIndex(): boolean {
    return this.#m.index !== undefined;
  }

  #requireIndex(): IndexModel {
    const index = this.#m.index;
    if (index === undefined) {
      throw new Error(`${this.title} has no index definition.`);
    }
    return index;
  }

  buildIndexObjFromSelectorValue(value: IndexValue): JsonObject {
    return this.#requireIndex().objectOf(value);
  }

  getIndexPath(obj: object, index?: number): string {
    const model = this.#m.index;
    if (model === undefined) {
      return index === undefined ? '' : positionSelector(index);
    }
    return model.selectorOf(obj, index, this.title);
  }

  getIndexValue(obj: object): IndexValue | null {
    return this.#m.index?.valueOf(obj) ?? null;
  }

  getRev(obj: unknown): string | number | null {
    return this.#m.index?.revOf(obj) ?? null;
  }

  getLabel(obj: unknown): string {
    const index = this.#m.index;
    if (index !== undefined) {
      if (index.sort.length > 0) {
        return `${this.title} (${index.sortValuesOf(obj).map((v) => v ?? '').join(', ')})`;
      }
      const value = index.valueOf(obj);
      return `${this.title} ${value === null ? 'n/a' : index.selectorOf(obj)}`;
    }
    const json = isViewElement(obj) ? obj.$json() : obj;
    return `${this.title} (${JSON.stringify(json)})`;
  }

  isNew(obj: unknown): boolean {
    if (isBlank(obj)) {
      return true;
    }
    const index = this.#m.index;
    if (index?.rev !== undefined) {
      return index.revOf(obj) === null;
    }
    if (index !== undefined) {
      return index.valueOf(obj) === null;
    }
    const record = obj as Record<string, unknown>;
    return Object.entries(this.#m.handlers).some(
      ([name, handler]) => handler.required && (isBlank(record[name]) || isBlankString(record[name])),
    );
  }

  // ─── Values ────────────────────────────────────────────────────────────────

  /**
   * New instance: scalar properties get their default value, required element properties a
   * default instance. The instance is not prepared (plan-004 T12).
   */
  defaultValue(): T {
    const json: Record<string, unknown> = {};
    buildingDefaults.add(this);
    try {
      for (const [name, handler] of Object.entries(this.#m.handlers)) {
        if (handler.kind === 'scalar') {
          const value = handler.defaultValue();
          if (value !== undefined) {
            json[name] = value;
          }
        } else if (handler.required && !buildingDefaults.has(handler.def)) {
          json[name] = handler.defaultValue();
        }
      }
    } finally {
      buildingDefaults.delete(this);
    }
    return json as T;
  }

  prepare(obj: unknown, parent?: unknown, path: string = PATH_ROOT): void {
    if (!isObject(obj) || Array.isArray(obj)) {
      return;
    }
    if (linkElement(this as unknown as LinkedType, obj, parent, path)) {
      for (const [name, handler] of Object.entries(this.#m.handlers)) {
        handler.prepare(obj[name], obj, name);
      }
    }
  }

  unprepare(obj: unknown): void {
    unlinkElement(obj, (element) => {
      for (const [name, handler] of Object.entries(this.#m.handlers)) {
        handler.unprepare((element as Record<string, unknown>)[name]);
      }
    });
  }

  // ─── Validation ────────────────────────────────────────────────────────────

  #isInstance(target: unknown): target is Record<string, unknown> {
    if (!isObject(target) || Array.isArray(target)) {
      return false;
    }
    const type = getInfo(target)?.type;
    return (
      type === undefined ||
      type === this ||
      (type instanceof ObjectType ? (type as ObjectType<unknown>).isA(this) : type.title === this.title)
    );
  }

  /**
   * Validate `target`: its type, then each property, then the rules.
   *
   * - `state`: computed once per view (always on JSON),
   * - `enforceState`: recomputed, children included,
   * - `property`: only the property `scopeRef` (on an initialized state), then the rules,
   * - `rule`: only the rules (on an initialized state).
   *
   * A blank target is valid: `required` is checked by its container.
   */
  validate(target: unknown, scope: ValidationScope = 'state', scopeRef?: unknown): IValidationState {
    const state = stateOf(target, () => new ValidationState());
    if (state.initialized && scope === 'state') {
      return state;
    }
    if (isBlank(target)) {
      state.clear();
      state.initialized = true;
      return state;
    }
    const own: OwnErrors = {};
    if (!this.#isInstance(target)) {
      state.clear('items');
      own['_badtype'] = { typedef: this.title };
      applyRules(state, target, own, undefined);
      state.initialized = true;
      return state;
    }
    const partial = state.initialized && (scope === 'property' || scope === 'rule');
    if (!partial || scope === 'property') {
      for (const [name, handler] of Object.entries(this.#m.handlers)) {
        if (!partial || name === scopeRef) {
          handler.validate(state, target[name], scope, name);
        }
      }
    }
    state.initialized = true;
    applyRules(state, target as T, own, this.#m.rules as Record<string, ValidationRule<unknown> | undefined>);
    return state;
  }

  /**
   * Run the asynchronous rules (plan-004 T17). A target rule starts only when its target is valid;
   * a rule already running on the same state is not started again. On a view, the errors are
   * propagated to the parent views and a `validation` notification is raised when a rule settles.
   */
  async validateAsync(target: unknown, _scope: ValidationScope = 'state', scopeRef?: unknown): Promise<IValidationState<T>> {
    const state = stateOf(target, () => new ValidationState());
    const view = isViewElement(target) ? target : undefined;
    let running = runningRules.get(state);
    if (running === undefined) {
      running = new Set();
      runningRules.set(state, running);
    }
    const started = Object.entries(this.#m.asyncRules).filter(
      ([key, rule]) =>
        rule !== undefined &&
        !running.has(key) &&
        (key === '_' || scopeRef === undefined || scopeRef === key) &&
        (key === '_' || state.isValid(key)),
    ) as [string, AsyncValidationFn<T>][];

    await Promise.all(
      started.map(async ([key, rule]) => {
        running.add(key);
        writeAsyncResult(state, key, ASYNCRULE_RUNNING_ERROR, view, false);
        let result: ErrorEntries | undefined;
        try {
          result = await rule(target as T);
        } catch (error) {
          result = { asyncrule: { running: false, error: toErrorText(error) ?? 'Unknown error' } };
        } finally {
          running.delete(key);
        }
        writeAsyncResult(state, key, result, view, true);
      }),
    );
    return state as IValidationState<T>;
  }

  // ─── Summary ───────────────────────────────────────────────────────────────

  fillValidationSummary(errors: ValidationErrors, summary: IValidationSummary, path: string): IValidationSummary {
    const handlers = this.#m.handlers;
    for (const [target, entries] of Object.entries(errors)) {
      if (target === '_') {
        pushEntries(summary, entries, path);
      } else {
        pushChildErrors(summary, handlers[target], entries, path, target);
      }
    }
    return summary;
  }
}

/** Write the result of an asynchronous rule: on `_`, it is merged with the other errors of the element. */
function writeAsyncResult(
  state: IValidationState,
  key: string,
  entries: ErrorEntries | undefined,
  view: IViewElement | undefined,
  notify: boolean,
): void {
  if (key === '_') {
    const { asyncrule: _running, ...others } = (state.errors as Record<string, ErrorEntries | undefined>)['_'] ?? {};
    const merged = { ...others, ...entries };
    state.setItemErrors('_', hasErrors(merged) ? merged : undefined);
  } else {
    state.setItemErrors(key, entries);
  }
  if (view !== undefined) {
    propagateToParents(view);
    if (notify) {
      view.$notify('validation');
    }
  }
}
