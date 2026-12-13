import { isBlank, isString } from '../../common/guards.js';
import type {
  ErrorEntries,
  IStringType,
  IValidationState,
  StringDef,
  ValidationScope,
  ValueOrAccessor,
} from '../../common/types/index.js';
import { assignDef, ErrorCollector, readDefault, scalarState } from './scalar.js';

const STRING_KEYS = [
  'description',
  'default',
  'enum',
  'maxlength',
  'minlength',
  'pattern',
  'patternModel',
] as const satisfies readonly (keyof StringDef)[];

/**
 * String type (was `Tstring`).
 *
 * - `pattern` is a case-insensitive regular expression (not anchored: use `^…$` to match the whole value),
 * - `enum` lists the allowed values; a value may hold several comma separated flags (`'Bb, Cc'`),
 * - `minlength` / `maxlength` bound the length.
 *
 * @example
 * const STR_WORD = new StringType({ type: 'string', title: 'S_WORD', maxlength: 35 });
 * const STR_CODE = new StringType({ ...STR_WORD, title: 'S_CODE', maxlength: 10 });
 */
export class StringType implements IStringType {
  readonly type = 'string' as const;
  readonly title: string;
  declare readonly description?: string;
  declare readonly default?: ValueOrAccessor<string>;
  declare readonly enum?: readonly string[];
  declare readonly maxlength?: number;
  declare readonly minlength?: number;
  declare readonly pattern?: string;
  declare readonly patternModel?: string;

  readonly #regexp: RegExp | undefined;

  constructor(def: StringDef) {
    this.title = def.title;
    assignDef(this, def, STRING_KEYS);
    this.#regexp = def.pattern === undefined ? undefined : new RegExp(def.pattern, 'i');
  }

  get containsScalars(): boolean {
    return true;
  }

  defaultValue(): string | undefined {
    return readDefault(this.default);
  }

  check(value: unknown): ErrorEntries | undefined {
    if (isBlank(value)) {
      return undefined;
    }
    const errors = new ErrorCollector();
    if (!isString(value)) {
      return errors.add('_badtype', { typedef: 'string' }).result();
    }
    if (this.#regexp !== undefined && !this.#regexp.test(value)) {
      errors.add('_strPattern', {
        pattern: this.title,
        value,
        patternModel: this.patternModel ?? this.pattern ?? '',
      });
    }
    if (this.enum !== undefined) {
      const invalid = value
        .split(',')
        .map((flag) => flag.trim())
        .find((flag) => !this.enum?.includes(flag));
      if (invalid !== undefined) {
        errors.add('_strEnum', { value: invalid, enum: [...this.enum] });
      }
    }
    if (this.minlength !== undefined && value.length < this.minlength) {
      errors.add('_strMinlength', { minlength: this.minlength, actualLength: value.length });
    } else if (this.maxlength !== undefined && value.length > this.maxlength) {
      errors.add('_strMaxlength', { maxlength: this.maxlength, actualLength: value.length });
    }
    return errors.result();
  }

  validate(target: unknown, _scope?: ValidationScope): IValidationState {
    return scalarState(this.check(target));
  }
}
