import { isBlank, isNumber } from '../../common/guards.js';
import type {
  ErrorEntries,
  INumberType,
  IValidationState,
  NumberDef,
  NumberPattern,
  ValidationScope,
  ValueOrAccessor,
} from '../../common/types/index.js';
import { assignDef, ErrorCollector, readDefault, scalarState } from './scalar.js';

const NUMBER_KEYS = [
  'description',
  'default',
  'maxexclusive',
  'maximum',
  'minexclusive',
  'minimum',
  'pattern',
] as const satisfies readonly (keyof NumberDef)[];

type PatternRule = { readonly model: string; readonly integer: boolean; readonly min?: 0; readonly minExcl?: 0 };

/** Constraints of each number pattern (the `model` is the human readable name). */
export const NUMBER_PATTERNS: Readonly<Record<NumberPattern, PatternRule>> = Object.freeze({
  int: { model: 'integer', integer: true },
  uint: { model: 'positive or zero integer', integer: true, min: 0 },
  'uint+': { model: 'strictly positive integer', integer: true, minExcl: 0 },
  double: { model: 'number', integer: false },
  udouble: { model: 'positive or zero number', integer: false, min: 0 },
  'udouble+': { model: 'strictly positive number', integer: false, minExcl: 0 },
});

function matchesPattern(value: number, rule: PatternRule): boolean {
  return (
    (!rule.integer || Number.isInteger(value)) &&
    (rule.min === undefined || value >= rule.min) &&
    (rule.minExcl === undefined || value > rule.minExcl)
  );
}

/**
 * Number type (was `Tnumber`). Bounds are only checked when declared (`0` included);
 * `pattern` restricts the value to integers and/or positive values.
 *
 * @example
 * const INT = new NumberType({ type: 'number', title: 'INT', pattern: 'int' });
 * const PERCENT = new NumberType({ ...INT, title: 'PERCENT', minimum: 0, maximum: 100 });
 */
export class NumberType implements INumberType {
  readonly type = 'number' as const;
  readonly title: string;
  declare readonly description?: string;
  declare readonly default?: ValueOrAccessor<number>;
  declare readonly maxexclusive?: number;
  declare readonly maximum?: number;
  declare readonly minexclusive?: number;
  declare readonly minimum?: number;
  declare readonly pattern?: NumberPattern;

  constructor(def: NumberDef) {
    if (def.pattern !== undefined && NUMBER_PATTERNS[def.pattern] === undefined) {
      throw new Error(`${def.title}: unknown number pattern "${String(def.pattern)}".`);
    }
    this.title = def.title;
    assignDef(this, def, NUMBER_KEYS);
  }

  get containsScalars(): boolean {
    return true;
  }

  defaultValue(): number | undefined {
    return readDefault(this.default);
  }

  check(value: unknown): ErrorEntries | undefined {
    if (isBlank(value)) {
      return undefined;
    }
    const errors = new ErrorCollector();
    if (!isNumber(value) || Number.isNaN(value)) {
      return errors.add('_badtype', { typedef: 'number' }).result();
    }
    if (this.pattern !== undefined) {
      const rule = NUMBER_PATTERNS[this.pattern];
      if (!matchesPattern(value, rule)) {
        errors.add('_numPattern', { pattern: this.pattern, model: rule.model, actualValue: value });
      }
    }
    if (this.minimum !== undefined && value < this.minimum) {
      errors.add('_numMinimum', { minimum: this.minimum, actualValue: value });
    } else if (this.minexclusive !== undefined && value <= this.minexclusive) {
      errors.add('_numMinExclusive', { minexclusive: this.minexclusive, actualValue: value });
    }
    if (this.maximum !== undefined && value > this.maximum) {
      errors.add('_numMaximum', { maximum: this.maximum, actualValue: value });
    } else if (this.maxexclusive !== undefined && value >= this.maxexclusive) {
      errors.add('_numMaxExclusive', { maxexclusive: this.maxexclusive, actualValue: value });
    }
    return errors.result();
  }

  validate(target: unknown, _scope?: ValidationScope): IValidationState {
    return scalarState(this.check(target));
  }
}
