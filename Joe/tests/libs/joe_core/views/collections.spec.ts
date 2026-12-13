import { expect, test } from '@playwright/test';
/**
 * List and map views (plan-005 V4, V5, V18, V19; B2, B4, B9-B16, B18).
 */
import { ArrayType, createView, MapType, type ListView, type MapView } from '@joe/core';
import {
  AddressMapType,
  AddressView,
  getPerson_BP_1,
  getSociety_SG,
  INT_TYPE,
  PersonView,
  SocietyView,
  STR_TYPE,
} from './fixtures.js';

const Words = new ArrayType<string>({ type: 'array', title: 'Words', items: STR_TYPE });
const Scores = new MapType<number>({ type: 'map', title: 'Scores', key: STR_TYPE, items: INT_TYPE });

test.describe('ListView (V4, V19)', () => {
  test('is iterable and is not an Array', () => {
    const view = createView<ListView<string>>(Words, ['a', 'b']);
    expect(Array.isArray(view)).toBe(false);
    expect([...view]).toEqual(['a', 'b']);
    expect(view.$items).toEqual(['a', 'b']);
    expect(view.$at(1)).toBe('b');
    expect(view.$length).toBe(2);
    expect(view.$containsScalars).toBe(true);
  });

  test('a scalar list holds duplicates (B15)', () => {
    const words = ['a'];
    const view = createView<ListView<string>>(Words, words);
    view.$add('a');
    expect(view.$items).toEqual(['a', 'a']);
    view.$endEdit();
    expect(words).toEqual(['a', 'a']);
  });

  test('$replace works on any list (B16)', () => {
    const view = createView<ListView<string>>(Words, ['a', 'b']);
    view.$replace(1, 'c');
    expect(view.$json()).toEqual(['a', 'c']);
    expect(() => view.$replace(5, 'x')).toThrow(RangeError);
  });

  test('an indexed list inserts in sort order', () => {
    const view = new SocietyView(getSociety_SG());
    const added = view.addresses.$newChild<AddressView>({
      oid: 'sg-aaa', kind: 'a', city: 'LYON', num: 1, street: 'x', info: { region: 'R' },
    });
    view.addresses.$add(added);
    expect(view.addresses.$at(0)).toBe(added);
    expect(added.$src.docPath).toBe('$>addresses>(sg-aaa)');
  });

  test('a removed then re-added item rolls back to its place', () => {
    const sg = getSociety_SG();
    const view = new SocietyView(sg);
    const order = view.addresses.$items.map((a) => a.oid);
    const main = view.addresses.$at(0) as AddressView;
    view.addresses.$removeAt(0);
    view.addresses.$add(main, 2);
    expect(view.addresses.$items.map((a) => a.oid)).not.toEqual(order);
    view.$editor?.cancelEdit();
    expect(view.addresses.$items.map((a) => a.oid)).toEqual(order);
    expect(sg.addresses.map((a) => a.oid)).toEqual(order);
  });

  test('commits the list in place in the source array', () => {
    const sg = getSociety_SG();
    const addresses = sg.addresses;
    const view = new SocietyView(sg);
    view.addresses.$removeAt(1);
    view.$endEdit();
    expect(sg.addresses).toBe(addresses);
    expect(addresses.map((a) => a.oid)).toEqual(['sg-main', 'sg-titre_haussman', 'sg-grc']);
  });

  test('$refreshChild refreshes an object item (B9) and a scalar item', () => {
    const view = new SocietyView(getSociety_SG());
    const main = view.addresses.$getByIndex('sg-main') as AddressView;
    view.addresses.$refreshChild('(sg-main)', { ...getSociety_SG().addresses[0], city: 'NEW CITY' });
    expect(view.addresses.$getByIndex('sg-main')).toBe(main);
    expect(main.city).toBe('NEW CITY');
    expect(main.$src.docPath).toBe('$>addresses>(sg-main)');

    const words = createView<ListView<string>>(Words, ['a', 'b']);
    words.$refreshChild('[1]', 'z');
    expect(words.$json()).toEqual(['a', 'z']);
  });
});

test.describe('MapView (V5, V10)', () => {
  test('accepts any key, members included (B10)', () => {
    const source = { get: 1, length: 2, $edit: 3, keys: 0 };
    const view = createView<MapView<number>>(Scores, source);
    expect(view.$keys()).toEqual(['get', 'length', 'keys']);
    expect(view.$get('get')).toBe(1);
    view.$set('clear', 5);
    expect(view.$has('clear')).toBe(true);
    expect([...view]).toContainEqual(['clear', 5]);
    view.$endEdit();
    expect(source).toMatchObject({ get: 1, length: 2, keys: 0, clear: 5 });
  });

  test('keeps falsy scalars as values (B13)', () => {
    const view = createView<MapView<number>>(Scores, { zero: 0 });
    expect(view.$has('zero')).toBe(true);
    view.$set('one', 1);
    expect(view.$editor?.changeState('zero')).toBeUndefined();
    expect(view.$editor?.changeState('one')).toBe('new');
    view.$set('zero', 2);
    expect(view.$editor?.changeState('zero')).toBe('upd');
  });

  test('end edit writes the entries, edited ones included (B2)', () => {
    const bp = getPerson_BP_1();
    const view = new PersonView(bp);
    (view.addresses.$get('main') as AddressView).city = 'Lyon';
    view.addresses.$set('loc', { oid: 'bp-loc', kind: 'loc', city: 'Lille', num: 1, street: 'r', info: { region: 'N' } } as never);
    view.addresses.$delete('pro');
    view.$endEdit();
    expect(Object.keys(bp.addresses)).toEqual(['main', 'loc']);
    expect(bp.addresses['main']?.city).toBe('Lyon');
    expect(bp.addresses['loc']).toMatchObject({ oid: 'bp-loc', city: 'Lille' });
    expect((view.addresses.$get('loc') as AddressView).$src.docPath).toBe('$>addresses>loc');
  });

  test('cancel edit restores the keys (B4)', () => {
    const view = new PersonView(getPerson_BP_1());
    view.addresses.$set('loc', view.addresses.$newChild());
    view.addresses.$delete('main');
    view.$editor?.cancelEdit();
    expect(view.addresses.$keys()).toEqual(['main', 'pro']);
  });

  test('a new child of an object map is an object view (B18)', () => {
    const view = createView<MapView<AddressView>>(AddressMapType, {});
    const child = view.$newChild<AddressView>();
    expect(child).toBeInstanceOf(AddressView);
    expect(Array.isArray(child.$src.obj)).toBe(false);
  });

  test('$refreshChild refreshes an object entry and a scalar entry (B9)', () => {
    const view = new PersonView(getPerson_BP_1());
    const main = view.addresses.$get('main') as AddressView;
    view.addresses.$refreshChild('main', { ...getPerson_BP_1().addresses['main'], city: 'Lens' });
    expect(view.addresses.$get('main')).toBe(main);
    expect(main.city).toBe('Lens');

    const scores = createView<MapView<number>>(Scores, { a: 1 });
    scores.$refreshChild('a', 7);
    expect(scores.$get('a')).toBe(7);
  });

  test('validates the entries of a map view', () => {
    const Codes = new MapType<string>({ type: 'map', title: 'Codes', key: STR_TYPE, items: STR_TYPE, maxlength: 1 });
    const view = createView<MapView<string>>(Codes, { a: 'x' });
    view.$set('b', 'y');
    expect(view.$validation.errors._).toHaveProperty('_mapMaxlength');
    view.$set('a', '');
    expect(view.$validation.errors).toHaveProperty(['a', '_required']);
    view.$set('a', undefined);
    expect(view.$has('a')).toBe(false);
    expect(view.$validation.isValid()).toBe(true);
  });
});

test.describe('Refresh (V18)', () => {
  test('$refreshChild on an object replaces the child source (B12)', () => {
    const sg = getSociety_SG();
    const view = new SocietyView(sg);
    const name = view.name;
    view.$refreshChild('name', { common: 'N', legal: 'L' });
    expect(view.name).toBe(name);
    expect(name.legal).toBe('L');
    expect(sg.name).toEqual({ common: 'N', legal: 'L' });
    expect(name.$src.docPath).toBe('$>name');
  });

  test('a child $refresh refreshes its entry in the parent', () => {
    const view = new SocietyView(getSociety_SG());
    view.name.$refresh({ common: 'C', legal: 'D' });
    expect(view.name.common).toBe('C');
    expect(view.$src.obj).toMatchObject({ name: { common: 'C', legal: 'D' } });
  });

  test('$refresh with keepChanges re-applies the pending changes', () => {
    const view = new SocietyView(getSociety_SG());
    view.name.legal = 'Pending';
    const next = getSociety_SG();
    next.name.common = 'SG2';
    view.$refresh(next, true);
    expect(view.name.common).toBe('SG2');
    expect(view.name.legal).toBe('Pending');
    expect(next.name.legal).toBe('Société Générale');
  });
});
