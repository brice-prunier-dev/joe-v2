import { expect, test } from '@playwright/test';
/**
 * Edition of views, ported from `Joe-Old/joe-fx/test/edition.test.ts` (plan-005 V4, V5, V11, V20).
 */
import type { ListView } from '@joe/core';
import {
  AddressInfoDepView,
  AddressInfoRegView,
  AddressView,
  ApiView,
  getApi_Intact,
  getPerson_BP_1,
  getSociety_SG,
  PersonView,
  SocietyNameView,
  SocietyType,
  SocietyView,
} from './fixtures.js';

const NEW_ADDRESS = {
  oid: 'sg-testnew',
  kind: 'new',
  city: 'PARIS',
  num: 1,
  street: 'rue test',
  info: { departement: 'Paris' },
};

test.describe('Edition (ported)', () => {
  test('a new child is detached', () => {
    const sg = getSociety_SG();
    SocietyType.prepare(sg);
    const view = new SocietyView(sg);
    const address = view.addresses.$newChild<AddressView>();
    expect(address.$src.detached).toBe(true);
  });

  test('an added child of a list view is keyed by its index', () => {
    const view = new SocietyView(getSociety_SG());
    const address = view.addresses.$newChild<AddressView>();
    address.$assign(NEW_ADDRESS);
    view.addresses.$add(address);
    expect(address.$src.docPath).toBe('$>addresses>(sg-testnew)');
    expect(address.$src.detached).toBe(false);
  });

  test('Society SG restores its initial state after cancelEdit', () => {
    const view = new SocietyView(getSociety_SG());
    const main = view.addresses.$items.find((a) => a.oid === 'sg-main') as AddressView;
    const info = main.info as AddressInfoDepView;
    const original = info.departement;
    info.departement = 'bibi';
    const count = view.addresses.$length;
    view.addresses.$remove(main);
    const address = view.addresses.$newChild<AddressView>();
    address.$assign(NEW_ADDRESS);
    view.addresses.$add(address);
    expect(view.addresses.$length).toBe(count);

    view.$editor?.cancelEdit();

    expect(info.departement).toBe(original);
    expect(view.addresses.$length).toBe(count);
    expect(view.addresses.$items).toContain(main);
    expect(main.$src.docPath).toBe('$>addresses>(sg-main)');
    expect(address.$src.detached).toBe(true);
    expect(view.$isEditing).toBe(false);
  });

  test('Person BP restores its initial state after cancelEdit', () => {
    const view = new PersonView(getPerson_BP_1());
    const main = view.addresses.$get('main') as AddressView;
    const info = main.info as AddressInfoRegView;
    const original = info.region;
    info.region = 'bibi';
    const count = view.addresses.$length;
    view.addresses.$set('main', undefined);
    const address = view.addresses.$newChild<AddressView>();
    address.$assign({ ...NEW_ADDRESS, kind: 'loc' });
    view.addresses.$set('loc', address);
    expect(view.addresses.$length).toBe(count);

    view.$editor?.cancelEdit();

    expect(info.region).toBe(original);
    expect(view.addresses.$length).toBe(count);
    expect(view.addresses.$keys()).toEqual(['main', 'pro']);
    expect(view.addresses.$get('main')).toBe(main);
  });

  test('API adds an operation (tuple list), cancel removes it', () => {
    const api = getApi_Intact();
    const view = new ApiView(api);
    const operation = view.operations.$newChild<ListView<string | ListView<string>>>();
    operation.$replace(0, 'car/{id}');
    operation.$replace(1, 'put');
    (operation.$at(2) as ListView<string>).$add('tag2');
    view.operations.$add(operation as never);

    expect(view.operations.$length).toBe(api.operations.length + 1);
    expect(view.operations.$at(5)?.$json()).toEqual(['car/{id}', 'put', ['tag2']]);
    view.$editor?.cancelEdit();

    expect(view.operations.$length).toBe(api.operations.length);
  });

  test('assign gives the same view as the constructor (object)', () => {
    const view1 = new SocietyView(getSociety_SG());
    const view2 = new SocietyView().$assign(getSociety_SG());

    expect(view1.addresses.$length).toBe(view2.addresses.$length);
    expect(view1.name.common).toBe(view2.name.common);
    const main1 = view1.addresses.$getByIndex('sg-main') as AddressView;
    const main2 = view2.addresses.$getByIndex('sg-main') as AddressView;
    expect(main1.$src.docPath).toBe(main2.$src.docPath);
    expect(main1.street).toBe(main2.street);
  });

  test('assign gives the same view as the constructor (map)', () => {
    const view1 = new PersonView(getPerson_BP_1());
    const view2 = new PersonView().$assign(getPerson_BP_1());

    expect(view1.addresses.$length).toBe(view2.addresses.$length);
    expect(view1.name.last).toBe(view2.name.last);
    const main1 = view1.addresses.$get('main') as AddressView;
    const main2 = view2.addresses.$get('main') as AddressView;
    expect(main1.$src.docPath).toBe(main2.$src.docPath);
    expect(main1.street).toBe(main2.street);
    expect(view2.$json()).toEqual(view1.$json());
  });

  test('refresh replaces the data', () => {
    const sg2 = getSociety_SG();
    sg2.name.legal = 'SG Modified';
    sg2.addresses.splice(0, 1);
    const view = new SocietyView(getSociety_SG());
    const old = view.name.legal;

    view.$refresh(sg2);

    expect(view.name.legal).not.toBe(old);
    expect(view.name.legal).toBe('SG Modified');
    expect(view.addresses.$length).toBe(sg2.addresses.length);
    expect(view.$src.obj).toBe(sg2);
  });

  test('assign restores a removed item at the same index', () => {
    const view = new SocietyView(getSociety_SG());
    const item = view.addresses.$getByIndex('sg-main_it') as AddressView;
    const index1 = view.addresses.$items.indexOf(item);
    view.addresses.$remove(item);
    view.$assign({
      addresses: [
        {
          oid: 'sg-main_it',
          kind: 'main_it',
          city: 'FONTENAY SOUS BOIS - 2',
          num: 10,
          street: 'av du val de fontenay - 2',
          info: { region: 'test' },
        },
      ],
    });
    const restored = view.addresses.$getByIndex('sg-main_it') as AddressView;
    expect(view.addresses.$items.indexOf(restored)).toBe(index1);
  });
});

test.describe('Edition (object views)', () => {
  test('reads through until edited, then writes the source on endEdit', () => {
    const sg = getSociety_SG();
    const view = new SocietyView(sg);
    view.name.legal = 'SG SA';
    expect(sg.name.legal).toBe('Société Générale');
    expect(view.name.legal).toBe('SG SA');
    expect(view.$isEditing).toBe(true);
    expect(view.name.$editor?.isDirty('legal')).toBe(true);

    view.$endEdit();

    expect(sg.name.legal).toBe('SG SA');
    expect(view.$isEditing).toBe(false);
    expect(view.name.$isEditing).toBe(false);
  });

  test('rolls back a property', () => {
    const sg = getSociety_SG();
    const view = new SocietyView(sg);
    view.oid = 'other';
    view.oid = 'sg';
    expect(view.$editor?.isDirty()).toBe(false);
    view.oid = 'other';
    view.$editor?.cancelEdit();
    expect(view.oid).toBe('sg');
    expect(sg.oid).toBe('sg');
  });

  test('commits an assigned child view that is still editing (B1)', () => {
    const sg = getSociety_SG();
    const view = new SocietyView(sg);
    const name = view.$newChild<SocietyNameView>('name');
    view.name = name;
    name.common = 'NEW';
    name.legal = 'New legal';

    view.$endEdit();

    expect(sg.name).toEqual({ common: 'NEW', legal: 'New legal' });
    expect(view.name.$src.docPath).toBe('$>name');
  });

  test('assigns JSON to an element property as a view', () => {
    const sg = getSociety_SG();
    const view = new SocietyView(sg);
    view.name = { common: 'X', legal: 'Y' } as unknown as SocietyNameView;
    expect(view.name).toBeInstanceOf(SocietyNameView);
    expect(view.name.$src.docPath).toBe('$>name');
    expect(view.name.legal).toBe('Y');
    view.$endEdit();
    expect(sg.name).toEqual({ common: 'X', legal: 'Y' });
  });

  test('calls $propertyChanged after a write (V15)', () => {
    const view = new SocietyView(getSociety_SG());
    const main = view.addresses.$getByIndex('sg-main') as AddressView;
    main.city = 'LYON';
    main.num = 3;
    expect(main.changed).toEqual(['city', 'num']);
  });

  test('$clone builds an independent view of the current state (B17)', () => {
    const view = new SocietyView(getSociety_SG());
    view.name.legal = 'Changed';
    const copy = view.$clone() as unknown as SocietyView;
    expect(copy).toBeInstanceOf(SocietyView);
    expect(copy.name.legal).toBe('Changed');
    expect(copy.$src.obj).not.toBe(view.$src.obj);
    copy.name.legal = 'Copy';
    expect(view.name.legal).toBe('Changed');
  });

  test('reads an absent required element as a default view (V9)', () => {
    const sg: Partial<ReturnType<typeof getSociety_SG>> = getSociety_SG();
    delete sg.name;
    const view = new SocietyView(sg);
    expect(view.name).toBeInstanceOf(SocietyNameView);
    expect(view.name.$src.docPath).toBe('$>name');
  });

  test('a local endEdit commits only the branch', () => {
    const sg = getSociety_SG();
    const view = new SocietyView(sg);
    view.oid = 'other';
    view.name.common = 'SG2';
    view.name.$endEdit(true);
    expect(sg.name.common).toBe('SG2');
    expect(sg.oid).toBe('sg');
    expect(view.$isEditing).toBe(true);
  });
});
