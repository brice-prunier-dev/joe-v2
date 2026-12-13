import { expect, test } from '@playwright/test';
import {
  ensureInfo,
  hasPath,
  matchesIndexObject,
  readPath,
  registerElementInfoFactory,
  writePath,
  type IndexValue,
} from '@joe/core';
import { fakeInfo, fakeType, type FakeInfo } from './fakes.js';

type Address = { kind: string; city: string; info?: { zip: string } };
type Society = { name: { legal: string }; addresses: Address[] };

function society(): Society {
  return {
    name: { legal: 'SG' },
    addresses: [
      { kind: 'main', city: 'Paris', info: { zip: '75009' } },
      { kind: 'branch', city: 'Lyon' },
    ],
  };
}

/** Prepare the society: each address gets an info whose type indexes on `kind`. */
function prepare(sg: Society) {
  const addressType = fakeType('Address', {
    buildIndexObjFromSelectorValue: (value: IndexValue) => ({ kind: value }),
  });
  const root = fakeInfo(sg, fakeType('Society'));
  const infos = new Map<object, FakeInfo>([[sg, root]]);
  for (const address of sg.addresses) {
    infos.set(address, fakeInfo(address, addressType, root, `addresses>(${address.kind})`));
  }
  registerElementInfoFactory((obj, type) => infos.get(obj) ?? fakeInfo(obj, type));
  for (const obj of infos.keys()) {
    ensureInfo(obj, fakeType('unused'));
  }
}

// `society()` users register a fake factory: restore it, the spec files of a worker share the modules.
test.afterEach(() => registerElementInfoFactory());

test.describe('readPath', () => {
  test('reads properties and positions on plain JSON', () => {
    const sg = society();
    expect(readPath(sg, '$>name>legal')).toBe('SG');
    expect(readPath(sg, 'name>legal')).toBe('SG');
    expect(readPath(sg, '.>addresses>[1]>city')).toBe('Lyon');
    expect(readPath(sg, '$>addresses>[5]>city')).toBeUndefined();
    expect(readPath(sg, '')).toBeUndefined();
    expect(readPath(undefined, '$')).toBeUndefined();
  });

  test('reads with an index object selector', () => {
    expect(readPath(society(), '$>addresses>{kind: main}>city')).toBe('Paris');
    expect(readPath(society(), '$>addresses>{kind: none}>city')).toBeUndefined();
  });

  test('reads with an index selector on prepared items', () => {
    const sg = society();
    prepare(sg);
    expect(readPath(sg, '$>addresses>(branch)>city')).toBe('Lyon');
  });

  test('requires prepared items for an index selector', () => {
    expect(() => readPath(society(), '$>addresses>(main)')).toThrow(/prepared/);
  });

  test('navigates to the root and the parent of a prepared element', () => {
    const sg = society();
    prepare(sg);
    const lyon = sg.addresses[1];
    expect(readPath(lyon, '$>name>legal')).toBe('SG');
    expect(readPath(lyon, '..>name>legal')).toBe('SG');
    expect(readPath(lyon, '.>city')).toBe('Lyon');
    expect(() => readPath({}, '..>x')).toThrow(/prepared/);
  });

  test('skipLast reads a parent of the target', () => {
    const sg = society();
    expect(readPath(sg, '$>name>legal', { skipLast: 1 })).toBe(sg.name);
  });

  test('navigates views with $root, $parent and $get', () => {
    const root = {
      $src: {},
      title: 'root',
      $root: () => root,
      $parent: () => root,
    };
    const map = {
      $src: {},
      $get: (key: string) => (key === 'k' ? { value: 42 } : undefined),
      $root: () => root,
      $parent: () => root,
    };
    expect(readPath(map, '$>title')).toBe('root');
    expect(readPath(map, '..>title')).toBe('root');
    expect(readPath(map, '.>k>value')).toBe(42);
  });
});

test.describe('writePath', () => {
  test('writes a property, with its key (B9)', () => {
    const sg = society();
    expect(writePath(sg, '$>addresses>{kind: main}>city', 'Marseille')).toBe(true);
    expect(sg.addresses[0]?.city).toBe('Marseille');
    expect(writePath(sg, '$>addresses>{kind: main}>info>zip', '13001')).toBe(true);
    expect(sg.addresses[0]?.info?.zip).toBe('13001');
  });

  test('writes through an index selector and replaces an item (B10)', () => {
    const sg = society();
    prepare(sg);
    expect(writePath(sg, '$>addresses>(branch)>city', 'Lille')).toBe(true);
    expect(sg.addresses[1]?.city).toBe('Lille');

    const replacement: Address = { kind: 'branch', city: 'Nice' };
    expect(writePath(sg, '$>addresses>(branch)', replacement)).toBe(true);
    expect(sg.addresses[1]).toBe(replacement);
  });

  test('writes a position', () => {
    const sg = society();
    expect(writePath(sg, '$>addresses>[0]>kind', 'hq')).toBe(true);
    expect(sg.addresses[0]?.kind).toBe('hq');
  });

  test('writes map views through $set', () => {
    const entries: Record<string, unknown> = {};
    const map = {
      $src: {},
      $set: (key: string, value: unknown) => {
        entries[key] = value;
        return map;
      },
    };
    expect(writePath(map, '.>k', 1)).toBe(true);
    expect(entries).toEqual({ k: 1 });
  });

  test('returns false when the parent or the item does not exist', () => {
    const sg = society();
    expect(writePath(sg, '$>missing>city', 'x')).toBe(false);
    expect(writePath(sg, '$>addresses>{kind: none}', {})).toBe(false);
  });

  test('refuses a non writable last selector', () => {
    expect(() => writePath(society(), '$>name>..', 'x')).toThrow(/cannot write/);
  });
});

test.describe('matchesIndexObject (B13)', () => {
  test('requires every entry to match', () => {
    const address = { kind: 'main', city: 'Paris' };
    expect(matchesIndexObject(address, { kind: 'main', city: 'Paris' })).toBe(true);
    expect(matchesIndexObject(address, { kind: 'main', missing: 'x' })).toBe(false);
    expect(matchesIndexObject(address, { missing: 'x', kind: 'main' })).toBe(false);
    expect(matchesIndexObject(address, {})).toBe(false);
  });

  test('reads path keys and getter properties', () => {
    class View {
      get kind() {
        return 'main';
      }
      info = { zip: '75009' };
    }
    expect(matchesIndexObject(new View(), { kind: 'main', '.>info>zip': '75009' })).toBe(true);
  });

  test('hasPath compares the path of a prepared element', () => {
    const sg = society();
    prepare(sg);
    expect(hasPath(sg.addresses[0], '$>addresses>(main)')).toBe(true);
    expect(hasPath(sg.addresses[0], '$>addresses>(branch)')).toBe(false);
    expect(hasPath({}, '$')).toBe(false);
  });
});
