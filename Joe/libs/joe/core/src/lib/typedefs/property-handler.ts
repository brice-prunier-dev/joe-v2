/**
 * Property handler (plan-004 T8): one class for every value held by an element: object property,
 * array item, tuple slot or map entry. It replaces the 9 handler classes of `joe-fx`.
 */
import { isBlank, isBlankString, isObject } from '../common/guards.js';
import { isViewElement, propertyKindOf } from '../common/metadata.js';
import type {
  AnyDef,
  AnyType,
  DefaultValueOptions,
  ElementType,
  IPropertyHandler,
  IScalarBehaviour,
  IUnionObjectType,
  IValidationState,
  PropertyKind,
  ValidationScope,
} from '../common/types/index.js';
import { REQUIRED_ERROR } from '../common/validation.js';
import { asEntries, childScope } from './validation-tree.js';

/**
 * Handler of a value of type `def`. `S` is the selector type of the value in its container:
 * `void` for an object property, `number` for an array item or a tuple slot, `string` for a map entry.
 */
export class PropertyHandler<S = void> implements IPropertyHandler<S> {
  declare readonly selector?: S;
  readonly kind: PropertyKind;

  constructor(
    readonly def: AnyType,
    readonly required: boolean,
  ) {
    this.kind = propertyKindOf(def as AnyDef);
  }

  /** The handled value is an element (object, array, tuple or map). */
  get isElement(): boolean {
    return this.kind !== 'scalar';
  }

  defaultValue(options?: DefaultValueOptions): unknown {
    return this.def.type === 'xobject'
      ? (this.def as IUnionObjectType & { defaultValue(variant?: string): unknown }).defaultValue(options?.variant)
      : this.def.defaultValue();
  }

  /** Prepare an element value (`parent` is the container, `path` the selector of the value). */
  prepare(value: unknown, parent: unknown, path: string): void {
    if (this.isElement && isObject(value)) {
      (this.def as ElementType).prepare(value, parent, path);
    }
  }

  unprepare(value: unknown): void {
    if (this.isElement && isObject(value)) {
      (this.def as ElementType).unprepare(value);
    }
  }

  validate(state: IValidationState, value: unknown, scope: ValidationScope, target: string): void {
    if (isBlank(value) || isBlankString(value)) {
      state.setItemErrors(target, this.required ? REQUIRED_ERROR : undefined);
    } else if (!this.isElement) {
      state.setItemErrors(target, (this.def as AnyType & IScalarBehaviour).check(value));
    } else {
      const result = isViewElement(value)
        ? value.$validate(childScope(scope))
        : this.def.validate(value, childScope(scope));
      state.setItemErrors(target, asEntries(result.result()));
    }
  }
}
