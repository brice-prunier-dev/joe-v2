import { expect, test } from '@playwright/test';
/**
 * Change sets, ported from `Joe-Old/joe-fx/test/changeset.test.ts` (plan-005 V12, B5-B8).
 */
import { createView, MapType, type ChangeSet, type MapView } from '@joe/core';
import {
  AddressInfoDepView,
  AddressView,
  ApiView,
  getApi_Intact,
  getPerson_BP_1,
  getSociety_SG,
  INT_TYPE,
  PersonView,
  SocietyType,
  SocietyView,
  STR_TOKEN,
} from './fixtures.js';

function changesOf(view: { $editor?: { writeChangeSet(c: ChangeSet): void } }): ChangeSet {
  const changes: ChangeSet = [];
  view.$editor?.writeChangeSet(changes);
  return changes;
}

test.describe('Change sets (ported)', () => {
  test('reads the change set after a view update', () => {
    const view = new SocietyView(getSociety_SG());
    const main = view.addresses.$getByIndex('sg-main') as AddressView;
    (main.info as AddressInfoDepView).departement = 'bibi';
    expect(view.$isEditing).toBe(true);

    const changes = changesOf(view);

    expect(changes).toEqual([
      { op: 'upd', path: '$>addresses>(sg-main)>info', selector: '*', typeName: 'AddressInfoDep', value: { departement: 'bibi' } },
    ]);
  });

  test('reads the change set after a view creation', () => {
    const bp = getPerson_BP_1();
    const view = new PersonView();
    view.$assign(bp);

    expect(view.oid).toBe(bp.oid);
    expect(view.name.first).toBe(bp.name.first);
    expect(view.name.last).toBe(bp.name.last);
    expect(view.addresses.$keys().length).toBe(Object.keys(bp.addresses).length);

    const changes = changesOf(view);
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ op: 'new', path: '$', typeName: 'person_type' });
  });

  test('re-applies a change set with updates and a deletion', () => {
    const view = new SocietyView(getSociety_SG());
    const main = view.addresses.$getByIndex('sg-main') as AddressView;
    (main.info as AddressInfoDepView).departement = 'bibi';
    main.street = 'tutu';
    view.addresses.$removeAt(3);

    const changes = changesOf(view);

    expect(changes).toHaveLength(3);
    const info = changes.find((c) => c.path === '$>addresses>(sg-main)>info');
    expect(info?.op).toBe('upd');
    expect(info?.value).toEqual({ departement: 'bibi' });
    const address = changes.find((c) => c.path === '$>addresses>(sg-main)');
    expect(address?.op).toBe('upd');
    expect(address?.value).toEqual({ street: 'tutu' });
    const deleted = changes.find((c) => c.op === 'del');
    expect(deleted).toMatchObject({ path: '$>addresses', selector: '(sg-grc)' });
    expect(deleted?.value).toMatchObject({ oid: 'sg-grc' }); // B5: the JSON, not the function

    const sg2 = getSociety_SG();
    SocietyType.prepare(sg2);
    const view2 = new SocietyView(sg2);
    view2.$edit().applyChangeSet(changes);

    expect(view2.addresses.$length).toBe(3);
    const main2 = view2.addresses.$getByIndex('sg-main') as AddressView;
    expect((main2.info as AddressInfoDepView).departement).toBe('bibi');
    expect(view2.$json()).toEqual(view.$json());
  });

  test('re-applies a change set after a creation', () => {
    const bp = getPerson_BP_1();
    const view = new PersonView();
    view.$assign(bp);
    const changes = changesOf(view);

    const view2 = new PersonView();
    view2.$edit().applyChangeSet(changes);

    expect(view2.oid).toBe(view.oid);
    expect(view2.name.first).toBe(view.name.first);
    expect(view2.name.last).toBe(view.name.last);
    expect(view2.addresses.$keys().length).toBe(Object.keys(bp.addresses).length);
  });
});

test.describe('Change sets: round trip (V12)', () => {
  function roundTrip<V extends { $json(): unknown; $editor?: { writeChangeSet(c: ChangeSet): void } }>(
    create: () => V,
    edit: (view: V) => void,
  ): void {
    const view = create();
    edit(view);
    const changes = changesOf(view);
    const other = create() as V & { $edit(): { applyChangeSet(c: ChangeSet): void } };
    other.$edit().applyChangeSet(changes);
    expect(other.$json()).toEqual(view.$json());
  }

  test('list: insertion, deletion and nested change', () => {
    roundTrip(
      () => new SocietyView(getSociety_SG()),
      (view) => {
        const address = view.addresses.$newChild<AddressView>({
          oid: 'sg-a', kind: 'a', city: 'LYON', num: 1, street: 'rue a', info: { region: 'R' },
        });
        view.addresses.$add(address);
        view.addresses.$remove(view.addresses.$getByIndex('sg-main_it') as AddressView);
        (view.addresses.$getByIndex('sg-grc') as AddressView).num = 7;
      },
    );
  });

  test('list of tuples: positional changes are written as one update', () => {
    roundTrip(
      () => new ApiView(getApi_Intact()),
      (view) => {
        view.operations.$removeAt(1);
        const operation = view.operations.$at(0);
        operation?.$replace(1, 'head');
      },
    );
  });

  test('object: element property removed and added (B7, B8)', () => {
    roundTrip(
      () => new SocietyView(getSociety_SG()),
      (view) => {
        const main = view.addresses.$getByIndex('sg-main') as AddressView;
        main.info = { region: 'Nord' } as never;
      },
    );
  });

  test('map of objects: deletion, insertion, replacement and nested change (B6, B8)', () => {
    roundTrip(
      () => new PersonView(getPerson_BP_1()),
      (view) => {
        view.addresses.$delete('pro');
        view.addresses.$set('loc', { oid: 'bp-loc', kind: 'loc', city: 'Lille', num: 1, street: 'rue x', info: { region: 'N' } } as never);
        (view.addresses.$get('main') as AddressView).city = 'Lyon';
      },
    );
  });

  test('map of scalars, with falsy values', () => {
    const Scores = new MapType<number>({ type: 'map', title: 'Scores', key: STR_TOKEN, items: INT_TYPE });
    const create = (): MapView<number> => createView<MapView<number>>(Scores, { aa: 1, bb: 0, cc: 3 });
    roundTrip(create, (view) => {
      view.$set('aa', 0);
      view.$delete('cc');
      view.$set('dd', 4);
    });
    const view = create();
    view.$set('bb', 0);
    expect(view.$isEditing).toBe(false);
  });
});
