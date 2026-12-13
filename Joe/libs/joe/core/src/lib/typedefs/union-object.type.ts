/**
 * Polymorphic object type (was `Txobject`), plan-004 T19: the object type of each instance is one
 * of `oneOf`, resolved by `resolve`.
 */
import { PATH_ROOT } from '../common/constants.js';
import { isBlank, isObject } from '../common/guards.js';
import { getInfo } from '../common/metadata.js';
import { positionSelector } from '../common/paths/path-parser.js';
import type {
  IndexDef,
  IndexValue,
  IObjectType,
  IUnionObjectType,
  IValidationState,
  IValidationSummary,
  JsonObject,
  UnionObjectDef,
  ValidationErrors,
  ValidationScope,
  ViewConstructor,
} from '../common/types/index.js';
import { ValidationState } from '../common/validation.js';
import { IndexModel } from './index-def.js';
import { assignDef } from './scalar/scalar.js';
import { applyRules, pushEntries, stateOf } from './validation-tree.js';

/**
 * Polymorphic object type.
 *
 * - `resolve(obj)` gives the object type of an instance; a prepared instance keeps the type it was
 *   prepared with when it is one of `oneOf`.
 * - Validation, preparation and index are delegated to the resolved type; an instance that does
 *   not resolve to one of `oneOf` has the `_badtype` error.
 *
 * @example
 * const InfoType = new UnionObjectType<InfoData>({
 *   type: 'xobject',
 *   title: 'Info',
 *   oneOf: [RegInfoType, DepInfoType],
 *   resolve: (obj) => ('region' in obj ? RegInfoType : DepInfoType),
 * });
 */
export class UnionObjectType<T = unknown> implements IUnionObjectType<T> {
  readonly type = 'xobject' as const;
  readonly title: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  readonly oneOf: readonly IObjectType<any>[];
  declare readonly description?: string;
  declare readonly index?: IndexDef<T>;

  readonly #resolve: (obj: object) => IObjectType<T>;
  readonly #index: IndexModel | undefined;

  constructor(def: UnionObjectDef<T>) {
    if (def.oneOf.length === 0) {
      throw new Error(`${def.title}: a union type needs at least one object type.`);
    }
    this.title = def.title;
    this.oneOf = def.oneOf;
    this.#resolve = def.resolve;
    assignDef(this, def, ['description', 'index']);
    this.#index = IndexModel.of(def.index as IndexDef | undefined);
  }

  /** Resolve the object type of an instance (see {@link variantOf}). */
  resolve(obj: object): IObjectType<T> {
    const variant = this.variantOf(obj);
    if (variant === undefined) {
      throw new Error(`${this.title}: the instance does not resolve to one of its types.`);
    }
    return variant;
  }

  /** Object type of an instance, `undefined` when it is not one of `oneOf`. */
  variantOf(obj: unknown): IObjectType<T> | undefined {
    if (!isObject(obj)) {
      return undefined;
    }
    const prepared = getInfo(obj)?.type;
    if (prepared !== undefined && this.oneOf.includes(prepared as IObjectType)) {
      return prepared as IObjectType<T>;
    }
    const resolved = this.#resolve(obj);
    return this.oneOf.includes(resolved) ? resolved : undefined;
  }

  /** Object type named `variant` (the first type by default). */
  variant(variant?: string): IObjectType<T> {
    const type = variant === undefined ? this.oneOf[0] : this.oneOf.find((t) => t.title === variant);
    if (type === undefined) {
      throw new Error(`${this.title}: unknown variant "${variant}".`);
    }
    return type as IObjectType<T>;
  }

  get containsScalars(): boolean {
    return false;
  }

  viewctor(obj: object): ViewConstructor {
    const viewctor = this.resolve(obj).viewctor;
    if (viewctor === undefined) {
      throw new Error(`${this.resolve(obj).title} has no view configured.`);
    }
    return viewctor;
  }

  /** Default instance of a variant (the first type by default). */
  defaultValue(variant?: string): T {
    return this.variant(variant).defaultValue() as T;
  }

  // ─── Index ─────────────────────────────────────────────────────────────────

  /** The union declares an index, or every variant has one. */
  get withIndex(): boolean {
    return this.#index !== undefined || this.oneOf.every((type) => type.withIndex);
  }

  buildIndexObjFromSelectorValue(value: IndexValue): JsonObject {
    if (this.#index !== undefined) {
      return this.#index.objectOf(value);
    }
    const indexed = this.oneOf.find((type) => type.withIndex);
    if (indexed === undefined) {
      throw new Error(`${this.title} has no index definition.`);
    }
    return indexed.buildIndexObjFromSelectorValue(value);
  }

  getIndexPath(obj: object, index?: number): string {
    if (this.#index !== undefined) {
      return this.#index.selectorOf(obj, index, this.title);
    }
    const variant = this.variantOf(obj);
    if (variant !== undefined) {
      return variant.getIndexPath(obj, index);
    }
    return index === undefined ? '' : positionSelector(index);
  }

  getIndexValue(obj: object): IndexValue | null {
    return this.#index !== undefined ? this.#index.valueOf(obj) : (this.variantOf(obj)?.getIndexValue(obj) ?? null);
  }

  isNew(obj: unknown): boolean {
    if (isBlank(obj)) {
      return true;
    }
    if (this.#index !== undefined) {
      return this.#index.rev !== undefined ? this.#index.revOf(obj) === null : this.#index.valueOf(obj) === null;
    }
    return this.variantOf(obj)?.isNew(obj) ?? true;
  }

  // ─── Lifecycle & validation ────────────────────────────────────────────────

  prepare(obj: unknown, parent?: unknown, path: string = PATH_ROOT): void {
    if (isObject(obj)) {
      this.variantOf(obj)?.prepare(obj, parent, path);
    }
  }

  unprepare(obj: unknown): void {
    if (isObject(obj)) {
      this.variantOf(obj)?.unprepare(obj);
    }
  }

  validate(target: unknown, scope: ValidationScope = 'state', scopeRef?: unknown): IValidationState {
    if (isBlank(target)) {
      return stateOf(target, () => new ValidationState());
    }
    const variant = this.variantOf(target);
    if (variant !== undefined) {
      return variant.validate(target, scope, scopeRef);
    }
    const state = stateOf(target, () => new ValidationState());
    state.clear('items');
    applyRules(state, target, { _badtype: { typedef: this.title } }, undefined);
    state.initialized = true;
    return state;
  }

  async validateAsync(target: unknown, scope?: ValidationScope, scopeRef?: unknown): Promise<IValidationState<T>> {
    const variant = this.variantOf(target);
    return variant === undefined
      ? (this.validate(target, scope, scopeRef) as IValidationState<T>)
      : (variant.validateAsync(target, scope, scopeRef) as Promise<IValidationState<T>>);
  }

  /**
   * The errors do not tell the variant: they are written by the first variant declaring every
   * property in error (the first variant otherwise).
   */
  fillValidationSummary(errors: ValidationErrors, summary: IValidationSummary, path: string): IValidationSummary {
    const targets = Object.keys(errors).filter((target) => target !== '_');
    const variant =
      this.oneOf.find((type) => targets.every((target) => target in type.allProperties)) ?? this.oneOf[0];
    if (variant === undefined) {
      pushEntries(summary, errors['_'], path);
      return summary;
    }
    return variant.fillValidationSummary(errors, summary, path);
  }
}
