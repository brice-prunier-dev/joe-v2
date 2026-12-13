import { expect, test } from '@playwright/test';
import { createSignal } from '@joe/core';
import type {
  DeepPartial,
  ErrorEntries,
  IValidationState,
  Json,
  JsonObject,
  OptionalKeys,
  ReadableValue,
  Ref,
  RequiredKeys,
  ValidationErrors,
  WritableValue,
} from '@joe/core';
import * as typesModule from '../../../../libs/joe/core/src/lib/common/types/index.js';
import { accepts, assertType, type Equals } from './type-assert.js';

type Person = { name: string; nickname?: string; age: number };

test.describe('core.types', () => {
  test('is a type-only module', () => {
    expect(Object.keys(typesModule)).toEqual([]);
  });

  test.describe('ReadableValue / WritableValue', () => {
    // Assignability of Angular signals is checked in @joe/viewmodels (core has no Angular dependency).
    test('accepts Joe signals and plain functions', () => {
      const readable: ReadableValue<number> = createSignal(1);
      const writable: WritableValue<number> = createSignal(1);
      const plain: ReadableValue<number> = () => 3;

      writable.set(2);
      writable.update((v) => v + 1);

      expect(readable()).toBe(1);
      expect(writable()).toBe(3);
      expect(plain()).toBe(3);
    });
  });

  test.describe('Ref', () => {
    // The recompute behaviour of Ref with Angular computed() is tested in @joe/viewmodels.
    test('wraps a value in a new envelope on each publication', () => {
      const person: Person = { name: 'Doe', age: 40 };
      const modelS = createSignal<Ref<Person>>({ value: person });
      const first = modelS();

      person.age = 41;
      modelS.set({ value: person }); // same object, new Ref
      expect(modelS()).not.toBe(first);
      expect(modelS().value).toBe(person);
      // @ts-expect-error a Ref is read-only
      modelS().value = person;
    });
  });

  test.describe('Json', () => {
    test('accepts JSON values and undefined only on properties', () => {
      const obj: JsonObject = { a: 1, b: 'x', c: [true, null], d: undefined };
      accepts<Json>(obj);
      // @ts-expect-error undefined is not a JSON value
      accepts<Json>(undefined);
      // @ts-expect-error a Date is not a JSON value
      accepts<Json>(new Date());
      expect(obj['a']).toBe(1);
    });
  });

  test.describe('utility types', () => {
    test('DeepPartial keeps scalars, dates and functions and recurses arrays', () => {
      type Data = { a: { b: number; c: string }[]; d: Date; f: () => void };
      assertType<
        Equals<
          DeepPartial<Data>,
          { a?: { b?: number; c?: string }[]; d?: Date; f?: () => void }
        >
      >();
      const partial: DeepPartial<Data> = { a: [{ b: 1 }] };
      expect(partial.a?.[0]?.b).toBe(1);
    });

    test('RequiredKeys / OptionalKeys split the keys of a type', () => {
      assertType<Equals<RequiredKeys<Person>, 'name' | 'age'>>();
      assertType<Equals<OptionalKeys<Person>, 'nickname'>>();
      expect(true).toBe(true);
    });
  });

  test.describe('IValidationState', () => {
    test('is typed against the data type and exposes errorsS', () => {
      const errors: ValidationErrors<Person> = {
        name: { _required: { required: true } },
      };
      const errorsS = createSignal<Ref<ValidationErrors<Person>>>({
        value: errors,
      });
      const state: IValidationState<Person> = {
        errors,
        errorsS,
        clear: () => undefined,
        isValid: (property) => (property ? !errors[property] : true),
        result: () => errors,
        setItemErrors: (_target: string, _entries: ErrorEntries | undefined) =>
          undefined,
        unassigned: () => false,
        withError: () => true,
      };

      expect(state.isValid('name')).toBe(false);
      expect(state.isValid('age')).toBe(true);
      expect(state.errorsS().value).toBe(errors);
      // @ts-expect-error unknown property
      state.isValid('unknown');
      // @ts-expect-error unknown error target
      accepts<ValidationErrors<Person>>({ unknown: {} });
    });
  });
});
