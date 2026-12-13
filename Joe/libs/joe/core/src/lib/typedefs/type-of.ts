/**
 * Runtime type of a definition (plan-004 T3): replaces the `TypeFactory`, `ObjectTypeFactory`,
 * `ArrayTypeFactory`, `MapTypeFactory` and `XObjectTypeFactory` service locators.
 *
 * The container types and this module import each other: `typeOf` is only called from type
 * constructors and lazy property resolution, never while modules are evaluated.
 */
import { isFunction, isRuntimeType, isTypeDef } from '../common/guards.js';
import type {
  AnyDef,
  AnyType,
  ArrayDef,
  DefOrThunk,
  MapDef,
  ObjectDef,
  TupleDef,
  UnionObjectDef,
} from '../common/types/index.js';
import { ArrayType } from './array.type.js';
import { MapType } from './map.type.js';
import { ObjectType } from './object.type.js';
import { BooleanType } from './scalar/boolean.type.js';
import { NumberType } from './scalar/number.type.js';
import { StringType } from './scalar/string.type.js';
import { TupleType } from './tuple.type.js';
import { UnionObjectType } from './union-object.type.js';

/** Runtime type of a definition: a runtime type is returned as is, a definition is instantiated. */
export function typeOf(def: AnyDef): AnyType {
  if (isRuntimeType(def)) {
    return def;
  }
  switch (def.type) {
    case 'string':
      return new StringType(def);
    case 'number':
      return new NumberType(def);
    case 'boolean':
      return new BooleanType(def);
    case 'array':
      return Array.isArray(def.items)
        ? new TupleType(def as TupleDef)
        : new ArrayType(def as ArrayDef);
    case 'map':
      return new MapType(def as MapDef);
    case 'object':
      return new ObjectType(def as ObjectDef);
    case 'xobject':
      return new UnionObjectType(def as UnionObjectDef);
    default:
      throw new Error(`Unknown type definition: ${JSON.stringify(def)}`);
  }
}

/** Definition of a lazy definition (see `DefOrThunk`). */
export function resolveDef(def: DefOrThunk<AnyDef>): AnyDef {
  const resolved = isFunction(def) && !isTypeDef(def) ? (def as () => AnyDef)() : def;
  if (!isTypeDef(resolved)) {
    throw new Error(`Invalid type definition: ${String(resolved)}`);
  }
  return resolved;
}
