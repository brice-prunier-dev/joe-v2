import { expect, test } from '@playwright/test';
import {
  ASYNCRULE_RUNNING_ERROR,
  JoeLogger,
  ObjectType,
  REQUIRED_ERROR,
  StringType,
  ValidationSummary,
  type ErrorEntries,
} from '@joe/core';
import {
  AddressType,
  getSociety_SG,
  INT_TYPE,
  SocietyNameType,
  SocietyType,
  STR_TYPE,
} from './fixtures.js';

test.beforeAll(() => {
  JoeLogger.level = 'off';
});

test.describe('ObjectType validation (ported from Joe-Old validations.test.ts)', () => {
  test('no error on a valid society', () => {
    const sg = getSociety_SG();
    SocietyType.prepare(sg);
    expect(SocietyType.validate(sg).withError()).toBe(false);
  });

  test('a blank required nested property is an error', () => {
    const sg = getSociety_SG();
    sg.name.common = '';
    const state = SocietyType.validate(sg);
    expect(state.withError()).toBe(true);
    expect(state.errors).toEqual({ name: { common: REQUIRED_ERROR } });
  });

  test('an invalid address is reported under its index selector', () => {
    const sg = getSociety_SG();
    (sg.addresses[0] as { city: string }).city = '';
    expect(SocietyType.validate(sg).errors).toEqual({
      addresses: { '(sg-main)': { city: REQUIRED_ERROR } },
    });
  });

  test('is valid again once the invalid address is removed', () => {
    const sg = getSociety_SG();
    (sg.addresses[0] as { city: string }).city = '';
    sg.addresses.splice(0, 1);
    expect(SocietyType.validate(sg).isValid()).toBe(true);
  });

  test('more than 4 addresses fill the summary', () => {
    const sg = getSociety_SG();
    sg.addresses.push({ ...sg.addresses[0]!, oid: 'sg-other' });
    const state = SocietyType.validate(sg);
    const summary = SocietyType.fillValidationSummary(state.errors, new ValidationSummary(), '$');
    expect(summary.hasMessages).toBe(true);
    expect(summary.messages).toEqual([
      expect.objectContaining({ path: '$>addresses', qualifier: '_lstMaxlength', msg: 'Required at most 4 item(s)!' }),
    ]);
  });
});

test.describe('ObjectType', () => {
  type Person = { oid: string; name: string; age?: number; manager?: Person; title?: string };

  const PersonType: ObjectType<Person> = new ObjectType<Person>({
    type: 'object',
    title: 'Person',
    properties: { oid: STR_TYPE, name: STR_TYPE, age: INT_TYPE, manager: () => PersonType },
    required: ['oid', 'name'],
    index: { id: 'oid', rev: 'title' },
  });

  test('resolves lazy definitions: recursive types (T14)', () => {
    expect(PersonType.allProperties.manager.def).toBe(PersonType);
    const boss = { oid: 'b', name: 'Boss', manager: { oid: 'c', name: '' } };
    expect(PersonType.validate(boss).errors).toEqual({ manager: { name: REQUIRED_ERROR } });
  });

  test('keeps declaration order, inherited properties first, and merges the definition (T14)', () => {
    type Employee = Person & { company: string };
    const EmployeeType = new ObjectType<Employee>({
      type: 'object',
      title: 'Employee',
      extends: [PersonType],
      properties: { company: STR_TYPE, age: INT_TYPE },
      required: ['company', 'age' as never],
    });
    expect(Object.keys(EmployeeType.allProperties)).toEqual(['oid', 'name', 'age', 'manager', 'company']);
    expect(EmployeeType.allProperties.age.required).toBe(true);
    expect(EmployeeType.allProperties.oid.required).toBe(true);
    expect(EmployeeType.withIndex).toBe(true);
    expect(EmployeeType.isA(PersonType)).toBe(true);

    const employee = { oid: 'e', name: 'E', company: 'ACME', age: 30 };
    EmployeeType.prepare(employee);
    expect(PersonType.validate(employee).isValid()).toBe(true); // a derived instance is a person
    expect(EmployeeType.validate({ oid: 'e', name: 'E' }).errors).toEqual({
      company: REQUIRED_ERROR,
      age: REQUIRED_ERROR,
    });
  });

  test('reports a bad type (B13 regression: no order dependency)', () => {
    expect(PersonType.validate([]).errors).toEqual({ _: { _badtype: { typedef: 'Person' } } });
    expect(PersonType.validate('x').errors).toEqual({ _: { _badtype: { typedef: 'Person' } } });
    const address = { oid: 'a' };
    AddressType.prepare(address);
    expect(PersonType.validate(address).errors).toEqual({ _: { _badtype: { typedef: 'Person' } } });
    expect(PersonType.validate(undefined).isValid()).toBe(true);
  });

  test('index values, paths, labels, revision and new instances (T15, B21)', () => {
    const person = { oid: 'p1', name: 'Doe', title: 'r2' };
    expect(PersonType.getIndexValue(person)).toBe('p1');
    expect(PersonType.getIndexPath(person)).toBe('(p1)');
    expect(PersonType.buildIndexObjFromSelectorValue('p1')).toEqual({ oid: 'p1' });
    expect(PersonType.getRev(person)).toBe('r2');
    expect(PersonType.isNew(person)).toBe(false);
    expect(PersonType.isNew({ oid: 'p1', name: 'Doe' })).toBe(true);
    expect(PersonType.getLabel(person)).toBe('Person (p1)');
    expect(PersonType.getIndexPath({ name: 'new' }, 3)).toBe('[3]');
    expect(() => PersonType.getIndexPath({ name: 'new' })).toThrow(/Index value is null/);

    expect(SocietyNameType.getLabel({ common: 'SG', legal: 'Société Générale' })).toBe(
      'societyname_type (Société Générale)',
    );
    expect(AddressType.buildIndexObjFromSelectorValue(['x'])).toEqual({ oid: 'x' });

    const NoIndex = new ObjectType<{ a: string }>({ type: 'object', title: 'N', properties: { a: STR_TYPE }, required: ['a'] });
    expect(NoIndex.withIndex).toBe(false);
    expect(NoIndex.getIndexPath({ a: 'x' }, 2)).toBe('[2]');
    expect(NoIndex.isNew({ a: '' })).toBe(true);
    expect(NoIndex.isNew({ a: 'x' })).toBe(false);
    expect(NoIndex.getLabel({ a: 'x' })).toBe('N ({"a":"x"})');
    expect(() => NoIndex.buildIndexObjFromSelectorValue('x')).toThrow(/no index/);
  });

  test('builds composite index values', () => {
    type Named = { name: { first: string; last: string } };
    const NamedType = new ObjectType<Named>({
      type: 'object',
      title: 'Named',
      properties: {
        name: new ObjectType<Named['name']>({
          type: 'object',
          title: 'Name',
          properties: { first: STR_TYPE, last: STR_TYPE },
          required: ['first', 'last'],
        }),
      },
      required: ['name'],
      index: { id: ['name>last', 'name>first'] },
    });
    const named = { name: { first: 'John', last: 'Doe' } };
    expect(NamedType.getIndexValue(named)).toEqual(['Doe', 'John']);
    expect(NamedType.getIndexPath(named)).toBe('(Doe,John)');
    expect(NamedType.buildIndexObjFromSelectorValue(['Doe', 'John'])).toEqual({
      '.>name>last': 'Doe',
      '.>name>first': 'John',
    });
  });

  test('default value: scalar defaults and required elements, not prepared (T12)', () => {
    type TData = { a: string; b?: string; n: { x: string }; o?: { x: string }; me: unknown };
    const T: ObjectType<TData> = new ObjectType<TData>({
      type: 'object',
      title: 'T',
      properties: {
        a: new StringType({ type: 'string', title: 'A', default: 'a' }),
        b: STR_TYPE,
        n: { type: 'object', title: 'N', properties: { x: STR_TYPE }, required: ['x'] },
        o: { type: 'object', title: 'O', properties: { x: STR_TYPE }, required: ['x'] },
        me: () => T as never,
      },
      required: ['a', 'n', 'me'],
    });
    expect(T.defaultValue()).toEqual({ a: 'a', n: {} });
  });
});

test.describe('ObjectType rules (T4)', () => {
  type Range = { min: number; max: number; label?: string };
  const RangeType = new ObjectType<Range>({
    type: 'object',
    title: 'Range',
    properties: { min: INT_TYPE, max: INT_TYPE, label: STR_TYPE },
    required: ['min', 'max'],
    rules: {
      _: { prerequisites: ['min', 'max'], rule: (r) => (r.min > r.max ? { _range: { min: r.min, max: r.max } } : undefined) },
      label: { rule: (r) => (r.label === 'bad' ? { _label: true } : undefined) },
    },
  });

  test('the _ rule runs when its prerequisites are valid', () => {
    expect(RangeType.validate({ min: 2, max: 1 }).errors).toEqual({ _: { _range: { min: 2, max: 1 } } });
    expect(RangeType.validate({ min: 2.5, max: 1 }).errors).toEqual({
      min: { _numPattern: { pattern: 'int', model: 'integer', actualValue: 2.5 } },
    });
  });

  test('a property rule runs on a valid property and is cleared once fixed', () => {
    const range: Range = { min: 1, max: 2, label: 'bad' };
    const view = fakeView(range);
    RangeType.validate(view, 'state');
    expect(view.$validation.errors).toEqual({ label: { _label: true } });

    range.label = 'good';
    RangeType.validate(view, 'property', 'min'); // the label is not revalidated, its rule runs again
    expect(view.$validation.isValid()).toBe(true);
  });

  test('own errors and the _ rule are merged', () => {
    const T = new ObjectType<Range>({ ...RangeType, title: 'T', rules: { _: { rule: () => ({ _always: true }) } } });
    expect(T.validate({ min: 1, max: 2 }).errors).toEqual({ _: { _always: true } });
  });
});

test.describe('ObjectType async rules (T17)', () => {
  type Account = { login: string };

  test('sets the running error, then the result; awaitable', async () => {
    let resolve: (value: ErrorEntries | undefined) => void = () => undefined;
    const AccountType = new ObjectType<Account>({
      type: 'object',
      title: 'Account',
      properties: { login: STR_TYPE },
      required: ['login'],
      asyncRules: { login: () => new Promise((r) => (resolve = r)) },
    });
    const view = fakeView({ login: 'taken' });
    const pending = AccountType.validateAsync(view);
    expect(view.$validation.errors).toEqual({ login: ASYNCRULE_RUNNING_ERROR });

    const again = AccountType.validateAsync(view); // not started twice
    resolve({ _unique: { login: 'taken' } });
    await Promise.all([pending, again]);
    expect(view.$validation.errors).toEqual({ login: { _unique: { login: 'taken' } } });
    expect(view.notified).toEqual(['validation']);
  });

  test('reports a failing rule and skips an invalid target', async () => {
    const AccountType = new ObjectType<Account>({
      type: 'object',
      title: 'Account',
      properties: { login: STR_TYPE },
      required: ['login'],
      asyncRules: {
        _: () => Promise.reject(new Error('offline')),
        login: () => Promise.resolve({ _never: {} }),
      },
    });
    const view = fakeView({ login: '' });
    AccountType.validate(view);
    const state = await AccountType.validateAsync(view);
    expect(state.errors).toEqual({
      login: REQUIRED_ERROR,
      _: { asyncrule: { running: false, error: 'offline' } },
    });
  });
});

test.describe('ObjectType summary (B14)', () => {
  test('reports inherited properties and each unknown target once', () => {
    type Named = { name: string };
    const Base = new ObjectType<Named>({ type: 'object', title: 'Base', properties: { name: STR_TYPE }, required: ['name'] });
    const Derived = new ObjectType<Named & { code: string }>({
      type: 'object',
      title: 'Derived',
      extends: [Base],
      properties: { code: STR_TYPE },
      required: ['code'],
    });
    const summary = Derived.fillValidationSummary(
      { _: { _x: {} }, name: REQUIRED_ERROR, other: { _y: {} } },
      new ValidationSummary(),
      '$',
    );
    expect(summary.messages.map((m) => [m.path, m.qualifier, m.msg])).toEqual([
      ['$', '_x', 'Missing register message: _x with {}'],
      ['$', 'name', 'Required!'],
      ['$', 'other', 'Missing register message: _y with {}'],
    ]);
  });
});

// ─── Fake view ───────────────────────────────────────────────────────────────

import { ValidationState, type IViewElement } from '@joe/core';

type FakeView<T> = T & IViewElement<T> & { notified: string[] };

/** Minimal view: a JSON object exposing `$src`, `$validation`, `$notify` and a root `$parent`. */
function fakeView<T extends object>(data: T): FakeView<T> {
  const validation = new ValidationState<T>();
  const notified: string[] = [];
  const view = Object.assign(data, {
    $src: { path: '$' },
    $validation: validation,
    notified,
    $notify: (event: string) => notified.push(event),
    $isRoot: () => true,
    $parent: () => view,
  });
  return view as unknown as FakeView<T>;
}
