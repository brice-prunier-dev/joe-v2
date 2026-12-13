import { createSignal, type ReadableValue } from '@joe/core';

export function library(): string {
  return 'library';
}

export function createLibrarySignal<T>(initialValue: T) {
  const value = createSignal(initialValue);
  const readonlyValue: ReadableValue<T> = value;
  return { value, readonlyValue };
}
