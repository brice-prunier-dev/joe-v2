import { expect, test } from '@playwright/test';
/**
 * View paths and index search, ported from `Joe-Old/joe-fx/test/path.test.ts` and `core.test.ts`
 * (plan-005 V19).
 */
import { readPath, writePath, type ListView } from '@joe/core';
import {
  AddressInfoDepView,
  AddressView,
  ApiView,
  getApi_Intact,
  getSociety_SG,
  SocietyType,
  SocietyView,
} from './fixtures.js';

test.describe('View paths (ported)', () => {
  test('an update on "$>addresses>{kind: main}>info" is detected', () => {
    const view = new SocietyView(getSociety_SG());
    const main = readPath<AddressView>(view, '$>addresses>{kind: main}') as AddressView;
    (main.info as AddressInfoDepView).departement = 'bibi';
    expect(view.$isEditing).toBe(true);
    const changes: unknown[] = [];
    view.$editor?.writeChangeSet(changes as never);
    expect(changes).toHaveLength(1);
    expect((main.info as AddressInfoDepView).departement).toBe('bibi');
  });

  test('"SG society" view elements have a path', () => {
    const view = new SocietyView(getSociety_SG());
    const main = view.addresses.$getByIndex('(sg-main)') as AddressView;
    expect(view.$src.docPath).toBe('$');
    expect(view.addresses.$src.docPath).toBe('$>addresses');
    expect(main.$src.docPath).toBe('$>addresses>(sg-main)');
    expect(view.name.$src.docPath).toBe('$>name');
  });

  test('an indexed object view writes its path "$>addresses>(sg-main)"', () => {
    const sg = getSociety_SG();
    SocietyType.prepare(sg);
    const view = new SocietyView(sg);
    const main = view.addresses.$items.find((a) => a.oid === 'sg-main') as AddressView;
    expect(main.$src.docPath).toBe('$>addresses>(sg-main)');
  });

  test('readPath navigates views (property, index, position, parent)', () => {
    const view = new SocietyView(getSociety_SG());
    expect(readPath(view, '$>addresses>(sg-titre_haussman)>kind')).toBe('titre_haussman');
    expect(readPath(view, '$>addresses>[1]>oid')).toBe('sg-main_it');
    expect(readPath(view, '$>addresses>{kind: main}>city')).toBe('PARIS LA DEFENSE CEDEX');
    const main = view.addresses.$getByIndex('sg-main') as AddressView;
    expect(readPath(main, '..>..>oid')).toBe('sg');
  });

  test('writePath writes through the views', () => {
    const view = new SocietyView(getSociety_SG());
    expect(writePath(view, '$>addresses>(sg-main)>city', 'LYON')).toBe(true);
    expect((view.addresses.$getByIndex('sg-main') as AddressView).city).toBe('LYON');
    const api = new ApiView(getApi_Intact());
    expect(writePath(api, '$>operations>[0]>[1]', 'head')).toBe(true);
    expect(api.operations.$at(0)?.$at(1)).toBe('head');
  });

  test('paths follow insertion, removal and re-insertion', () => {
    const view = new ApiView(getApi_Intact());
    const third = view.operations.$at(2) as ListView;
    expect(third.$src.docPath).toBe('$>operations>[2]');
    view.operations.$removeAt(0);
    expect(third.$src.docPath).toBe('$>operations>[1]');
    const first = view.operations.$at(0) as ListView;
    view.operations.$remove(first as never);
    expect(first.$src.detached).toBe(true);
    view.operations.$add(first as never, 0);
    expect(first.$src.docPath).toBe('$>operations>[0]');
    expect(third.$src.docPath).toBe('$>operations>[1]');
  });
});

test.describe('Index search (ported from core.test.ts)', () => {
  test('gets an address by index (object list)', () => {
    const view = new SocietyView(getSociety_SG());
    const main = view.addresses.$getByIndex('sg-main') as AddressView;
    expect(main.$src.docPath).toBe('$>addresses>(sg-main)');
  });

  test('gets an operation by index (tuple list)', () => {
    const view = new ApiView(getApi_Intact());
    const operation = view.operations.$getByIndex('car/{id}', 'get');
    expect(operation).toBeDefined();
    const tags = operation?.$at(2) as ListView<string>;
    expect(tags.$length).toBe(1);
    expect(tags.$at(0)).toBe('tag2');
  });

  test('$indexOfPath finds an item by selector', () => {
    const view = new SocietyView(getSociety_SG());
    expect(view.addresses.$indexOfPath('(sg-titre_haussman)')).toBe(2);
    expect(view.addresses.$indexOfPath('$>addresses>(sg-grc)')).toBe(3);
    expect(view.addresses.$indexOfPath('[1]')).toBe(1);
    expect(view.addresses.$indexOfPath('(unknown)')).toBe(-1);
  });
});
