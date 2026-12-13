/**
 * Type guards (plan-003 C1, C2, C12).
 *
 * Every guard takes an `unknown` value and narrows it.
 */
import type { AnyDef, AnyType, Scalar, TypeKey } from './types/index.js';

/** `value` is `null` or `undefined`. */
export function isBlank(value: unknown): value is null | undefined {
  return value === undefined || value === null;
}

/** `value` is neither `null` nor `undefined`. */
export function isAssigned<T>(value: T): value is NonNullable<T> {
  return value !== undefined && value !== null;
}

export function isString(value: unknown): value is string {
  return typeof value === 'string';
}

/** `value` is a number (`NaN` included). */
export function isNumber(value: unknown): value is number {
  return typeof value === 'number';
}

export function isBoolean(value: unknown): value is boolean {
  return typeof value === 'boolean';
}

/** `value` is a `Date` holding a valid time (`Invalid Date` is rejected). */
export function isValidDate(value: unknown): value is Date {
  return value instanceof Date && !Number.isNaN(value.valueOf());
}

export function isFunction(value: unknown): value is (...args: never[]) => unknown {
  return typeof value === 'function';
}

/** `value` is a non-null object (arrays included, functions excluded). */
export function isObject(value: unknown): value is Record<PropertyKey, unknown> {
  return value !== null && typeof value === 'object';
}

/** `value` is an object literal (prototype `Object.prototype` or `null`). */
export function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (!isObject(value)) {
    return false;
  }
  const proto: unknown = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/** `value` is a JSON scalar: string, number or boolean. */
export function isScalar(value: unknown): value is Scalar {
  const type = typeof value;
  return type === 'string' || type === 'number' || type === 'boolean';
}

export function isEmptyArray(value: unknown): value is [] {
  return Array.isArray(value) && value.length === 0;
}

/** `value` is an array with at least one item. */
export function isNonEmptyArray<T = unknown>(value: unknown): value is [T, ...T[]] {
  return Array.isArray(value) && value.length > 0;
}

/** `value` is a string holding at least one non-whitespace character. */
export function isNonBlankString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

/** `value` is a string that is empty or holds whitespace only. */
export function isBlankString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length === 0;
}

/** `value` is an object with at least one own enumerable property. */
export function isNonEmptyObject(value: unknown): value is Record<PropertyKey, unknown> {
  return isObject(value) && Object.keys(value).length > 0;
}

/** `value` is an object without own enumerable property. */
export function isEmptyObject(value: unknown): value is Record<PropertyKey, never> {
  return isObject(value) && Object.keys(value).length === 0;
}

/**
 * `value` holds data:
 * - a boolean, a valid date or a function,
 * - a number that is not `NaN`,
 * - a string with a non-whitespace character,
 * - a non-empty array,
 * - an object with at least one property holding data (recursively).
 */
export function isDataAssigned(value: unknown): boolean {
  switch (typeof value) {
    case 'boolean':
    case 'function':
      return true;
    case 'number':
      return !Number.isNaN(value);
    case 'string':
      return value.trim().length > 0;
    case 'object':
      if (value === null) {
        return false;
      }
      if (Array.isArray(value)) {
        return value.length > 0;
      }
      if (value instanceof Date) {
        return isValidDate(value);
      }
      return Object.values(value).some(isDataAssigned);
    default:
      return false;
  }
}

/** `value` is a thenable (Promise/A+ compliant). */
export function isPromiseLike<T = unknown>(value: unknown): value is PromiseLike<T> {
  return (
    (isObject(value) || typeof value === 'function') &&
    typeof (value as { then?: unknown }).then === 'function'
  );
}

/** Every Joe type key, in declaration order. */
export const TYPE_KEYS = [
  'string',
  'number',
  'boolean',
  'array',
  'map',
  'object',
  'xobject',
] as const satisfies readonly TypeKey[];

/** `value` is a Joe type definition (its `type` is a Joe type key). */
export function isTypeDef(value: unknown): value is AnyDef {
  return isObject(value) && (TYPE_KEYS as readonly unknown[]).includes(value['type']);
}

/** `value` is a Joe runtime type: a type definition with behaviour. */
export function isRuntimeType(value: unknown): value is AnyType {
  return isTypeDef(value) && typeof (value as { validate?: unknown }).validate === 'function';
}
