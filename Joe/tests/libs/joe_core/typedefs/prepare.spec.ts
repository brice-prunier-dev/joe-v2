import { expect, test } from '@playwright/test';
import {
  ElementInfo,
  getInfo,
  isPrepared,
  linkInfo,
  MapType,
  ObjectType,
  propagateToParents,
  readPath,
  REQUIRED_ERROR,
  TupleType,
  UnionObjectType,
  ValidationState,
  ValidationSummary,
  type IViewElement,
} from '@joe/core';
import {
  AddressInfoDepType,
  AddressInfoRegType,
  AddressType,
  getSociety_SG,
  INT_TYPE,
  SocietyType,
  STR_TYPE,
  XAddressInfoType,
} from './fixtures.js';

test.describe('prepare (ported from Joe-Old path.test.ts, on JSON)', () => {
  test('links every element of a society to its type, parent and path', () => {
    const sg = getSociety_SG();
    SocietyType.prepare(sg);
    const main = sg.addresses[0]!;

    expect(getInfo(sg)).toBeInstanceOf(ElementInfo);
    expect(getInfo(sg)?.isRoot).toBe(true);
    expect(getInfo(sg)?.docPath).toBe('$');
    expect(getInfo(sg.name)?.docPath).toBe('$>name');
    expect(getInfo(sg.addresses)?.docPath).toBe('$>addresses');
    expect(getInfo(main)?.docPath).toBe('$>addresses>(sg-main)');
    expect(getInfo(main)?.path).toBe('(sg-main)');
    expect(getInfo(main.info)?.docPath).toBe('$>addresses>(sg-main)>info');
    expect(getInfo(main.info)?.type).toBe(AddressInfoDepType);
    expect(getInfo(sg.addresses[1]!.info)?.type).toBe(AddressInfoRegType);
    expect(getInfo(main)?.root().obj).toBe(sg);
    expect(getInfo(main)?.attached).toBe(true);
    expect(getInfo(main)?.parentRelativePathInfo()).toEqual(['$>addresses', '(sg-main)']);
  });

  test('readPath resolves the prepared paths', () => {
    const sg = getSociety_SG();
    SocietyType.prepare(sg);
    expect(readPath(sg, '$>addresses>(sg-grc)>city')).toBe('PARIS');
    expect(readPath(sg, '$>addresses>{kind: main_it}>num')).toBe(5);
    expect(readPath(sg.addresses[2], '..>(sg-main)>num')).toBe(17);
    expect(readPath(sg.addresses[2]!.info, '$>oid')).toBe('sg');
  });

  test('positional paths for tuples, maps and items without index value', () => {
    const Doc = new ObjectType<{ point: [number, { a: string }]; map: Record<string, { a: string }>; rows: { a: string }[] }>({
      type: 'object',
      title: 'Doc',
      properties: {
        point: new TupleType({
          type: 'array',
          title: 'Point',
          items: [INT_TYPE, { type: 'object', title: 'A', properties: { a: STR_TYPE }, required: ['a'] }],
        }),
        map: new MapType({ type: 'map', title: 'M', key: STR_TYPE, items: { type: 'object', title: 'A', properties: { a: STR_TYPE }, required: ['a'] } }),
        rows: { type: 'array', title: 'Rows', items: { type: 'object', title: 'A', properties: { a: STR_TYPE }, required: ['a'] } },
      },
      required: ['point', 'map', 'rows'],
    });
    const doc = { point: [1, { a: 'x' }] as [number, { a: string }], map: { k: { a: 'y' } }, rows: [{ a: 'z' }] };
    Doc.prepare(doc);
    expect(getInfo(doc.point[1])?.docPath).toBe('$>point>[1]');
    expect(getInfo(doc.map['k'])?.docPath).toBe('$>map>k');
    expect(getInfo(doc.rows[0])?.docPath).toBe('$>rows>[0]');
    expect(getInfo(doc.map)?.kind).toBe('map');
  });

  test('re-prepares a detached element under its new parent', () => {
    const sg = getSociety_SG();
    SocietyType.prepare(sg);
    const name = sg.name;
    getInfo(sg)?.write('name', { common: 'New', legal: 'New' });
    expect(getInfo(name)?.detached).toBe(true);
    expect(getInfo(name)?.attached).toBe(false);

    const other = getSociety_SG();
    SocietyType.prepare(other);
    SocietyType.allProperties.name.prepare(name, other, 'name');
    expect(getInfo(name)?.root().obj).toBe(other);
  });

  test('requires a prepared parent, ignores non elements', () => {
    expect(() => AddressType.prepare({ oid: 'x' }, {}, 'child')).toThrow(/prepared first/);
    expect(() => SocietyType.prepare('text')).not.toThrow();
    expect(isPrepared('text')).toBe(false);
  });

  test('unprepare releases the whole tree', () => {
    const sg = getSociety_SG();
    SocietyType.prepare(sg);
    const info = getInfo(sg.addresses[0]!.info);
    SocietyType.unprepare(sg);
    expect(isPrepared(sg)).toBe(false);
    expect(isPrepared(sg.addresses)).toBe(false);
    expect(isPrepared(sg.addresses[0])).toBe(false);
    expect(isPrepared(sg.addresses[0]!.info)).toBe(false);
    expect(info?.obj).toBeUndefined();
  });

  test('defaultValue does not prepare (T12)', () => {
    expect(isPrepared(SocietyType.defaultValue())).toBe(false);
  });
});

test.describe('ElementInfo (T11)', () => {
  test('writes properties: detaches the replaced value, deletes blank map entries', () => {
    const map: Record<string, unknown> = { a: { a: 'x' } };
    const M = new MapType({ type: 'map', title: 'M', key: STR_TYPE, items: { type: 'object', title: 'A', properties: { a: STR_TYPE }, required: ['a'] } });
    M.prepare(map);
    const child = map['a'];
    getInfo(map)?.write('a', undefined);
    expect('a' in map).toBe(false);
    expect(getInfo(child)?.detached).toBe(true);
  });

  test('keyIndex, viewmodel and release', () => {
    const info = new ElementInfo({}, AddressType);
    expect(info.detached).toBe(true);
    info.setPath('$');
    expect(info.keyIndex('k')).toBe('$>[k]');
    const vm = { modelS: () => ({ value: 1 }), notifyChanges: () => undefined };
    info.viewmodel = vm;
    info.viewmodel = { ...vm };
    expect(info.viewmodel).toBe(vm);
    info.viewmodel = undefined;
    expect(info.viewmodel).toBeUndefined();
    info.release();
    expect(() => info.write('a', 1)).toThrow(/released/);
  });

  test('linkInfo retypes the info of a view built on another object type', () => {
    const obj = { region: 'IDF' };
    AddressInfoDepType.prepare(obj);
    const info = linkInfo(obj, {}, AddressInfoRegType);
    expect(info.type).toBe(AddressInfoRegType);
    expect(new ElementInfo({ region: 'x' }, XAddressInfoType).type).toBe(AddressInfoRegType);
  });
});

test.describe('UnionObjectType (T19)', () => {
  test('resolves the variant, delegates validation, keeps the scope (B15)', () => {
    expect(XAddressInfoType.resolve({ region: 'IDF' })).toBe(AddressInfoRegType);
    expect(XAddressInfoType.validate({ region: '' }).errors).toEqual({ region: REQUIRED_ERROR });
    expect(XAddressInfoType.validate({ departement: 'Paris' }, 'enforceState').isValid()).toBe(true);
    expect(XAddressInfoType.validate(undefined).isValid()).toBe(true);
  });

  test('reports _badtype when no variant matches (B16)', () => {
    const Strict = new UnionObjectType({
      type: 'xobject',
      title: 'Strict',
      oneOf: [AddressInfoRegType],
      resolve: () => AddressInfoDepType as never,
    });
    expect(Strict.validate({ x: 1 }).errors).toEqual({ _: { _badtype: { typedef: 'Strict' } } });
    expect(() => Strict.resolve({})).toThrow(/does not resolve/);
  });

  test('default value by variant, index and view constructor', () => {
    expect(XAddressInfoType.defaultValue()).toEqual({});
    expect(XAddressInfoType.defaultValue('AddressInfoDep')).toEqual({});
    expect(() => XAddressInfoType.defaultValue('Unknown')).toThrow(/unknown variant/);
    expect(XAddressInfoType.withIndex).toBe(false);
    expect(XAddressInfoType.getIndexPath({ region: 'x' }, 1)).toBe('[1]');
    expect(XAddressInfoType.isNew({ region: 'x' })).toBe(false);
    expect(() => XAddressInfoType.viewctor({ region: 'x' })).toThrow(/no view/);
    const summary = XAddressInfoType.fillValidationSummary({ departement: REQUIRED_ERROR }, new ValidationSummary(), '$>info');
    expect(summary.messages).toEqual([expect.objectContaining({ path: '$>info', qualifier: 'departement' })]);
  });
});

test.describe('propagateToParents (T18)', () => {
  test('writes the child errors on every ancestor, which publish them', () => {
    const root = fakeView('$');
    const list = fakeView('addresses', root);
    const item = fakeView('(main)', list);
    item.$validation.setItemErrors('city', REQUIRED_ERROR);
    const before = root.$validation.errorsS();

    propagateToParents(item);

    expect(list.$validation.errors).toEqual({ '(main)': { city: REQUIRED_ERROR } });
    expect(root.$validation.errors).toEqual({ addresses: { '(main)': { city: REQUIRED_ERROR } } });
    expect(root.$validation.errorsS()).not.toBe(before);
  });
});

function fakeView(path: string, parent?: IViewElement): IViewElement {
  const view = {
    $src: { path },
    $validation: new ValidationState(),
    $isRoot: () => parent === undefined,
    $parent: () => parent ?? view,
  };
  return view as unknown as IViewElement;
}
