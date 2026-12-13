/**
 * Type fixtures ported from `Joe-Old/joe-fx/test/_type-*.ts` (definitions only: no views).
 */
import {
  ArrayType,
  MapType,
  NumberType,
  ObjectType,
  StringType,
  UnionObjectType,
  type ObjectDef,
} from '@joe/core';

export const STR_TYPE = new StringType({ type: 'string', title: 'S_FREE', minlength: 1, maxlength: 4000 });
export const STR_ENUM_TYPE = new StringType({ type: 'string', title: 'S_ENUM', enum: ['Aa', 'Bb', 'Cc'] });
export const STR_TOKEN = new StringType({
  type: 'string',
  title: 'S_TOKEN',
  pattern: '^[A-Za-z-0-9]+[A-Za-z-0-9-_:>]*$',
  patternModel: 'Only alpha numeric with - and _',
  maxlength: 150,
  minlength: 2,
});
export const INT_TYPE = new NumberType({ type: 'number', title: 'INT', pattern: 'int' });

export type AddressInfoRegData = { region: string };
export type AddressInfoDepData = { departement: string };
export type AddressInfoData = AddressInfoRegData | AddressInfoDepData;

export const AddressInfoRegType = new ObjectType<AddressInfoRegData>({
  type: 'object',
  title: 'AddressInfoReg',
  properties: { region: STR_TYPE },
  required: ['region'],
});

export const AddressInfoDepType = new ObjectType<AddressInfoDepData>({
  type: 'object',
  title: 'AddressInfoDep',
  properties: { departement: STR_TYPE },
  required: ['departement'],
});

export const XAddressInfoType = new UnionObjectType<AddressInfoData>({
  type: 'xobject',
  title: 'XAddressInfo',
  oneOf: [AddressInfoRegType, AddressInfoDepType],
  resolve: (obj) => ('region' in obj ? AddressInfoRegType : AddressInfoDepType) as never,
});

export type AddressData = {
  oid: string;
  kind: string;
  city: string;
  num: number;
  street: string;
  info: AddressInfoData;
};

const addressText = (a: AddressData): string => `${a.num} ${a.street}, ${a.city}`;

export const AddressType = new ObjectType<AddressData>({
  type: 'object',
  title: 'address_type',
  properties: {
    oid: STR_TOKEN,
    kind: STR_TOKEN,
    city: STR_TYPE,
    num: INT_TYPE,
    street: STR_TYPE,
    info: XAddressInfoType,
  },
  required: ['oid', 'kind', 'city', 'street', 'info'],
  index: { id: 'oid', sort: ['oid', 'kind', 'city', 'street', 'num'] },
  rules: {
    _: {
      prerequisites: ['kind', 'city', 'num', 'street', 'info'],
      rule: (a) =>
        addressText(a).length > 70
          ? { _addressLength: { actualLength: addressText(a).length, maxlength: 70 } }
          : undefined,
    },
  },
});

export const AddressCollectionType = new ArrayType<AddressData>({
  type: 'array',
  title: 'address_t_array_0_n',
  minlength: 0,
  maxlength: 4,
  items: AddressType,
});

export const AddressMapType = new MapType<AddressData>({
  type: 'map',
  title: 'address_map',
  items: AddressType,
  key: STR_TOKEN,
});

export type SocietyNameData = { common: string; legal: string };

export const SocietyNameType = new ObjectType<SocietyNameData>({
  type: 'object',
  title: 'societyname_type',
  properties: { common: STR_TYPE, legal: STR_TYPE },
  required: ['common', 'legal'],
  index: { id: ['common'], sort: ['legal'] },
});

export type SocietyData = { oid: string; name: SocietyNameData; addresses: AddressData[] };

export const SocietyDef: ObjectDef<SocietyData> = {
  type: 'object',
  title: 'society_type',
  properties: { oid: STR_TOKEN, name: SocietyNameType, addresses: AddressCollectionType },
  required: ['oid', 'name', 'addresses'],
  index: { id: 'oid', sort: 'name' },
};

export const SocietyType = new ObjectType<SocietyData>(SocietyDef);

export function getSociety_SG(): SocietyData {
  return {
    oid: 'sg',
    name: { common: 'SG', legal: 'Société Générale' },
    addresses: [
      { oid: 'sg-main', kind: 'main', city: 'PARIS LA DEFENSE CEDEX', num: 17, street: 'cours valmy', info: { departement: 'Paris' } },
      { oid: 'sg-main_it', kind: 'main_it', city: 'FONTENAY SOUS BOIS', num: 5, street: 'av du val de fontenay', info: { region: 'Ile de France' } },
      { oid: 'sg-titre_haussman', kind: 'titre_haussman', city: 'PARIS', num: 50, street: 'bd haussman', info: { departement: 'Paris' } },
      { oid: 'sg-grc', kind: 'grc', city: 'PARIS', num: 102, street: 'terrasse Boieldieu', info: { departement: 'Paris' } },
    ],
  };
}
