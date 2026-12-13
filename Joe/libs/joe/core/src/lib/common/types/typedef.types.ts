/**
 * Joe type definitions.
 *
 * - `XxxDef`: plain, readonly, serialisable definition data (close to JSON Schema),
 * - `IXxxType`: runtime type = definition + behaviour (validation, default value, view building...).
 *
 * Type-only module: it must not contain runtime code.
 */
import type {
  AsyncValidationFn,
  ErrorEntries,
  IValidationState,
  IValidationSummary,
  JsonObject,
  KeyOf,
  RequiredKeys,
  ValidationErrors,
  ValidationRule,
  ValidationScope,
  ValueOrAccessor,
} from './core.types.js';
import type { ViewConstructor } from './view.types.js';

// ─── Definitions (data) ──────────────────────────────────────────────────────

/** Members shared by every definition. `type` is the discriminant of {@link AnyDef}. */
export type DefBase<K extends string> = {
  readonly type: K;
  /** Type name. */
  readonly title: string;
  readonly description?: string;
};

/** String type definition (complies with JSON Schema). */
export type StringDef = DefBase<'string'> & {
  readonly default?: ValueOrAccessor<string>;
  readonly enum?: readonly string[];
  readonly maxlength?: number;
  readonly minlength?: number;
  /** Regular expression the value must match. */
  readonly pattern?: string;
  /** Human readable model of `pattern` (ex. `'##0.##0.##0.##0'`). */
  readonly patternModel?: string;
};

/**
 * Number pattern:
 * - `int`: integer, `uint`: integer >= 0, `uint+`: integer > 0,
 * - `double`: any number, `udouble`: number >= 0, `udouble+`: number > 0.
 */
export type NumberPattern = 'int' | 'uint' | 'uint+' | 'double' | 'udouble' | 'udouble+';

/** Number type definition (complies with JSON Schema). */
export type NumberDef = DefBase<'number'> & {
  readonly default?: ValueOrAccessor<number>;
  readonly maxexclusive?: number;
  readonly maximum?: number;
  readonly minexclusive?: number;
  readonly minimum?: number;
  readonly pattern?: NumberPattern;
};

/** Boolean type definition. */
export type BooleanDef = DefBase<'boolean'> & {
  readonly default?: ValueOrAccessor<boolean>;
};

/**
 * `I` when given, otherwise `D`.
 *
 * Element definitions default their item parameter to `never` and resolve the real default
 * (`AnyDef`) inside the property: a type alias resolves its type arguments eagerly, so a default
 * of `AnyDef` would make the recursive `AnyDef` union circular.
 */
type ItemsOr<I, D> = [I] extends [never] ? D : I;

/**
 * Validation rules of an element, by target: `_` targets the element itself, any other key a
 * property (object) or an entry (map). A property rule runs only when its property is valid.
 */
export type ValidationRules<T = unknown> = {
  readonly [K in KeyOf<T> | '_']?: ValidationRule<T>;
};

/**
 * Asynchronous validation rules of an object, by target (ex. a uniqueness check on a server).
 * While a rule runs, its target holds the `asyncrule` running error.
 */
export type AsyncValidationRules<T = unknown> = {
  readonly [K in KeyOf<T> | '_']?: AsyncValidationFn<T>;
};

/** Rule on a whole array or tuple. */
export type ArrayRules = { readonly _?: ValidationRule<unknown[]> };

/** Array (collection) type definition: every item has the `items` type (default {@link AnyDef}). */
export type ArrayDef<I = never> = DefBase<'array'> & {
  readonly items: ItemsOr<I, AnyDef>;
  readonly maxlength?: number;
  readonly minlength?: number;
  readonly rules?: ArrayRules;
};

/** Tuple type definition: fixed size array where each item type depends on its position. */
export type TupleDef<I = never> = DefBase<'array'> & {
  readonly items: ItemsOr<I, readonly AnyDef[]>;
  readonly index?: IndexDef;
  readonly rules?: ArrayRules;
};

/** Map (dictionary) type definition: an object whose properties share the same `items` type. */
export type MapDef<I = never> = DefBase<'map'> & {
  readonly items: ItemsOr<I, AnyDef | readonly AnyDef[]>;
  readonly key: StringDef | NumberDef;
  readonly maxlength?: number;
  readonly minlength?: number;
  /** Rules on the whole map (`_`) or on an entry (its key). */
  readonly rules?: ValidationRules<Record<string, unknown>>;
};

/**
 * Index path of an element of type `T`:
 * a property name of `T`, or a Joe path (ex. `'name>lastName'`, `'$>label'`).
 */
export type IndexKey<T = unknown> = unknown extends T
  ? string
  : (keyof T & string) | `${string}>${string}`;

/** Index definition of an element type: identity, revision and default sort. */
export type IndexDef<T = unknown> = {
  /** Property.ies identifying an element. */
  readonly id: IndexKey<T> | readonly IndexKey<T>[];
  /** Property holding the element revision (concurrency & new element detection). */
  readonly rev?: IndexKey<T>;
  /** Default sort of a collection of elements. */
  readonly sort?: IndexKey<T> | readonly IndexKey<T>[];
};

/**
 * Definition matching a property value of type `V`:
 * `string` → {@link StringDef}, `number` → {@link NumberDef}, `T[]` → {@link ArrayDef} of `DefOf<T>`,
 * `Record<string, T>` → {@link MapDef}, object `T` → {@link ObjectDef}`<T>` or {@link UnionObjectDef}`<T>`.
 */
export type DefOf<V> = DefOfDefined<Exclude<V, null | undefined>>;

type DefOfDefined<V> = [V] extends [never]
  ? AnyDef
  : [V] extends [string]
    ? StringDef
    : [V] extends [number]
      ? NumberDef
      : [V] extends [boolean]
        ? BooleanDef
        : [V] extends [readonly [unknown, ...unknown[]]]
          ? TupleDef
          : [V] extends [readonly (infer U)[]]
            ? ArrayDef<DefOf<U>>
            : [V] extends [object]
              ? string extends keyof V
                ? MapDef<DefOf<V[keyof V & string]>>
                : ObjectDef<V> | UnionObjectDef<V>
              : AnyDef;

/**
 * A definition, or a function returning it: a lazy definition is resolved on first use, which
 * lets a type reference itself or a type declared later (ex. `manager: () => PersonType`).
 */
export type DefOrThunk<D> = D | (() => D);

/** Property definitions of an object type: each property definition matches the property type. */
export type PropertyDefs<T = unknown> = unknown extends T
  ? { readonly [property: string]: DefOrThunk<AnyDef> | undefined }
  : { readonly [K in keyof T]?: DefOrThunk<DefOf<T[K]>> };

/** Object type definition (complies with JSON Schema), checked against the data type `T`. */
export type ObjectDef<T = unknown> = {
  readonly type: 'object';
  readonly title: string;
  readonly description?: string;
  /** Inherited object definitions. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  readonly extends?: readonly ObjectDef<any>[];
  readonly index?: IndexDef<T>;
  readonly properties: PropertyDefs<T>;
  /** Mandatory properties: only non-optional properties of `T` can be listed. */
  readonly required: readonly (unknown extends T ? string : RequiredKeys<T>)[];
  readonly rules?: ValidationRules<T>;
  readonly asyncRules?: AsyncValidationRules<T>;
};

/** Polymorphic object type definition: the element type is one of `oneOf`, resolved per instance. */
export type UnionObjectDef<T = unknown> = {
  readonly type: 'xobject';
  readonly title: string;
  readonly description?: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  readonly oneOf: readonly IObjectType<any>[];
  readonly index?: IndexDef<T>;

  /** Resolve the object type of an instance. */
  resolve(obj: object): IObjectType<T>;
};

/** Scalar definitions. */
export type ScalarDef = StringDef | NumberDef | BooleanDef;
/**
 * Element (non scalar) definitions.
 *
 * Object definitions are instantiated with `any` so that any typed `ObjectDef<T>` is accepted:
 * the variance of `T` cannot be measured through the conditional types it feeds.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ElementDef = ArrayDef | TupleDef | MapDef | ObjectDef<any> | UnionObjectDef<any>;
/** Any definition, discriminated by `type`. */
export type AnyDef = ScalarDef | ElementDef;

/** Type keys. */
export type TypeKey = AnyDef['type'];
export type ScalarTypeKey = ScalarDef['type'];
export type ElementTypeKey = ElementDef['type'];

// ─── Runtime types (behaviour) ───────────────────────────────────────────────

/** Core type behaviour: default value & validation. */
export type ITypeBehaviour<V = unknown> = {
  /** The type only holds scalar values. */
  readonly containsScalars: boolean;

  defaultValue(): V | null | undefined;
  validate(target: unknown, scope: ValidationScope, scopeRef?: unknown): IValidationState;
};

/** Link (and unlink) a JSON instance to its type metadata. */
export type IPreparable = {
  prepare(obj: unknown, parent: unknown, path: string): void;
  unprepare(obj: unknown): void;
};

/** Element (non scalar) type behaviour. */
export type IElementTypeBehaviour = IPreparable & {
  fillValidationSummary(
    errors: ValidationErrors,
    summary: IValidationSummary,
    path: string,
  ): IValidationSummary;
};

/** Index values of an element: a single value or a composite one. */
export type IndexValue = string | number | readonly (string | number)[];

/** Behaviour of a type having an index. */
export type IIndexable = {
  /** The index definition is set. */
  readonly withIndex: boolean;

  /**
   * Index object built from index values.
   * @example index `{ id: 'id' }`, value `5` → `{ id: 5 }`
   */
  buildIndexObjFromSelectorValue(value: IndexValue): JsonObject;
  /**
   * Path segment identifying `obj` in its collection.
   * @example index `{ id: 'id' }`, obj `{ id: 5, name: 'John Doe' }` → `'(#5)'`
   * @param index positional index used as fallback.
   */
  getIndexPath(obj: object, index?: number): string;
  /**
   * Index values of an element (`null` if none).
   * @example index `{ id: 'id' }`, obj `{ id: 5, name: 'John Doe' }` → `5`
   */
  getIndexValue(obj: object): IndexValue | null;
};

/** Scalar type behaviour: validation is a pure function of the value. */
export type IScalarBehaviour = {
  /**
   * Errors of `value` (`undefined` when valid).
   * A blank value is valid: the `required` constraint is checked by the container.
   */
  check(value: unknown): ErrorEntries | undefined;
};

export type IStringType = StringDef & ITypeBehaviour<string> & IScalarBehaviour;
export type INumberType = NumberDef & ITypeBehaviour<number> & IScalarBehaviour;
export type IBooleanType = BooleanDef & ITypeBehaviour<boolean> & IScalarBehaviour;

/** Behaviour of an element type whose instances may be new (not yet persisted). */
export type INewable = {
  /** `obj` is a new instance (not loaded from the persistence layer). */
  isNew(obj: unknown): boolean;
};

/** Array or tuple runtime type. */
export type IArrayType<I extends AnyDef | readonly AnyDef[] = AnyDef | readonly AnyDef[]> =
  DefBase<'array'> &
    ITypeBehaviour<unknown[]> &
    IElementTypeBehaviour &
    IIndexable &
    INewable & {
      readonly items: I;
      readonly maxlength?: number;
      readonly minlength?: number;
      readonly index?: IndexDef;
      readonly rules?: ArrayRules;
      readonly isMultiDimension: boolean;
      readonly isTuple: boolean;
      /** Number of dimensions. */
      readonly size: number;
      /** Item handler of a list. */
      readonly itemsTypeDef?: IPropertyHandler<number>;
      /** Item handlers of a tuple, by position. */
      readonly slots?: readonly IPropertyHandler<number>[];
      viewctor?: ViewConstructor;
    };

/** Map runtime type. */
export type IMapType<I extends AnyDef | readonly AnyDef[] = AnyDef | readonly AnyDef[]> =
  MapDef<I> &
    ITypeBehaviour<Record<string, unknown>> &
    IElementTypeBehaviour &
    INewable & {
      readonly isMultiDimension: boolean;
      readonly isTuple: boolean;
      readonly size: number;
      readonly itemsTypeDef?: IPropertyHandler<string>;
      viewctor?: ViewConstructor;
    };

/** Object runtime type. */
export type IObjectType<T = unknown> = ObjectDef<T> &
  ITypeBehaviour<T> &
  IElementTypeBehaviour &
  IIndexable &
  INewable & {
    /** Property handlers, including inherited ones, in declaration order (inherited first). */
    readonly allProperties: PropertyHandlers<T>;
    viewctor?: ViewConstructor;

    /** Display label: the type title followed by the sort (or index) values. */
    getLabel(obj: unknown): string;
    /** Revision value (`null` when the type has no revision or the value is blank). */
    getRev(obj: unknown): string | number | null;
    /**
     * Run the asynchronous rules: each target holds the running error until its rule settles.
     * @param scopeRef run only the rule of this target (and the `_` rule).
     * @returns the validation state, once every started rule has settled.
     */
    validateAsync(
      target: unknown,
      scope?: ValidationScope,
      scopeRef?: unknown,
    ): Promise<IValidationState<T>>;
  };

/** Polymorphic object runtime type. */
export type IUnionObjectType<T = unknown> = UnionObjectDef<T> &
  ITypeBehaviour<T> &
  IElementTypeBehaviour &
  IIndexable &
  INewable & {
    validateAsync(
      target: unknown,
      scope?: ValidationScope,
      scopeRef?: unknown,
    ): Promise<IValidationState<T>>;
    /** View constructor matching the object type of `obj`. */
    viewctor(obj: object): ViewConstructor;
  };

export type ScalarType = IStringType | INumberType | IBooleanType;
/**
 * Element (non scalar) runtime types. Object types are instantiated with `any` so that any typed
 * `IObjectType<T>` is accepted (see {@link ElementDef}).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ElementType = IArrayType | IMapType | IObjectType<any> | IUnionObjectType<any>;
export type AnyType = ScalarType | ElementType;

/** Class building a runtime type from its definition. */
export type TypeConstructor<D extends AnyDef, T extends AnyType> = new (def: D, name?: string) => T;

// ─── Property handlers ───────────────────────────────────────────────────────

/** Typology of a property handler. */
export type PropertyKind = 'scalar' | 'object' | 'list' | 'tuple' | 'map';

/** Options of {@link IPropertyHandler.defaultValue}. */
export type DefaultValueOptions = {
  /** Type variant: the object type name of a polymorphic value. */
  readonly variant?: string;
};

/**
 * Runtime handler of a value held by an element: an object property (`S = void`),
 * an array item or tuple slot (`S = number`) or a map entry (`S = string`).
 *
 * A handler knows the type of the value and whether it is required; the container element
 * iterates its values and gives the target (error key and path segment) of each one.
 * Views are built by the views, from `kind` and the element type `viewctor` (spec-005).
 */
export type IPropertyHandler<S = void> = IPreparable & {
  /** Phantom member: the selector type of the handled values (`void`, `number` or `string`). */
  readonly selector?: S;
  readonly kind: PropertyKind;
  readonly required: boolean;
  /** Runtime type of the handled value. */
  readonly def: AnyType;

  defaultValue(options?: DefaultValueOptions): unknown;
  /**
   * Validate `value` and write its errors on `target` in `state`
   * (the required error when the value is blank and required).
   */
  validate(state: IValidationState, value: unknown, scope: ValidationScope, target: string): void;
};

/** Property handlers of an object type. */
export type PropertyHandlers<T = unknown> = unknown extends T
  ? { readonly [property: string]: IPropertyHandler }
  : { readonly [K in KeyOf<T>]: IPropertyHandler };
