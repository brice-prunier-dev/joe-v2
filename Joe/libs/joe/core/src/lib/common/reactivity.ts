/**
 * Injected reactivity (plan-003 C24).
 *
 * `@joe/core` has no dependency on a reactive framework. Every reactive value it publishes
 * (`errorsS`, `modelS`, …) is created through {@link createSignal}, which delegates to the
 * configured {@link SignalFactory}:
 *
 * - by default, a minimal non-tracking {@link WritableValue} (Node, Next.js, NestJS, tests),
 * - in an Angular application, `@joe/viewmodels` configures Angular's `signal` at bootstrap,
 *   so that Angular `computed`/`effect` track Joe state.
 *
 * A value picks its implementation when it is created: configure the factory before any model is loaded.
 */
import { JoeLogger } from './logger.js';
import type { WritableValue } from './types/index.js';

/** Creates a writable reactive value. Angular's `signal` satisfies it structurally. */
export type SignalFactory = <T>(initialValue: T) => WritableValue<T>;

/** Reactivity configuration. */
export type ReactivityConfig = {
  /** Signal factory; omit it to restore the default implementation. */
  readonly signal?: SignalFactory;
};

/**
 * Default factory: a plain value holder with the `WritableValue` shape.
 *
 * It is not tracked: reading it inside a framework computation does not create a dependency.
 */
export const defaultSignal: SignalFactory = <T>(initialValue: T): WritableValue<T> => {
  let current = initialValue;
  const read = (() => current) as WritableValue<T>;
  read.set = (value: T) => {
    current = value;
  };
  read.update = (updateFn: (value: T) => T) => {
    current = updateFn(current);
  };
  return read;
};

let factory: SignalFactory = defaultSignal;
let created = 0;

/**
 * Set the signal factory used by `@joe/core`.
 *
 * @example
 * import { signal } from '@angular/core';
 * configureReactivity({ signal });
 */
export function configureReactivity(config: ReactivityConfig = {}): void {
  if (created > 0 && config.signal !== undefined) {
    JoeLogger.info(
      `[joe] configureReactivity() called after ${created} reactive value(s) were created: they keep their previous implementation.`,
    );
  }
  factory = config.signal ?? defaultSignal;
  created = 0;
}

/** Create a writable reactive value with the configured factory. */
export function createSignal<T>(initialValue: T): WritableValue<T> {
  created++;
  return factory(initialValue);
}
