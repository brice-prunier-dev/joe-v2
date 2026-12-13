import { expect, test } from '@playwright/test';
import {
  configureReactivity,
  createSignal,
  defaultSignal,
  JoeLogger,
  type SignalFactory,
  type WritableValue,
} from '@joe/core';

test.describe('reactivity', () => {
  test.beforeAll(() => {
    JoeLogger.level = 'error';
  });
  test.afterEach(() => configureReactivity());

  test.describe('default factory', () => {
    test('reads, sets and updates a value', () => {
      const count = createSignal(1);
      expect(count()).toBe(1);

      count.set(2);
      expect(count()).toBe(2);

      count.update((v) => v * 10);
      expect(count()).toBe(20);
    });

    test('creates independent values', () => {
      const a = defaultSignal('a');
      const b = defaultSignal('b');
      a.set('A');
      expect(a()).toBe('A');
      expect(b()).toBe('b');
    });
  });

  test.describe('configureReactivity', () => {
    test('routes createSignal through the configured factory', () => {
      const created: unknown[] = [];
      const tracking: SignalFactory = <T>(initial: T): WritableValue<T> => {
        created.push(initial);
        return defaultSignal(initial);
      };

      configureReactivity({ signal: tracking });
      const value = createSignal(42);

      expect(created).toEqual([42]);
      expect(value()).toBe(42);
    });

    test('restores the default factory when called without a factory', () => {
      const created: unknown[] = [];
      configureReactivity({
        signal: <T>(initial: T) => {
          created.push(initial);
          return defaultSignal(initial);
        },
      });

      configureReactivity();
      createSignal(1);

      expect(created).toEqual([]);
    });

    test('does not affect values created before the change', () => {
      const before = createSignal(1);
      const sets: unknown[] = [];
      configureReactivity({
        signal: <T>(initial: T) => {
          const s = defaultSignal(initial);
          const set = s.set;
          s.set = (v: T) => {
            sets.push(v);
            set(v);
          };
          return s;
        },
      });

      before.set(2);
      createSignal(0).set(3);

      expect(before()).toBe(2);
      expect(sets).toEqual([3]);
    });
  });
});

test.describe('late configuration', () => {
  test.afterEach(() => configureReactivity());

  test('warns when values were created with the previous factory', () => {
    const messages: unknown[] = [];
    const info = JoeLogger.info;
    JoeLogger.info = (message) => {
      messages.push(message);
    };
    try {
      configureReactivity();
      createSignal(1);
      configureReactivity({ signal: defaultSignal });
      expect(messages).toContainEqual(expect.stringContaining('after 1 reactive value(s)'));

      messages.length = 0;
      configureReactivity({ signal: defaultSignal });
      expect(messages).toEqual([]);
    } finally {
      JoeLogger.info = info;
    }
  });
});
