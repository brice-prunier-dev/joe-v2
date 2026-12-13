import { expect, test } from '@playwright/test';
import { BooleanType, errorText, NumberType, StringType, typeOf } from '@joe/core';
import { STR_ENUM_TYPE, STR_TOKEN, STR_TYPE } from './fixtures.js';

test.describe('StringType', () => {
  // Ported from Joe-Old validations.test.ts
  test('validates enum values and comma separated flags', () => {
    expect(STR_ENUM_TYPE.validate('Bb').isValid()).toBe(true);
    expect(STR_ENUM_TYPE.validate('Ee').withError()).toBe(true);
    expect(STR_ENUM_TYPE.validate('Bb, Cc').isValid()).toBe(true);
    expect(STR_ENUM_TYPE.validate('Bb, Ee').withError()).toBe(true);
    expect(STR_ENUM_TYPE.check('Bb, Ee')).toEqual({ _strEnum: { value: 'Ee', enum: ['Aa', 'Bb', 'Cc'] } });
  });

  test('checks pattern and length', () => {
    expect(STR_TOKEN.check('ab-1')).toBeUndefined();
    expect(STR_TOKEN.check('a')).toEqual({ _strMinlength: { minlength: 2, actualLength: 1 } });
    expect(STR_TOKEN.check('#bad')).toEqual({
      _strPattern: { pattern: 'S_TOKEN', value: '#bad', patternModel: 'Only alpha numeric with - and _' },
    });
    expect(STR_TYPE.check('x'.repeat(4001))).toEqual({ _strMaxlength: { maxlength: 4000, actualLength: 4001 } });
  });

  test('accepts blank values, rejects other types (B12)', () => {
    expect(STR_TYPE.check(undefined)).toBeUndefined();
    expect(STR_TYPE.check(null)).toBeUndefined();
    expect(STR_TYPE.validate(undefined).isValid()).toBe(true);
    expect(STR_TYPE.check(12)).toEqual({ _badtype: { typedef: 'string' } });
  });

  test('enforces minlength 0 bounds and returns errors keyed by id', () => {
    const exact = new StringType({ type: 'string', title: 'S', minlength: 0, maxlength: 0 });
    expect(exact.check('')).toBeUndefined();
    expect(exact.validate('a').errors).toEqual({ _strMaxlength: { maxlength: 0, actualLength: 1 } });
  });

  test('is spreadable as a definition (T5)', () => {
    const code = new StringType({ ...STR_TOKEN, title: 'S_CODE', maxlength: 3 });
    expect(code.title).toBe('S_CODE');
    expect(code.minlength).toBe(2);
    expect(code.check('ab-1')).toEqual({ _strMaxlength: { maxlength: 3, actualLength: 4 } });
    expect(code.check('#a')).toHaveProperty('_strPattern');
    expect(Object.keys({ ...STR_ENUM_TYPE }).sort()).toEqual(['enum', 'title', 'type']);
  });

  test('reads default values and accessors', () => {
    expect(new StringType({ type: 'string', title: 'S', default: 'x' }).defaultValue()).toBe('x');
    expect(new StringType({ type: 'string', title: 'S', default: () => 'y' }).defaultValue()).toBe('y');
    expect(STR_TYPE.defaultValue()).toBeUndefined();
  });
});

test.describe('NumberType', () => {
  test('has no implicit bound: 0 and negative numbers are valid (B4)', () => {
    const num = new NumberType({ type: 'number', title: 'N' });
    expect(num.check(0)).toBeUndefined();
    expect(num.check(-12.5)).toBeUndefined();
    expect(num.check(Number.MAX_SAFE_INTEGER)).toBeUndefined();
  });

  test('enforces bounds equal to 0 (B5) with the argument names of the texts (B6)', () => {
    const positive = new NumberType({ type: 'number', title: 'P', minimum: 0, maxexclusive: 10 });
    expect(positive.check(-1)).toEqual({ _numMinimum: { minimum: 0, actualValue: -1 } });
    expect(positive.check(10)).toEqual({ _numMaxExclusive: { maxexclusive: 10, actualValue: 10 } });
    const strict = new NumberType({ type: 'number', title: 'S', minexclusive: 0, maximum: 0.5 });
    expect(strict.check(0)).toEqual({ _numMinExclusive: { minexclusive: 0, actualValue: 0 } });
    expect(strict.check(1)).toEqual({ _numMaximum: { maximum: 0.5, actualValue: 1 } });
    expect(errorText('_numMinExclusive', { minexclusive: 0 })).toBe('Should be greater than 0!');
    expect(errorText('_numMaxExclusive', { maxexclusive: 10 })).toBe('Should be lower than 10!');
  });

  for (const [pattern, invalid, valid] of [
    ['int', 1.5, -2],
    ['uint', -1, 0],
    ['uint+', 0, 3],
    ['udouble', -0.1, 0],
    ['udouble+', 0, 0.1],
  ] as const) {
    test(`enforces the ${pattern} pattern (B7)`, () => {
      const type = new NumberType({ type: 'number', title: pattern, pattern });
      expect(type.check(valid)).toBeUndefined();
      expect(type.check(invalid)).toEqual({
        _numPattern: { pattern, model: expect.any(String), actualValue: invalid },
      });
    });
  }

  test('rejects other types and unknown patterns, does not mutate its definition', () => {
    const def = { type: 'number', title: 'number', pattern: 'int' } as const;
    const int = new NumberType(def);
    expect(def.title).toBe('number');
    expect(int.check('1')).toEqual({ _badtype: { typedef: 'number' } });
    expect(int.check(Number.NaN)).toEqual({ _badtype: { typedef: 'number' } });
    expect(() => new NumberType({ type: 'number', title: 'X', pattern: 'unsigned' as never })).toThrow(/pattern/);
  });
});

test.describe('BooleanType', () => {
  test('checks booleans, accepts blank values', () => {
    const bool = new BooleanType({ type: 'boolean', title: 'B', default: false });
    expect(bool.check(true)).toBeUndefined();
    expect(bool.check(undefined)).toBeUndefined();
    expect(bool.check('true')).toEqual({ _badtype: { typedef: 'boolean' } });
    expect(bool.defaultValue()).toBe(false);
    expect(bool.containsScalars).toBe(true);
  });
});

test.describe('typeOf', () => {
  test('instantiates definitions and returns runtime types as is', () => {
    expect(typeOf({ type: 'string', title: 'S' })).toBeInstanceOf(StringType);
    expect(typeOf({ type: 'boolean', title: 'B' })).toBeInstanceOf(BooleanType);
    expect(typeOf(STR_TYPE)).toBe(STR_TYPE);
  });
});
