import { isBlank, isBoolean } from '../../common/guards.js';
import type {
  BooleanDef,
  ErrorEntries,
  IBooleanType,
  IValidationState,
  ValidationScope,
  ValueOrAccessor,
} from '../../common/types/index.js';
import { assignDef, readDefault, scalarState } from './scalar.js';

/** Boolean type (was `Tbool`). */
export class BooleanType implements IBooleanType {
  readonly type = 'boolean' as const;
  readonly title: string;
  declare readonly description?: string;
  declare readonly default?: ValueOrAccessor<boolean>;

  constructor(def: BooleanDef) {
    this.title = def.title;
    assignDef(this, def, ['description', 'default']);
  }

  get containsScalars(): boolean {
    return true;
  }

  defaultValue(): boolean | undefined {
    return readDefault(this.default);
  }

  check(value: unknown): ErrorEntries | undefined {
    return isBlank(value) || isBoolean(value) ? undefined : { _badtype: { typedef: 'boolean' } };
  }

  validate(target: unknown, _scope?: ValidationScope): IValidationState {
    return scalarState(this.check(target));
  }
}
