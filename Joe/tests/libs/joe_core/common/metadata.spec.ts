import { expect, test } from '@playwright/test';
import {
  clearInfo,
  detachInfo,
  ensureInfo,
  getInfo,
  isPrepared,
  isView,
  isViewElement,
  linkInfo,
  propertyKindOf,
  ElementInfo,
  registerElementInfoFactory,
  releaseInfo,
  typeNameOf,
  type AnyDef,
} from '@joe/core';
import { fakeInfo, fakeType, type FakeInfo } from './fakes.js';

test.describe('metadata', () => {
  test.beforeEach(() => registerElementInfoFactory((obj, type) => fakeInfo(obj, type)));
  test.afterEach(() => registerElementInfoFactory());

  test('creates ElementInfo instances when no factory is registered (plan-004 T11)', () => {
    registerElementInfoFactory();
    expect(ensureInfo({}, fakeType('T'))).toBeInstanceOf(ElementInfo);
  });

  test('ensureInfo creates the info once', () => {
    const obj = {};
    const info = ensureInfo(obj, fakeType('T'));
    expect(ensureInfo(obj, fakeType('Other'))).toBe(info);
    expect(getInfo(obj)).toBe(info);
    expect(isPrepared(obj)).toBe(true);
    expect(isPrepared({})).toBe(false);
    expect(getInfo('not an object')).toBeUndefined();
  });

  test('prepares frozen objects without modifying them', () => {
    const obj = Object.freeze({ name: 'Doe' });
    ensureInfo(obj, fakeType('T'));
    expect(isPrepared(obj)).toBe(true);
    expect(Object.getOwnPropertySymbols(obj)).toEqual([]);
    expect(JSON.stringify({ ...obj })).toBe('{"name":"Doe"}');
  });

  test.describe('linkInfo', () => {
    test('shares the info of the source with the view', () => {
      const obj = {};
      const view = {};
      const info = linkInfo(obj, view, fakeType('T'));
      expect(getInfo(view)).toBe(info);
      expect(getInfo(obj)).toBe(info);
      expect(isView(view)).toBe(true);
      expect(isView(obj)).toBe(false);
    });

    test('reuses an existing info', () => {
      const obj = {};
      const info = ensureInfo(obj, fakeType('T'));
      expect(linkInfo(obj, {})).toBe(info);
    });

    test('creates the source from the type default value', () => {
      const view = {};
      const info = linkInfo(undefined, view, fakeType('T', { defaultValue: () => ({ a: 1 }) }));
      expect(info.obj).toEqual({ a: 1 });
    });

    test('requires a type when the source has no info', () => {
      expect(() => linkInfo({}, {})).toThrow(/no type/);
      expect(() => linkInfo(undefined, {})).toThrow(/undefined/);
    });
  });

  test('clearInfo removes the link', () => {
    const obj = {};
    ensureInfo(obj, fakeType('T'));
    clearInfo(obj);
    expect(isPrepared(obj)).toBe(false);
  });

  test('releaseInfo releases array items always and properties when recursive', () => {
    const child = {};
    const item = {};
    const root = { child, list: [item] };
    const infos = [root, child, item].map((o) => ensureInfo(o, fakeType('T')) as FakeInfo);

    releaseInfo(root);
    expect(infos.map((i) => i.released)).toEqual([1, 0, 0]);

    releaseInfo(root, true);
    expect(infos.map((i) => i.released)).toEqual([2, 1, 1]);

    releaseInfo([item]);
    expect(infos[2]?.released).toBe(2);
  });

  test('detachInfo unsets the parent', () => {
    const parentObj = {};
    const obj = {};
    const parent = fakeInfo(parentObj, fakeType('P'));
    registerElementInfoFactory((o, t) => fakeInfo(o, t, parent, 'child'));
    const info = ensureInfo(obj, fakeType('C'));
    expect(info.parent).toBe(parent);
    detachInfo(obj);
    expect(info.parent).toBeUndefined();
  });

  test('isViewElement checks $src', () => {
    expect(isViewElement({ $src: {} })).toBe(true);
    expect(isViewElement({})).toBe(false);
  });

  test('propertyKindOf narrows on the definition', () => {
    const str: AnyDef = { type: 'string', title: 'S' };
    const list: AnyDef = { type: 'array', title: 'L', items: str };
    const tuple: AnyDef = { type: 'array', title: 'T', items: [str, str] };
    const map: AnyDef = { type: 'map', title: 'M', items: str, key: str };
    const obj: AnyDef = { type: 'object', title: 'O', properties: {}, required: [] };
    expect([str, list, tuple, map, obj].map(propertyKindOf)).toEqual([
      'scalar',
      'list',
      'tuple',
      'map',
      'object',
    ]);
  });

  test('typeNameOf', () => {
    const obj = {};
    ensureInfo(obj, fakeType('Person'));
    expect(typeNameOf(obj)).toBe('Person');
    expect(typeNameOf([])).toBe('array');
    expect(typeNameOf({})).toBe('object');
  });
});
