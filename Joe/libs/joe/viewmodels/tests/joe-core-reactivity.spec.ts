import { expect, test } from '@playwright/test';
import { computed, signal } from '@angular/core';
import {
  configureReactivity,
  createSignal,
  type ReadableValue,
  type Ref,
  type WritableValue,
} from '@joe/core';

/**
 * `@joe/core` has no Angular dependency: its signal-like contracts and its injected reactivity
 * are checked against Angular here (plan-003 C24, C25).
 */
test.describe('@joe/core reactivity with Angular signals', () => {
  type Person = { name: string; age: number };

  test.afterEach(() => configureReactivity());

  test('Angular signals satisfy ReadableValue / WritableValue', () => {
    const readable: ReadableValue<number> = computed(() => 1);
    const writable: WritableValue<number> = signal(1);

    writable.set(2);
    writable.update((v) => v + 1);

    expect(readable()).toBe(1);
    expect(writable()).toBe(3);
  });

  test('Ref makes a signal recompute after an in-place mutation', () => {
    const person: Person = { name: 'Doe', age: 40 };
    const modelS = signal<Ref<Person>>({ value: person });
    const ageS = computed(() => modelS().value.age);
    expect(ageS()).toBe(40);

    person.age = 41;
    modelS.set({ value: person }); // same object, new Ref
    expect(ageS()).toBe(41);
  });

  test('Ref is required because setting the same reference does not notify', () => {
    const person: Person = { name: 'Doe', age: 40 };
    const rawS = signal<Person>(person);
    const ageS = computed(() => rawS().age);
    expect(ageS()).toBe(40);

    person.age = 41;
    rawS.set(person);
    expect(ageS()).toBe(40);
  });

  test('configureReactivity({ signal }) makes Joe values tracked by Angular computed', () => {
    configureReactivity({ signal });
    const countS = createSignal(1);
    const doubleS = computed(() => countS() * 2);
    expect(doubleS()).toBe(2);

    countS.set(5);
    expect(doubleS()).toBe(10);
  });

  test('the default factory is not tracked by Angular computed', () => {
    const countS = createSignal(1);
    const doubleS = computed(() => countS() * 2);
    expect(doubleS()).toBe(2);

    countS.set(5);
    expect(doubleS()).toBe(2);
  });
});
