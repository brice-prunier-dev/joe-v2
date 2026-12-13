/**
 * Helpers shared by the scalar types.
 */
import { isFunction } from '../../common/guards.js';
import { ValidationState } from '../../common/validation.js';
import type {
  ErrorEntries,
  IValidationState,
  ValidationErrors,
  ValueOrAccessor,
} from '../../common/types/index.js';

/**
 * Copy the defined definition members on a type instance: a type is spreadable as its definition
 * (plan-004 T5), derived data lives in `#private` fields.
 */
export function assignDef<D extends object>(target: object, def: D, keys: readonly (keyof D)[]): void {
  for (const key of keys) {
    if (def[key] !== undefined) {
      (target as Record<PropertyKey, unknown>)[key as PropertyKey] = def[key];
    }
  }
}

/** Value of a default definition: a constant or the result of its accessor. */
export function readDefault<T>(value: ValueOrAccessor<T> | undefined): T | undefined {
  return isFunction(value) ? (value as () => T)() : value;
}

/**
 * Validation state of a scalar: its errors map holds the error entries of the value
 * (error identifier → arguments), as written by `check`.
 */
export function scalarState(entries: ErrorEntries | undefined): IValidationState {
  const state = new ValidationState({ ...entries } as ValidationErrors);
  state.initialized = true;
  return state;
}

/** Collects error entries; `result()` is `undefined` when none was added. */
export class ErrorCollector {
  #entries: ErrorEntries | undefined;

  add(errorId: string, args: ErrorEntries[string]): this {
    (this.#entries ??= {})[errorId] = args;
    return this;
  }

  result(): ErrorEntries | undefined {
    return this.#entries;
  }
}
