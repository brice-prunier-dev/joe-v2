/**
 * Validation states (plan-003 C18-C21).
 *
 * A validation state is a dictionary of errors (see `ValidationErrors`): the `_` key targets the
 * element itself, the other keys target its properties or items. Each target holds error
 * entries: error identifier → error arguments.
 */
import { PATH_LOCAL, PATH_ROOT } from './constants.js';
import { isBlank, isBlankString, isDataAssigned, isEmptyObject, isObject } from './guards.js';
import { JoeLogger } from './logger.js';
import { splitPath } from './paths/path-parser.js';
import { createSignal } from './reactivity.js';
import type {
  ErrorEntries,
  IValidationState,
  Json,
  KeyOf,
  ReadableValue,
  Ref,
  ValidationClearScope,
  ValidationErrors,
  WritableValue,
} from './types/index.js';
import { asRef } from './utils.js';

type ErrorsRecord = Record<string, ErrorEntries | undefined>;

function deepFreeze<T>(value: T): T {
  if (isObject(value)) {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

/** Error of a required target without value. */
export const REQUIRED_ERROR: ErrorEntries = deepFreeze({ _required: { required: true } });

/**
 * Pending error set while an asynchronous rule runs: the state is invalid until the rule ends,
 * which makes UI commands wait for the result.
 */
export const ASYNCRULE_RUNNING_ERROR: ErrorEntries = deepFreeze({ asyncrule: { running: true } });

// ─── Pure functions on errors ────────────────────────────────────────────────

/** `entries` holds the required error (compared by content, not by reference). */
export function isRequiredError(entries: unknown): boolean {
  return isObject(entries) && isDataAssigned(entries['_required']);
}

/** `entries` holds the pending error of a running asynchronous rule. */
export function isCheckingError(entries: unknown): boolean {
  if (!isObject(entries)) {
    return false;
  }
  const asyncrule = entries['asyncrule'];
  return isObject(asyncrule) && asyncrule['running'] === true;
}

/** `errors` holds at least one error. */
export function hasErrors(errors: unknown): boolean {
  return isDataAssigned(errors);
}

/** `errors` is empty or one of its targets holds the required error. */
export function isUnassigned(errors: ValidationErrors): boolean {
  return isEmptyObject(errors) || Object.values(errors).some(isRequiredError);
}

/** Errors found at a Joe path in an errors map (`.` and `$` selectors are ignored). */
function readErrors(errors: ValidationErrors, path: string): unknown {
  let node: unknown = errors;
  for (const part of splitPath(path)) {
    if (part === PATH_LOCAL || part === PATH_ROOT) {
      continue;
    }
    if (!isObject(node)) {
      return undefined;
    }
    node = node[part];
  }
  return node;
}

/**
 * None of the `prerequisites` (Joe paths in the errors map, ex. `'address>city'`) holds an error.
 * No prerequisite always matches.
 */
export function matchPrerequisites(
  errors: ValidationErrors,
  prerequisites: readonly string[] = [],
): boolean {
  return prerequisites.every(
    (prerequisite) => isBlank(prerequisite) || !hasErrors(readErrors(errors, prerequisite)),
  );
}

// ─── Validation states ───────────────────────────────────────────────────────

/**
 * Reactive validation state of an element: every change publishes a new `Ref` on `errorsS`.
 */
export class ValidationState<T = unknown> implements IValidationState<T> {
  /** The state has been computed at least once (rules run only on an initialized state). */
  initialized = false;

  #errors: ValidationErrors<T>;
  readonly #errorsS: WritableValue<Ref<ValidationErrors<T>>>;

  constructor(errors?: ValidationErrors<T>) {
    this.#errors = errors ?? ({} as ValidationErrors<T>);
    this.#errorsS = createSignal(asRef(this.#errors));
  }

  get errors(): ValidationErrors<T> {
    return this.#errors;
  }

  get errorsS(): ReadableValue<Ref<ValidationErrors<T>>> {
    return this.#errorsS;
  }

  /** Errors map as a mutable record (internal use). */
  protected get record(): ErrorsRecord {
    return this.#errors as ErrorsRecord;
  }

  /** Replace the errors map and notify. */
  protected replaceErrors(errors: ValidationErrors<T>): void {
    this.#errors = errors;
    this.commit();
  }

  /** Publish the current errors map. */
  protected commit(): void {
    this.#errorsS.set(asRef(this.#errors));
  }

  clear(scope: ValidationClearScope = 'all'): void {
    if (!this.withError()) {
      return;
    }
    const record = this.record;
    const targets =
      scope === '_' ? ['_'] : Object.keys(record).filter((key) => scope === 'all' || key !== '_');
    for (const target of targets) {
      delete record[target];
    }
    if (scope === 'all') {
      this.initialized = false;
    }
    this.commit();
  }

  isValid(property?: KeyOf<T>): boolean {
    return property === undefined ? !this.withError() : !hasErrors(this.record[property]);
  }

  result(): ValidationErrors<T> | undefined {
    return this.withError() ? this.#errors : undefined;
  }

  setItemErrors(target: KeyOf<T> | '_', entries: ErrorEntries | undefined): void {
    const record = this.record;
    if (hasErrors(entries)) {
      record[target] = entries;
      this.commit();
    } else if (record[target] !== undefined) {
      delete record[target];
      this.commit();
    }
  }

  unassigned(): boolean {
    return isUnassigned(this.#errors);
  }

  withError(): boolean {
    return hasErrors(this.#errors);
  }

  /** The state is initialized and none of the prerequisites holds an error. */
  matchPrerequisites(prerequisites?: readonly string[]): boolean {
    return this.initialized && matchPrerequisites(this.#errors, prerequisites);
  }

  /**
   * Apply the required constraint on a target:
   * - required without value: the required error is set,
   * - otherwise, without value or with a stale required error: the target errors are removed.
   *
   * @returns the value is assigned (neither blank nor a whitespace-only string).
   */
  checkRequired(target: KeyOf<T> | '_', required: boolean, value: unknown): boolean {
    const unassigned = isBlank(value) || isBlankString(value);
    const record = this.record;
    if (required && unassigned) {
      record[target] = REQUIRED_ERROR;
      this.commit();
    } else if (record[target] !== undefined && (unassigned || isRequiredError(record[target]))) {
      delete record[target];
      this.commit();
    }
    return !unassigned;
  }

  /** Write the errors (all of them, or the given target's) to the Joe logger. */
  debug(target?: string): void {
    if (target === undefined) {
      if (this.withError()) {
        JoeLogger.group('VALIDATION: KO');
        JoeLogger.info(this.#errors);
        JoeLogger.endgroup();
      } else {
        JoeLogger.debug('VALIDATION: OK');
      }
    } else if (hasErrors(this.record[target])) {
      JoeLogger.group(`VALIDATION ${target}: KO`);
      JoeLogger.info(this.record[target]);
      JoeLogger.endgroup();
    } else {
      JoeLogger.debug(`VALIDATION ${target}: OK`);
    }
  }
}

/**
 * Validation state of a collection (array or map).
 *
 * - Collection constraints (ex. minimum length) are set on `_`.
 * - An invalid item is set on its position (`[x]`) or its index selector (`(Xxx)`).
 */
export class ListValidationState extends ValidationState {
  /** Errors of one item. */
  getItemErrors(target: string): ErrorEntries | undefined {
    return this.record[target];
  }

  /**
   * Set (or remove when `args` holds no data) one error of a target.
   * @returns the target holds errors.
   */
  setItemError(target: string, errorId: string, args: Json | undefined): boolean {
    const entries: ErrorEntries = { ...this.record[target] };
    if (isDataAssigned(args)) {
      entries[errorId] = args;
    } else {
      delete entries[errorId];
    }
    this.setItemErrors(target, entries);
    return this.record[target] !== undefined;
  }

  /**
   * Set the errors of an item from its validation state (removed when the state is valid).
   * @returns the item holds errors.
   */
  setItemState(target: string, state?: IValidationState): boolean {
    const withError = state?.withError() ?? false;
    this.setItemErrors(target, withError ? (state?.errors as ErrorEntries) : undefined);
    return withError;
  }

  /**
   * Merge the errors of the children: `_` entries are merged with the current ones,
   * the other targets replace the current ones. `childrenErrors` is not modified.
   */
  merge(childrenErrors: ValidationErrors): this {
    if (!hasErrors(childrenErrors)) {
      return this;
    }
    const { _: own, ...children } = childrenErrors as ErrorsRecord;
    const merged: ErrorsRecord = { ...this.record };
    if (hasErrors(own)) {
      merged['_'] = { ...merged['_'], ...own };
    }
    for (const [target, entries] of Object.entries(children)) {
      if (hasErrors(entries)) {
        merged[target] = entries;
      }
    }
    this.replaceErrors(merged);
    return this;
  }
}

const NULL_ERRORS: ValidationErrors = Object.freeze({});
const NULL_REF: Ref<ValidationErrors> = Object.freeze(asRef(NULL_ERRORS));
const NULL_STATE: IValidationState = Object.freeze({
  errors: NULL_ERRORS,
  errorsS: () => NULL_REF,
  clear: () => undefined,
  isValid: () => true,
  result: () => undefined,
  setItemErrors: () => undefined,
  unassigned: () => true,
  withError: () => false,
});

/** Shared validation state that is always valid and ignores writes. */
export function nullValidationState<T = unknown>(): IValidationState<T> {
  return NULL_STATE as IValidationState<T>;
}
