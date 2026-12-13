import { expect, test } from '@playwright/test';
import type {
  AnyDef,
  ArrayDef,
  BooleanDef,
  DefOf,
  IPropertyHandler,
  IStringType,
  MapDef,
  NumberDef,
  ObjectDef,
  StringDef,
  TupleDef,
  TypeKey,
} from '@joe/core';
import { accepts, assertType, type Equals } from './type-assert.js';

type AddressData = { street: string; city: string };
type PersonData = {
  name: string;
  nickname?: string;
  age: number;
  tags: string[];
  address: AddressData;
  scores?: Record<string, number>;
};

const word: StringDef = { type: 'string', title: 'S_WORD', maxlength: 35 };
const int: NumberDef = { type: 'number', title: 'INT', default: () => 0 };

const AddressDef: ObjectDef<AddressData> = {
  type: 'object',
  title: 'Address',
  properties: { street: word, city: word },
  required: ['street', 'city'],
};

const PersonDef: ObjectDef<PersonData> = {
  type: 'object',
  title: 'Person',
  properties: {
    name: word,
    nickname: word,
    age: int,
    tags: { type: 'array', title: 'Tags', items: word },
    address: AddressDef,
    scores: { type: 'map', title: 'Scores', key: word, items: int },
  },
  required: ['name', 'age'],
  index: { id: 'name', sort: ['address>city', 'name'] },
};

test.describe('typedef.types', () => {
  test('checks object definitions against the data type', () => {
    accepts<ObjectDef<PersonData>>({
      ...PersonDef,
      // @ts-expect-error a number definition on a string property
      properties: { name: int },
    });
    accepts<ObjectDef<PersonData>>({
      ...PersonDef,
      // @ts-expect-error unknown property
      properties: { unknown: word },
    });
    accepts<ObjectDef<PersonData>>({
      ...PersonDef,
      // @ts-expect-error optional property listed as required
      required: ['nickname'],
    });
    accepts<ObjectDef<PersonData>>({
      ...PersonDef,
      // @ts-expect-error unknown index key (nested Joe paths use `>`)
      index: { id: 'unknown' },
    });
    expect(PersonDef.required).toEqual(['name', 'age']);
  });

  test('maps a property type to its definition', () => {
    assertType<Equals<DefOf<string | undefined>, StringDef>>();
    assertType<Equals<DefOf<boolean>, BooleanDef>>();
    assertType<Equals<DefOf<number[]>, ArrayDef<NumberDef>>>();
    assertType<Equals<DefOf<[string, number]>, TupleDef>>();
    assertType<Equals<DefOf<Record<string, number>>, MapDef<NumberDef>>>();
    expect(true).toBe(true);
  });

  test('typed definitions are AnyDef members, discriminated by type', () => {
    const defs: AnyDef[] = [word, int, AddressDef, PersonDef];
    const kinds = defs.map((def): TypeKey => {
      switch (def.type) {
        case 'string':
          return def.maxlength !== undefined ? 'string' : 'string';
        case 'number':
        case 'boolean':
        case 'array':
        case 'map':
        case 'xobject':
          return def.type;
        case 'object':
          return def.required.length >= 0 ? 'object' : 'object';
        default: {
          const exhaustive: never = def;
          return exhaustive;
        }
      }
    });
    expect(kinds).toEqual(['string', 'number', 'object', 'object']);
  });

  test('accepts runtime types where definitions are expected', () => {
    type Check = Equals<IStringType extends StringDef ? true : false, true>;
    assertType<Check>();
    expect(true).toBe(true);
  });

  test('IPropertyHandler carries the selector type of the handled value', () => {
    assertType<Equals<IPropertyHandler['selector'], void | undefined>>();
    assertType<Equals<IPropertyHandler<number>['selector'], number | undefined>>();
    assertType<Equals<IPropertyHandler<string>['selector'], string | undefined>>();
    expect(true).toBe(true);
  });

  test('accepts lazy property definitions and rules (plan-004 A3, A5)', () => {
    type Node = { name: string; parent?: Node };
    const NodeDef: ObjectDef<Node> = {
      type: 'object',
      title: 'Node',
      properties: { name: word, parent: () => NodeDef },
      required: ['name'],
      rules: { name: { rule: (n) => (n.name.length > 3 ? undefined : { short: true }) } },
    };
    accepts<ObjectDef<Node>>({
      ...NodeDef,
      // @ts-expect-error rules target the properties of the data type
      rules: { unknown: { rule: () => undefined } },
    });
    expect(NodeDef.required).toEqual(['name']);
  });
});
