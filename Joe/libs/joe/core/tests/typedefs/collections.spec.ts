import { expect, test } from '@playwright/test';
import {
  ArrayType,
  JoeLogger,
  ListValidationState,
  MapType,
  NumberType,
  REQUIRED_ERROR,
  sortByIndex,
  StringType,
  TupleType,
  typeOf,
  ValidationSummary,
  indexComparer,
  type IViewElement,
} from '@joe/core';
import { AddressCollectionType, AddressMapType, AddressType, getSociety_SG, INT_TYPE, STR_TOKEN, STR_TYPE } from './fixtures.js';

test.beforeAll(() => {
  JoeLogger.level = 'off';
});

const WORD = new StringType({ type: 'string', title: 'WORD', maxlength: 5 });

test.describe('ArrayType', () => {
  const Words = new ArrayType<string>({ type: 'array', title: 'Words', items: WORD, minlength: 1, maxlength: 3 });

  test('describes its items', () => {
    expect(Words.containsScalars).toBe(true);
    expect(Words.hasScalarItems).toBe(true);
    expect(Words.isTuple).toBe(false);
    expect(Words.isMultiDimension).toBe(false);
    expect(Words.size).toBe(1);
    expect(Words.withIndex).toBe(false);
    expect(AddressCollectionType.hasObjectItems).toBe(true);
    expect(AddressCollectionType.withIndex).toBe(true);
    expect(Words.defaultValue()).toEqual([]);
  });

  test('keys scalar item errors by position, without `!` (B11)', () => {
    expect(Words.validate(['ok', 'toolong', null]).errors).toEqual({
      '[1]': { _strMaxlength: { maxlength: 5, actualLength: 7 } },
      '[2]': REQUIRED_ERROR,
    });
  });

  test('checks the length, a blank array is valid (B18)', () => {
    expect(Words.validate([]).errors).toEqual({ _: { _lstMinlength: { minlength: 1, actualLength: 0 } } });
    expect(Words.validate(['a', 'b', 'c', 'd']).errors).toEqual({
      _: { _lstMaxlength: { maxlength: 3, actualLength: 4 } },
    });
    expect(Words.validate(undefined).isValid()).toBe(true);
    expect(Words.validate({}).errors).toEqual({ _: { _badtype: { typedef: 'array' } } });
  });

  test('keys object item errors by index selector, or position without index', () => {
    const addresses = getSociety_SG().addresses;
    (addresses[1] as { city: string }).city = '';
    expect(AddressCollectionType.validate(addresses).errors).toEqual({ '(sg-main_it)': { city: REQUIRED_ERROR } });
    (addresses[1] as { oid: string }).oid = '';
    expect(AddressCollectionType.validate(addresses).errors).toEqual({
      '[1]': { oid: REQUIRED_ERROR, city: REQUIRED_ERROR },
    });
  });

  test('reports duplicated index values, and clears them (T16, B20)', () => {
    const addresses = getSociety_SG().addresses.slice(0, 2);
    (addresses[1] as { oid: string }).oid = 'sg-main';
    const view = fakeListView(addresses);
    AddressCollectionType.validate(view);
    expect(view.$validation.errors['_']).toEqual({ _lstIndex: { index: ['(sg-main)'] } });

    (addresses[1] as { oid: string }).oid = 'sg-other';
    AddressCollectionType.validate(view, 'property', '(sg-other)');
    expect(view.$validation.isValid()).toBe(true);
  });

  test('enforceState revalidates every item of an initialized state (B9, B10)', () => {
    const words = ['ok'];
    const view = fakeListView(words);
    Words.validate(view);
    words[0] = 'toolong';
    expect(Words.validate(view).isValid()).toBe(true); // state: computed once
    expect(Words.validate(view, 'enforceState').isValid('[0]')).toBe(false);
  });

  test('property scope revalidates the items from a position and drops stale positions', () => {
    const words = ['ok', 'toolong'];
    const view = fakeListView(words);
    Words.validate(view);
    words.splice(1, 1, 'fine');
    Words.validate(view, 'property', '[1]');
    expect(view.$validation.isValid()).toBe(true);

    words.push('toolong');
    Words.validate(view, 'property', '[2]');
    words.pop();
    Words.validate(view, 'property', '[2]');
    expect(view.$validation.isValid()).toBe(true);
  });

  test('removeChild: an indexed item error is removed, a positional list is revalidated', () => {
    const addresses = getSociety_SG().addresses.slice(0, 2);
    (addresses[0] as { city: string }).city = '';
    const view = fakeListView(addresses);
    AddressCollectionType.validate(view);
    addresses.splice(0, 1);
    AddressCollectionType.validate(view, 'removeChild', '(sg-main)');
    expect(view.$validation.isValid()).toBe(true);

    const words = ['toolong', 'ok'];
    const list = fakeListView(words);
    Words.validate(list);
    words.splice(0, 1);
    Words.validate(list, 'removeChild', '[0]');
    expect(list.$validation.isValid()).toBe(true);
  });

  test('runs the _ rule (T4)', () => {
    const Sorted = new ArrayType<number>({
      type: 'array',
      title: 'Sorted',
      items: INT_TYPE,
      rules: { _: { rule: (a) => (a.every((v, i) => i === 0 || (a[i - 1] as number) <= (v as number)) ? undefined : { _sorted: true }) } },
    });
    expect(Sorted.validate([1, 2]).isValid()).toBe(true);
    expect(Sorted.validate([2, 1]).errors).toEqual({ _: { _sorted: true } });
  });

  test('multi-dimension arrays', () => {
    const Matrix = new ArrayType<number[]>({
      type: 'array',
      title: 'Matrix',
      items: { type: 'array', title: 'Row', items: INT_TYPE },
    });
    expect(Matrix.isMultiDimension).toBe(true);
    expect(Matrix.size).toBe(2);
    expect(Matrix.validate([[1], [1.5]]).errors).toEqual({
      '[1]': { '[0]': { _numPattern: { pattern: 'int', model: 'integer', actualValue: 1.5 } } },
    });
  });

  test('summary covers every list error', () => {
    const errors = Words.validate(['ok', 'toolong', 'a', 'b']).errors;
    const summary = Words.fillValidationSummary(errors, new ValidationSummary(), '$>words');
    expect(summary.messages.map((m) => [m.path, m.qualifier])).toEqual([
      ['$>words', '[1]'],
      ['$>words', '_lstMaxlength'],
    ]);
    const sg = getSociety_SG().addresses;
    (sg[0] as { city: string }).city = '';
    const objects = AddressCollectionType.fillValidationSummary(
      AddressCollectionType.validate(sg).errors,
      new ValidationSummary(),
      '$>addresses',
    );
    expect(objects.messages.map((m) => [m.path, m.qualifier])).toEqual([['$>addresses>(sg-main)', 'city']]);
  });

  test('sorts items on the index (indexComparer, sortByIndex)', () => {
    const addresses = getSociety_SG().addresses;
    expect(sortByIndex(addresses, { id: 'oid', sort: ['city', 'num!'] }).map((a) => a.oid)).toEqual([
      'sg-main_it',
      'sg-grc',
      'sg-titre_haussman',
      'sg-main',
    ]);
    expect(sortByIndex(addresses, undefined)).toEqual(addresses);
    const byName = indexComparer<{ name?: string }>(['name']);
    expect([{ name: 'b' }, {}, { name: 'A' }].sort(byName)).toEqual([{ name: 'A' }, { name: 'b' }, {}]);
  });
});

test.describe('TupleType (T7, B8)', () => {
  const Point = new TupleType<[number, string]>({ type: 'array', title: 'Point', items: [INT_TYPE, WORD] });

  test('is selected by the shape of items, whatever the bounds', () => {
    const tuple = typeOf({ type: 'array', title: 'T', items: [INT_TYPE, WORD] });
    expect(tuple).toBeInstanceOf(TupleType);
    expect(Point.isTuple).toBe(true);
    expect(Point.slots).toHaveLength(2);
    expect(Point.minlength).toBe(2);
    expect(Point.defaultValue()).toEqual([null, null]);
  });

  test('validates each slot and the length', () => {
    expect(Point.validate([1, 'ok']).isValid()).toBe(true);
    expect(Point.validate([1.5, 'toolong']).errors).toEqual({
      '[0]': { _numPattern: { pattern: 'int', model: 'integer', actualValue: 1.5 } },
      '[1]': { _strMaxlength: { maxlength: 5, actualLength: 7 } },
    });
    expect(Point.validate([1]).errors).toEqual({
      _: { _tplLength: { length: 2, actualLength: 1 } },
      '[1]': REQUIRED_ERROR,
    });
  });
});

test.describe('MapType (T20)', () => {
  const Scores = new MapType<number>({
    type: 'map',
    title: 'Scores',
    key: STR_TOKEN,
    items: new NumberType({ type: 'number', title: 'SCORE', minimum: 0 }),
    minlength: 1,
    maxlength: 2,
  });

  test('counts and validates scalar entries (B1, B2)', () => {
    expect(Scores.validate({ ab: 1, cd: -1 }).errors).toEqual({ cd: { _numMinimum: { minimum: 0, actualValue: -1 } } });
    expect(Scores.validate({}).errors).toEqual({ _: { _mapMinlength: { minlength: 1, actualLength: 0 } } });
    expect(Scores.validate({ ab: 1, cd: 2, ef: 3 }).errors).toEqual({
      _: { _mapMaxlength: { maxlength: 2, actualLength: 3 } },
    });
    expect(Scores.validate({ ab: null }).errors).toEqual({ ab: REQUIRED_ERROR });
  });

  test('validates the keys', () => {
    expect(Scores.validate({ a: 1, '#x': 2 }).errors).toEqual({ _: { _mapKey: { keys: ['a', '#x'] } } });
    const ById = new MapType({ type: 'map', title: 'ById', key: { type: 'number', title: 'ID', pattern: 'uint' }, items: STR_TYPE });
    expect(ById.validate({ 1: 'a', x: 'b' }).errors).toEqual({ _: { _mapKey: { keys: ['x'] } } });
  });

  test('validates object entries and writes the summary (B3)', () => {
    const [main] = getSociety_SG().addresses;
    const map = { main: { ...main!, city: '' } };
    const errors = AddressMapType.validate(map).errors;
    expect(errors).toEqual({ main: { city: REQUIRED_ERROR } });
    const summary = Scores.fillValidationSummary(Scores.validate({}).errors, new ValidationSummary(), '$>scores');
    expect(summary.messages).toEqual([
      expect.objectContaining({ path: '$>scores', qualifier: '_mapMinlength', msg: 'Required at least 1 item(s)!' }),
    ]);
    expect(AddressMapType.fillValidationSummary(errors, new ValidationSummary(), '$').messages[0]).toEqual(
      expect.objectContaining({ path: '$>main', qualifier: 'city' }),
    );
  });

  test('supports tuple entries, property and removeChild scopes, rules', () => {
    const Ranges = new MapType({
      type: 'map',
      title: 'Ranges',
      key: STR_TYPE,
      items: [INT_TYPE, INT_TYPE],
      rules: { main: { rule: (m) => (m['main'] === undefined ? undefined : { _mainUsed: true }) } },
    });
    expect(Ranges.isTuple).toBe(true);
    const ranges: Record<string, unknown> = { a: [1, 1.5] };
    const view = fakeMapView(ranges);
    Ranges.validate(view);
    expect(Object.keys(view.$validation.errors)).toEqual(['a']);

    ranges['a'] = [1, 2];
    Ranges.validate(view, 'property', 'a');
    expect(view.$validation.isValid()).toBe(true);

    ranges['main'] = [0, 0];
    Ranges.validate(view, 'property', 'main');
    expect(view.$validation.errors).toEqual({ main: { _mainUsed: true } });
    delete ranges['main'];
    Ranges.validate(view, 'removeChild', 'main');
    expect(view.$validation.isValid()).toBe(true);
    expect(Ranges.isNew({})).toBe(true);
  });
});

test('item types are instantiated from plain definitions', () => {
  const list = new ArrayType({ type: 'array', title: 'L', items: { type: 'string', title: 'S', maxlength: 1 } });
  expect(list.itemsTypeDef.def).toBeInstanceOf(StringType);
  expect(AddressType.allProperties.info.kind).toBe('object');
});

// ─── Fake views ──────────────────────────────────────────────────────────────

type FakeView<T> = T & IViewElement;

function fakeListView<T>(items: T[]): FakeView<T[]> {
  return Object.assign(items, { $src: { path: '$' }, $validation: new ListValidationState() }) as unknown as FakeView<T[]>;
}

function fakeMapView<T extends object>(map: T): FakeView<T> {
  Object.defineProperties(map, {
    $src: { value: { path: '$' } },
    $validation: { value: new ListValidationState() },
  });
  return map as FakeView<T>;
}
