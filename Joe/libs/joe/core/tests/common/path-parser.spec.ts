import { expect, test } from '@playwright/test';
import {
  decodeIndexObject,
  decodeIndexValue,
  decodeScalarSelector,
  encodeIndexValue,
  formatPath,
  indexSelector,
  joinPath,
  normalizePath,
  parsePath,
  parsePositionSelector,
  pathFromParent,
  positionSelector,
  splitPath,
} from '@joe/core';

test.describe('splitPath', () => {
  // Ported from Joe-Old path.test.ts
  test('"$>accounts>(tran_c, meteor, $>environments>(prod))" has 3 parts', () => {
    expect(splitPath('$>accounts>(tran_c, meteor, $>environments>(prod))')).toEqual([
      '$',
      'accounts',
      '(tran_c, meteor, $>environments>(prod))',
    ]);
  });

  test('"$>accounts>(tyty, tutu)>(tran_c, meteor, $>environments>(prod))>test" has 5 parts', () => {
    expect(splitPath('$>accounts>(tyty, tutu)>(tran_c, meteor, $>environments>(prod))>test')).toHaveLength(5);
  });

  test('"$>accounts>(tyty, tutu)>(tran_c, meteor, $>environments>(prod)>ty(ui))>test" has 5 parts', () => {
    expect(
      splitPath('$>accounts>(tyty, tutu)>(tran_c, meteor, $>environments>(prod)>ty(ui))>test'),
    ).toHaveLength(5);
  });

  test('keeps deeply nested selectors whole (B11)', () => {
    expect(splitPath('$>a>(x, $>b>(y, $>c>(z)))>d')).toEqual(['$', 'a', '(x, $>b>(y, $>c>(z)))', 'd']);
    expect(splitPath('$>a>{key: $>b}>c')).toEqual(['$', 'a', '{key: $>b}', 'c']);
    expect(splitPath('')).toEqual([]);
  });
});

test.describe('selector values', () => {
  test('decodes "#12, tyty, ##1.23" as [12, "tyty", 1.23] (ported from Joe-Old core.test.ts)', () => {
    expect(decodeIndexValue('#12, tyty, ##1.23')).toEqual([12, 'tyty', 1.23]);
  });

  test('decodes scalars and single values', () => {
    expect(decodeScalarSelector('Xxx')).toBe('Xxx');
    expect(decodeScalarSelector('#12')).toBe(12);
    expect(decodeScalarSelector('##1.5')).toBe(1.5);
    expect(decodeIndexValue('(main)')).toBe('main');
    expect(decodeIndexValue('(tran_c, $>env>(prod, #1))')).toEqual(['tran_c', '$>env>(prod, #1)']);
  });

  test('encodes index values', () => {
    expect(encodeIndexValue('Xxx')).toBe('Xxx');
    expect(encodeIndexValue(12)).toBe('#12');
    expect(encodeIndexValue(['Xxx', 1.23])).toBe('Xxx,##1.23');
  });

  test('decodes index objects', () => {
    expect(decodeIndexObject('{kind: main, rank: #1}')).toEqual({ kind: 'main', rank: 1 });
    expect(decodeIndexObject('{}')).toEqual({});
    expect(() => decodeIndexObject('{kind}')).toThrow(/key: value/);
  });

  test('builds index and position selectors', () => {
    expect(indexSelector('main')).toBe('(main)');
    expect(indexSelector('(main)')).toBe('(main)');
    expect(indexSelector(12)).toBe('(#12)');
    expect(indexSelector(['Xxx', 5])).toBe('(Xxx,#5)');
    expect(indexSelector({ p1: 'Xxx', p2: 5 })).toBe('(Xxx,#5)');
    expect(indexSelector('')).toBe('');
    expect(positionSelector(3)).toBe('[3]');
    expect(positionSelector('[3]')).toBe('[3]');
    expect(parsePositionSelector('[3]')).toBe(3);
  });
});

test.describe('parsePath / formatPath', () => {
  test('parses every selector kind', () => {
    expect(parsePath('$>addresses>(sg-main)>[2]>{kind: main}>..>.>city')).toEqual([
      { kind: 'root' },
      { kind: 'property', name: 'addresses' },
      { kind: 'indexValues', value: 'sg-main' },
      { kind: 'position', index: 2 },
      { kind: 'indexObject', match: { kind: 'main' } },
      { kind: 'parent' },
      { kind: 'local' },
      { kind: 'property', name: 'city' },
    ]);
  });

  for (const path of [
    '$>addresses>(sg-main)>city',
    '.>list>[0]>(Xxx,#12,##1.5)',
    '..>items>{kind: main, rank: #1}>name',
  ]) {
    test(`round-trips the canonical path ${path}`, () => {
      expect(formatPath(parsePath(path))).toBe(path);
    });
  }

  test('formats a non-canonical path in canonical form', () => {
    expect(formatPath(parsePath('$>a>( Xxx , #12 )'))).toBe('$>a>(Xxx,#12)');
  });
});

test.describe('path helpers', () => {
  test('normalizePath', () => {
    expect(normalizePath('name')).toBe('.>name');
    expect(normalizePath('>name')).toBe('.>name');
    expect(normalizePath('$>name')).toBe('$>name');
    expect(normalizePath('..>name')).toBe('..>name');
  });

  test('pathFromParent', () => {
    expect(pathFromParent('$>addresses>(main)')).toBe('(main)');
    expect(pathFromParent('$')).toBe('');
  });

  test('joinPath', () => {
    expect(joinPath('$>addresses', '(main)')).toBe('$>addresses>(main)');
    expect(joinPath('$>addresses', 'addresses')).toBe('$>addresses');
    expect(joinPath('$>abc', 'c')).toBe('$>abc>c');
    expect(joinPath('$')).toBe('$');
    expect(joinPath('', 'a')).toBe('a');
    expect(joinPath('')).toBe('.');
  });
});
