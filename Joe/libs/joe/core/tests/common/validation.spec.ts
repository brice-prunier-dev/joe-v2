import { expect, test } from '@playwright/test';
import {
  ASYNCRULE_RUNNING_ERROR,
  clone,
  configureReactivity,
  defaultSignal,
  hasErrors,
  isCheckingError,
  isRequiredError,
  isUnassigned,
  JoeLogger,
  ListValidationState,
  matchPrerequisites,
  nullValidationState,
  REQUIRED_ERROR,
  ValidationState,
  type IValidationState,
  type ValidationErrors,
} from '@joe/core';

type Person = { name: string; nickname?: string; age: number };

/** Every `set` on a reactive value created by core is counted (configured below). */
let publishedCount = 0;

test.beforeAll(() => {
  JoeLogger.level = 'error';
  configureReactivity({
    signal: <T>(initial: T) => {
      const value = defaultSignal(initial);
      const set = value.set;
      value.set = (next: T) => {
        publishedCount++;
        set(next);
      };
      return value;
    },
  });
});
test.afterAll(() => configureReactivity());

/** Count the publications of `errorsS` made from now on (each one is a new Ref). */
function track(state: { readonly errorsS: () => unknown }) {
  const start = publishedCount;
  const first = state.errorsS();
  return () => {
    expect(state.errorsS() === first).toBe(publishedCount === start);
    return publishedCount - start;
  };
}

test.describe('error helpers', () => {
  test('constants are deep-frozen (C20)', () => {
    expect(Object.isFrozen(REQUIRED_ERROR)).toBe(true);
    expect(Object.isFrozen(REQUIRED_ERROR['_required'])).toBe(true);
    expect(Object.isFrozen(ASYNCRULE_RUNNING_ERROR['asyncrule'])).toBe(true);
  });

  test('recognises required and checking errors by content (C20)', () => {
    expect(isRequiredError(clone(REQUIRED_ERROR))).toBe(true);
    expect(isRequiredError({ _strMinlength: { minlength: 3 } })).toBe(false);
    expect(isCheckingError(clone(ASYNCRULE_RUNNING_ERROR))).toBe(true);
    expect(isCheckingError(REQUIRED_ERROR)).toBe(false);
  });

  test('hasErrors / isUnassigned', () => {
    expect(hasErrors({})).toBe(false);
    expect(hasErrors({ name: {} })).toBe(false);
    expect(hasErrors({ name: { _required: { required: true } } })).toBe(true);
    expect(isUnassigned({})).toBe(true);
    expect(isUnassigned({ name: clone(REQUIRED_ERROR) })).toBe(true);
    expect(isUnassigned({ name: { _strMinlength: { minlength: 3 } } })).toBe(false);
  });

  test('matchPrerequisites checks every prerequisite (B15)', () => {
    const errors: ValidationErrors = { b: { _required: { required: true } }, address: { city: REQUIRED_ERROR } };
    expect(matchPrerequisites(errors)).toBe(true);
    expect(matchPrerequisites(errors, ['a'])).toBe(true);
    expect(matchPrerequisites(errors, ['a', 'b'])).toBe(false);
    expect(matchPrerequisites(errors, ['.>address>city'])).toBe(false);
    expect(matchPrerequisites(errors, ['$>address>zip'])).toBe(true);
  });
});

test.describe('ValidationState', () => {
  test('implements IValidationState typed against the data', () => {
    const state: IValidationState<Person> = new ValidationState<Person>();
    expect(state.isValid('name')).toBe(true);
    // @ts-expect-error unknown property
    state.isValid('unknown');
  });

  test('publishes a new Ref on every mutation', () => {
    const state = new ValidationState<Person>();
    const publications = track(state);

    state.setItemErrors('name', REQUIRED_ERROR);
    expect(publications()).toBe(1);
    expect(state.isValid('name')).toBe(false);
    expect(state.withError()).toBe(true);
    expect(state.result()).toBe(state.errors);

    state.setItemErrors('name', undefined);
    expect(publications()).toBe(2);
    expect(state.isValid()).toBe(true);
    expect(state.result()).toBeUndefined();

    state.setItemErrors('name', undefined); // no change, no publication
    expect(publications()).toBe(2);
  });

  test('checkRequired notifies (B6)', () => {
    const state = new ValidationState<Person>();
    const publications = track(state);

    expect(state.checkRequired('name', true, '  ')).toBe(false);
    expect(state.errors.name).toBe(REQUIRED_ERROR);
    expect(publications()).toBe(1);
    expect(state.unassigned()).toBe(true);

    expect(state.checkRequired('name', true, 'Doe')).toBe(true);
    expect(state.errors.name).toBeUndefined();
    expect(publications()).toBe(2);
  });

  test('checkRequired keeps other errors of an assigned value', () => {
    const state = new ValidationState<Person>({ name: { _strMinlength: { minlength: 3 } } });
    state.checkRequired('name', true, 'Do');
    expect(state.isValid('name')).toBe(false);
    state.checkRequired('name', false, undefined);
    expect(state.isValid('name')).toBe(true);
  });

  test('clear by scope', () => {
    const state = new ValidationState({ _: { rule: { ko: true } }, a: REQUIRED_ERROR, b: REQUIRED_ERROR });
    state.initialized = true;
    state.clear('items');
    expect(Object.keys(state.errors)).toEqual(['_']);
    expect(state.initialized).toBe(true);
    state.clear('_');
    expect(state.errors).toEqual({});

    state.setItemErrors('a', REQUIRED_ERROR);
    state.clear();
    expect(state.withError()).toBe(false);
    expect(state.initialized).toBe(false);
  });

  test('matchPrerequisites requires an initialized state', () => {
    const state = new ValidationState<Person>();
    expect(state.matchPrerequisites([])).toBe(false);
    state.initialized = true;
    expect(state.matchPrerequisites(['name'])).toBe(true);
    state.setItemErrors('name', REQUIRED_ERROR);
    expect(state.matchPrerequisites(['age', 'name'])).toBe(false);
  });
});

test.describe('ListValidationState', () => {
  test('starts from the given errors and publishes them (B5)', () => {
    const errors = { '[0]': REQUIRED_ERROR };
    const state = new ListValidationState(errors);
    expect(state.errorsS().value).toBe(errors);
    expect(state.withError()).toBe(true);
  });

  test('setItemError adds and removes one error of a target', () => {
    const state = new ListValidationState();
    const publications = track(state);

    expect(state.setItemError('_', '_lstMinlength', { minlength: 1 })).toBe(true);
    expect(state.setItemError('_', '_lstMaxlength', { maxlength: 4 })).toBe(true);
    expect(state.getItemErrors('_')).toEqual({ _lstMinlength: { minlength: 1 }, _lstMaxlength: { maxlength: 4 } });

    expect(state.setItemError('_', '_lstMinlength', undefined)).toBe(true);
    expect(state.setItemError('_', '_lstMaxlength', undefined)).toBe(false);
    expect(state.withError()).toBe(false);
    expect(publications()).toBe(4);
  });

  test('setItemState copies the errors of an item state', () => {
    const list = new ListValidationState();
    const item = new ValidationState<Person>({ name: REQUIRED_ERROR });
    expect(list.setItemState('(main)', item)).toBe(true);
    expect(list.getItemErrors('(main)')).toBe(item.errors);
    expect(list.setItemState('(main)', new ValidationState())).toBe(false);
    expect(list.withError()).toBe(false);
  });

  test('merge does not modify its input and notifies (B4)', () => {
    const list = new ListValidationState({ _: { a: { x: 1 } }, '[0]': REQUIRED_ERROR });
    const publications = track(list);
    const children: ValidationErrors = { _: { b: { y: 2 } }, '[1]': REQUIRED_ERROR };
    const snapshot = clone(children);

    list.merge(children);

    expect(children).toEqual(snapshot);
    expect(list.errors).toEqual({
      _: { a: { x: 1 }, b: { y: 2 } },
      '[0]': REQUIRED_ERROR,
      '[1]': REQUIRED_ERROR,
    });
    expect(publications()).toBe(1);
  });
});

test.describe('nullValidationState', () => {
  test('is always valid and ignores writes (C21)', () => {
    const state = nullValidationState<Person>();
    state.setItemErrors('name', REQUIRED_ERROR);
    expect(state.isValid()).toBe(true);
    expect(state.withError()).toBe(false);
    expect(state.unassigned()).toBe(true);
    expect(state.result()).toBeUndefined();
    expect(state.errorsS().value).toEqual({});
    expect(Object.isFrozen(state)).toBe(true);
    expect(nullValidationState()).toBe(state);
  });
});
