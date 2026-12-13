/**
 * Common Joe types: signal-like values, JSON, scalars, utility types and validation contracts.
 *
 * Type-only module: it must not contain runtime code.
 */

// ─── Signal-like values ──────────────────────────────────────────────────────

/**
 * Read-only reactive value.
 *
 * Framework-free substitute for an Angular `Signal<T>`: any Angular signal is assignable to it,
 * and so is a plain function (useful in tests or in a Node runtime).
 *
 * Naming rule: a property typed as `ReadableValue` ends with `S` (ex. `modelS`).
 */
export type ReadableValue<T> = () => T;

/**
 * Writable reactive value: substitute for an Angular `WritableSignal<T>`.
 *
 * Naming rule: a property typed as `WritableValue` ends with `S`.
 */
export type WritableValue<T> = ReadableValue<T> & {
  set(value: T): void;
  update(updateFn: (value: T) => T): void;
};

/**
 * Reference envelope used to publish a mutable object through a signal.
 *
 * A signal compares values by reference: setting the same (mutated) object again does not notify.
 * Wrapping it in a new `Ref` instance on each update makes `Signal<Ref<T>>` recompute,
 * even when `value` is the same reference that has been mutated in place.
 */
export type Ref<T> = { readonly value: T };

// ─── JSON & scalars ──────────────────────────────────────────────────────────

/** JSON scalar value. */
export type Scalar = string | number | boolean;

/** JSON array. */
export type JsonArray = Json[];

/**
 * JSON object.
 *
 * `undefined` is accepted on properties only (optional properties), never as a JSON value.
 */
export type JsonObject = { [property: string]: Json | undefined };

/** Any JSON value. */
export type Json = Scalar | null | JsonObject | JsonArray;

// ─── Utility types ───────────────────────────────────────────────────────────

/** Function computing a value on demand (ex. a default value as `now`). */
export type Accessor<T> = (context?: unknown) => T;

/** Either a constant value or an {@link Accessor} computing it. */
export type ValueOrAccessor<T> = T | Accessor<T>;

/** Sort comparison function. */
export type Comparer<T = unknown> = (a: T, b: T) => number;

/** Class constructor. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Ctor<T, A extends unknown[] = any[]> = new (...args: A) => T;

/**
 * Recursive `Partial<T>`.
 *
 * Scalars, dates and functions are kept as is; arrays are made partial element-wise.
 */
export type DeepPartial<T> = T extends
  | Scalar
  | Date
  | null
  | undefined
  | ((...args: never[]) => unknown)
  ? T
  : T extends readonly (infer U)[]
    ? DeepPartial<U>[]
    : T extends object
      ? { [K in keyof T]?: DeepPartial<T[K]> }
      : T;

/** String keys of `T`; any string when `T` is unknown (untyped usage). */
export type KeyOf<T> = unknown extends T ? string : keyof T & string;

/** Keys of `T` whose property is not optional. */
export type RequiredKeys<T> = {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  [K in keyof T]-?: {} extends Pick<T, K> ? never : K;
}[keyof T] &
  string;

/** Keys of `T` whose property is optional. */
export type OptionalKeys<T> = Exclude<keyof T & string, RequiredKeys<T>>;

// ─── Validation ──────────────────────────────────────────────────────────────

/**
 * Scope of a validation run.
 *
 * - `state`: initial state validation, computed only once,
 * - `enforceState`: recompute the state validation even if already computed (ex. on cancel edit),
 * - `property`: alter the validation state of a single property (`scopeRef` is the property name),
 * - `removeChild`: alter the validation state of a collection after a removal (`scopeRef` is the item),
 * - `rule`: run element rules, only applied on a valid state.
 */
export type ValidationScope =
  | 'state'
  | 'enforceState'
  | 'property'
  | 'removeChild'
  | 'rule';

/** Part of a validation state targeted by `clear()`. */
export type ValidationClearScope = 'all' | '_' | 'items';

/**
 * Errors of one target: error identifier → error parameters.
 *
 * @example
 * { _strMinlength: { minlength: 3, actualLength: 1 }, _strPattern: { model: 'token' } }
 */
export type ErrorEntries = { [errorId: string]: Json | undefined };

/**
 * Validation errors of an element: target → {@link ErrorEntries}.
 *
 * - `_` (underscore) targets the element itself,
 * - any other key targets a property of the element (or an item key for a collection).
 *
 * @example
 * {
 *   _: { ruleKey: refValue },
 *   propertyA: { _required: { required: true } },
 *   propertyB: { _strMinlength: { minlength: 3, actualLength: 1 } },
 * }
 */
export type ValidationErrors<T = unknown> = { _?: ErrorEntries } & (unknown extends T
  ? { [target: string]: ErrorEntries | undefined }
  : { [K in keyof T]?: ErrorEntries });

/**
 * Validation state of an element: a dictionary of validation errors with the behaviours to manage it.
 */
export type IValidationState<T = unknown> = {
  /** Errors map. */
  readonly errors: ValidationErrors<T>;
  /** Reactive read of the errors map (a new `Ref` is published on each change). */
  readonly errorsS: ReadableValue<Ref<ValidationErrors<T>>>;

  /** Clear the errors of the given scope (default `all`). */
  clear(scope?: ValidationClearScope): void;
  /** The validation state (or the given property) has no error. */
  isValid(property?: KeyOf<T>): boolean;
  /** The errors map when at least one error exists, otherwise `undefined`. */
  result(): ValidationErrors<T> | undefined;
  /** Set the errors of a target, or clear them when `entries` is `undefined`. */
  setItemErrors(target: KeyOf<T> | '_', entries: ErrorEntries | undefined): void;
  /** The validation state is empty or only holds `required` constraints. */
  unassigned(): boolean;
  /** The validation state holds at least one error. */
  withError(): boolean;
};

/** Severity of an {@link IElementMessage}. */
export type MessageSeverity =
  | 'error'
  | 'warning'
  | 'typedef'
  | 'trace'
  | 'debug'
  | 'debugData';

/** Message issued from a model element. */
export type IElementMessage = {
  /** Message content. */
  readonly msg: string;
  /** Joe path of the issuer. */
  readonly path: string;
  /** Error or property identifier qualifying the message. */
  readonly qualifier: string;
  /** Message severity. */
  readonly type: MessageSeverity;
};

/** Container of {@link IElementMessage} (ex. all the errors of an element hierarchy). */
export type IValidationSummary = {
  readonly hasMessages: boolean;
  readonly isValid: boolean;
  readonly messages: readonly IElementMessage[];

  clear(): IValidationSummary;
  push(message: IElementMessage): IValidationSummary;
};

/** Synchronous validation function: returns the errors of its target, or `undefined` when valid. */
export type ValidationFn<T> = (value: T) => ErrorEntries | undefined;

/** Asynchronous validation function (ex. a uniqueness check on a server). */
export type AsyncValidationFn<T> = (value: T) => Promise<ErrorEntries | undefined>;

/**
 * Validation rule of an element.
 *
 * The rule runs only when the element state has been validated and none of its `prerequisites`
 * (Joe paths in the validation errors, ex. `'address>city'`) holds an error.
 */
export type ValidationRule<T> = {
  readonly prerequisites?: readonly string[];
  readonly rule: ValidationFn<T>;
};

// ─── Events ──────────────────────────────────────────────────────────────────

/** Event handler. */
export type EventHandler<T> = (data: T) => void;

/** `emit` arguments: the payload is optional for `void`/`undefined` events. */
export type EmitArgs<T> = [T] extends [void | undefined] ? [data?: T] : [data: T];

/**
 * Typed event emitter: framework-free replacement of an RxJS `Subject`.
 *
 * `Events` maps each event name to its payload type (ex. `{ changed: ElementEvent; released: void }`).
 */
export type IEmitter<Events extends Record<string, unknown>> = {
  /** Subscribe to an event. Returns the unsubscribe function. */
  on<K extends keyof Events>(type: K, handler: EventHandler<Events[K]>): () => void;
  /** Subscribe to the next occurrence of an event only. Returns the unsubscribe function. */
  once<K extends keyof Events>(type: K, handler: EventHandler<Events[K]>): () => void;
  /** Call the handlers of an event, in subscription order. */
  emit<K extends keyof Events>(type: K, ...args: EmitArgs<Events[K]>): void;
  /** Remove the handlers of an event, or of every event when `type` is omitted. */
  clear(type?: keyof Events): void;
};
