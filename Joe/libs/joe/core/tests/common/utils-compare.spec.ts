import { expect, test } from '@playwright/test';
import {
  asRef,
  clone,
  compare,
  removeFrom,
  shallowEqual,
  sortComparer,
  toArray,
  type SortKey,
} from '@joe/core';

test.describe('utils', () => {
  test('asRef wraps a value in a new envelope', () => {
    const obj = { a: 1 };
    const r1 = asRef(obj);
    const r2 = asRef(obj);
    expect(r1.value).toBe(obj);
    expect(r1).not.toBe(r2);
  });

  test('clone has JSON semantics', () => {
    const source = { a: [1, { b: 2 }], c: undefined, d: new Date(0), f: () => 1 };
    const copy = clone(source);
    expect(copy).toEqual({ a: [1, { b: 2 }], d: '1970-01-01T00:00:00.000Z' });
    expect(copy.a).not.toBe(source.a);
    expect(clone(undefined)).toBeUndefined();
  });

  test('toArray', () => {
    expect(toArray(undefined)).toEqual([]);
    expect(toArray('a')).toEqual(['a']);
    const list = ['a', 'b'];
    expect(toArray(list)).toBe(list);
  });

  test('removeFrom removes the first occurrence of each item, in place', () => {
    const list = [1, 2, 3, 2];
    removeFrom(list, [2, 4]);
    expect(list).toEqual([1, 3, 2]);
  });
});

test.describe('compare', () => {
  type Person = { last: string; first: string; age: number };
  const people: Person[] = [
    { last: 'Doe', first: 'John', age: 40 },
    { last: 'Abe', first: 'Zoe', age: 30 },
    { last: 'Doe', first: 'Anna', age: 20 },
  ];

  test('compare returns 0 on equality (B1)', () => {
    expect(compare(1, 1, true)).toBe(0);
    expect(compare('a', 'b', true)).toBe(-1);
    expect(compare('a', 'b', false)).toBe(1);
  });

  test('sortComparer uses the next key when the previous ones are equal (B1, B2)', () => {
    const sorted = [...people].sort(sortComparer<Person>(['last', 'first']));
    expect(sorted.map((p) => p.first)).toEqual(['Zoe', 'Anna', 'John']);
  });

  test('sortComparer sorts descending with "!" and accepts any number of keys', () => {
    const sorted = [...people].sort(sortComparer<Person>(['last!', 'age!', 'first', 'age', 'last', 'first']));
    expect(sorted.map((p) => p.first)).toEqual(['John', 'Anna', 'Zoe']);
  });

  test('SortKey only accepts keys of T', () => {
    const key: SortKey<Person> = 'age!';
    // @ts-expect-error unknown key
    const bad: SortKey<Person> = 'height';
    expect([key, bad]).toHaveLength(2);
  });

  test('shallowEqual', () => {
    const shared = {};
    expect(shallowEqual({ a: 1, b: shared }, { b: shared, a: 1 })).toBe(true);
    expect(shallowEqual({ a: 1 }, { a: 1, b: undefined })).toBe(false);
    expect(shallowEqual({ a: {} }, { a: {} })).toBe(false);
    expect(shallowEqual({ a: 1 }, undefined)).toBe(false);
  });
});
