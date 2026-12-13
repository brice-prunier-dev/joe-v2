import { expect, test } from '@playwright/test';
import {
  isAssigned,
  isBlank,
  isBlankString,
  isDataAssigned,
  isEmptyArray,
  isEmptyObject,
  isFunction,
  isNonBlankString,
  isNonEmptyArray,
  isNonEmptyObject,
  isObject,
  isPlainObject,
  isPromiseLike,
  isRuntimeType,
  isScalar,
  isTypeDef,
  isValidDate,
  TYPE_KEYS,
  type TypeKey,
} from '@joe/core';
import { assertType, type Equals } from '../types/type-assert.js';

test.describe('guards', () => {
  test('isBlank / isAssigned', () => {
    expect([undefined, null].every(isBlank)).toBe(true);
    expect([0, '', false, {}].some(isBlank)).toBe(false);
    expect(isAssigned(0)).toBe(true);
    expect(isAssigned(null)).toBe(false);

    const value: string | undefined = 'x' as string | undefined;
    if (isAssigned(value)) {
      assertType<Equals<typeof value, string>>();
    }
  });

  test('isScalar accepts only JSON scalars', () => {
    expect(['a', 1, true].every(isScalar)).toBe(true);
    expect([undefined, null, {}, [], () => 1, Symbol('s'), 1n].some(isScalar)).toBe(false);
  });

  test('isValidDate rejects invalid dates', () => {
    expect(isValidDate(new Date())).toBe(true);
    expect(isValidDate(new Date('nope'))).toBe(false);
    expect(isValidDate('2020-01-01')).toBe(false);
  });

  test('isObject / isPlainObject / isFunction', () => {
    expect(isObject([])).toBe(true);
    expect(isObject(() => 1)).toBe(false);
    expect(isObject(null)).toBe(false);
    expect(isPlainObject({})).toBe(true);
    expect(isPlainObject(Object.create(null))).toBe(true);
    expect(isPlainObject(new Date())).toBe(false);
    expect(isFunction(() => 1)).toBe(true);
  });

  test('empty / non-empty arrays, strings and objects', () => {
    expect(isEmptyArray([])).toBe(true);
    expect(isNonEmptyArray([1])).toBe(true);
    expect(isNonEmptyArray([])).toBe(false);
    expect(isNonBlankString(' a ')).toBe(true);
    expect(isNonBlankString('  ')).toBe(false);
    expect(isBlankString('  ')).toBe(true);
    expect(isBlankString(undefined)).toBe(false);
    expect(isNonEmptyObject({ a: undefined })).toBe(true);
    expect(isEmptyObject({})).toBe(true);
    expect(isEmptyObject(undefined)).toBe(false);
  });

  test.describe('isDataAssigned', () => {
    test('object with properties (ported from Joe-Old core.test.ts)', () => {
      expect(isDataAssigned({ e2eLabelConstraint: { valid: false } })).toBe(true);
      expect(isDataAssigned({ e2eLabelConstraint: { valid: 1 } })).toBe(true);
      expect(isDataAssigned({ e2eLabelConstraint: { valid: 'tyty' } })).toBe(true);
    });

    test('rejects empty values, recursively', () => {
      expect(isDataAssigned(undefined)).toBe(false);
      expect(isDataAssigned(NaN)).toBe(false);
      expect(isDataAssigned('  ')).toBe(false);
      expect(isDataAssigned([])).toBe(false);
      expect(isDataAssigned({ a: undefined, b: { c: '' } })).toBe(false);
      expect(isDataAssigned(new Date('nope'))).toBe(false);
    });

    test('accepts scalars, functions, dates and non-empty arrays', () => {
      expect([0, false, 'a', () => 1, new Date(), [undefined]].every(isDataAssigned)).toBe(true);
    });
  });

  test('isPromiseLike accepts thenables', () => {
    expect(isPromiseLike(Promise.resolve())).toBe(true);
    expect(isPromiseLike({ then: () => undefined })).toBe(true);
    expect(isPromiseLike({ then: 1 })).toBe(false);
  });

  test.describe('type definitions (B14)', () => {
    test('TYPE_KEYS lists every type key', () => {
      assertType<Equals<(typeof TYPE_KEYS)[number], TypeKey>>();
      expect(TYPE_KEYS).toHaveLength(7);
    });

    test('isTypeDef / isRuntimeType', () => {
      expect(isTypeDef({ type: 'string', title: 'S' })).toBe(true);
      expect(isTypeDef({ type: 'xobject', title: 'X' })).toBe(true);
      expect(isTypeDef({ type: 'integer', title: 'I' })).toBe(false);
      expect(isTypeDef({ type: 'date', title: 'D' })).toBe(false);
      expect(isRuntimeType({ type: 'string', title: 'S' })).toBe(false);
      expect(isRuntimeType({ type: 'string', title: 'S', validate: () => undefined })).toBe(true);
    });
  });
});
