/**
 * View fixtures ported from `Joe-Old/joe-fx/test/_type-*.ts` and `_factories.ts`, on top of the
 * type fixtures of `tests/typedefs/fixtures.ts`.
 */
import {
  ArrayType,
  defineView,
  ListView,
  MapView,
  ObjectView,
  TupleType,
  type IViewElement,
  type ObjectDef,
} from '@joe/core';
import { ObjectType } from '@joe/core';
import {
  AddressInfoDepType,
  AddressInfoRegType,
  AddressMapType,
  AddressType,
  SocietyNameType,
  SocietyType,
  STR_TOKEN,
  STR_TYPE,
  type AddressData,
  type AddressInfoDepData,
  type AddressInfoRegData,
  type SocietyData,
  type SocietyNameData,
} from '../typedefs/fixtures.js';

export * from '../typedefs/fixtures.js';

// ─── Address ─────────────────────────────────────────────────────────────────

export class AddressInfoRegView extends ObjectView<AddressInfoRegData> implements AddressInfoRegData {
  declare region: string;
  constructor(data?: unknown, parent?: IViewElement) {
    super(AddressInfoRegType, data, parent);
  }
}
defineView(AddressInfoRegType, AddressInfoRegView);

export class AddressInfoDepView extends ObjectView<AddressInfoDepData> implements AddressInfoDepData {
  declare departement: string;
  constructor(data?: unknown, parent?: IViewElement) {
    super(AddressInfoDepType, data, parent);
  }
}
defineView(AddressInfoDepType, AddressInfoDepView);

export class AddressView extends ObjectView<AddressData> {
  declare oid: string;
  declare kind: string;
  declare city: string;
  declare num: number;
  declare street: string;
  declare info: AddressInfoRegView | AddressInfoDepView;
  /** Properties written, in order (V15). */
  readonly changed: string[] = [];

  constructor(data?: unknown, parent?: IViewElement) {
    super(AddressType, data, parent);
  }

  protected override $propertyChanged(property: string): void {
    this.changed.push(property);
  }
}
defineView(AddressType, AddressView);

// ─── Society ─────────────────────────────────────────────────────────────────

export class SocietyNameView extends ObjectView<SocietyNameData> implements SocietyNameData {
  declare common: string;
  declare legal: string;
  constructor(data?: unknown, parent?: IViewElement) {
    super(SocietyNameType, data, parent);
  }
}
defineView(SocietyNameType, SocietyNameView);

export class SocietyView extends ObjectView<SocietyData> {
  declare oid: string;
  declare name: SocietyNameView;
  declare addresses: ListView<AddressView>;
  constructor(data?: unknown, parent?: IViewElement) {
    super(SocietyType, data, parent);
  }
}
defineView(SocietyType, SocietyView);

// ─── Person (map of addresses) ───────────────────────────────────────────────

export type PersonNameData = { first: string; last: string };

export const PersonNameType = new ObjectType<PersonNameData>({
  type: 'object',
  title: 'personname_type',
  properties: { first: STR_TYPE, last: STR_TYPE },
  required: ['first', 'last'],
  index: { id: ['first', 'last'], sort: ['last', 'first'] },
});

export class PersonNameView extends ObjectView<PersonNameData> implements PersonNameData {
  declare first: string;
  declare last: string;
  constructor(data?: unknown, parent?: IViewElement) {
    super(PersonNameType, data, parent);
  }
  override $asString(): string {
    return `${this.first} ${this.last}.`;
  }
}
defineView(PersonNameType, PersonNameView);

export type PersonData = { oid: string; name: PersonNameData; addresses: Record<string, AddressData> };

const PersonDef: ObjectDef<PersonData> = {
  type: 'object',
  title: 'person_type',
  properties: { oid: STR_TOKEN, name: PersonNameType, addresses: AddressMapType },
  required: ['oid', 'name', 'addresses'],
  index: { id: 'oid', sort: ['name>last', 'name>first'] },
};

export const PersonType = new ObjectType<PersonData>(PersonDef);

export class PersonView extends ObjectView<PersonData> {
  declare oid: string;
  declare name: PersonNameView;
  declare addresses: MapView<AddressView>;
  constructor(data?: unknown, parent?: IViewElement) {
    super(PersonType, data, parent);
  }
}
defineView(PersonType, PersonView);

export function getPerson_BP_1(): PersonData {
  return {
    oid: 'brice_prunier-01',
    name: { first: 'Brice', last: 'Prunier' },
    addresses: {
      main: { oid: 'bp-main', kind: 'main', city: 'Paris', num: 72, street: 'rue Michel Ange', info: { region: 'Hauts de France' } },
      pro: { oid: 'bp-main', kind: 'pro', city: 'Paris', num: 72, street: 'rue Michel Ange', info: { departement: 'Hauts de Seine' } },
    },
  };
}

// ─── API (list of tuples) ────────────────────────────────────────────────────

export const STR_ARRAY_TYPE = new ArrayType<string>({ type: 'array', title: 'S_ARRAY', items: STR_TYPE });

export type ApiOperationData = [string, string, string[]];

export const ApiOperationTuple = new TupleType<ApiOperationData>({
  type: 'array',
  title: 'apioperation_tuple',
  items: [STR_TYPE, STR_TYPE, STR_ARRAY_TYPE],
  index: { id: ['[0]', '[1]'] },
});

export class ApiOperationTupleView extends ListView<string | ListView<string>> {
  constructor(data?: unknown, parent?: IViewElement) {
    super(ApiOperationTuple, data as unknown[] | undefined, parent);
  }
}
defineView(ApiOperationTuple, ApiOperationTupleView);

export const ApiOperationList = new ArrayType<unknown>({
  type: 'array',
  title: 'apioperationlist_array',
  items: ApiOperationTuple as never,
});

export type ApiData = { oid: string; name: string; operations: ApiOperationData[] };

export const ApiType = new ObjectType<ApiData>({
  type: 'object',
  title: 'api_type',
  properties: { oid: STR_TYPE, name: STR_TYPE, operations: ApiOperationList as never },
  required: ['oid', 'name', 'operations'],
  index: { id: 'oid', sort: ['.>name'] },
});

export class ApiView extends ObjectView<ApiData> {
  declare oid: string;
  declare name: string;
  declare operations: ListView<ApiOperationTupleView>;
  constructor(data?: unknown, parent?: IViewElement) {
    super(ApiType, data, parent);
  }
}
defineView(ApiType, ApiView);

export function getApi_Intact(): ApiData {
  return {
    oid: 'intact',
    name: 'intact',
    operations: [
      ['api/', 'get', ['tag1', 'tag2']],
      ['api/', 'post', ['tag1', 'tag2']],
      ['car/list', 'get', ['tag2', 'tag3']],
      ['car/{id}', 'get', ['tag2']],
      ['car/{id}', 'post', ['tag2']],
    ],
  };
}
