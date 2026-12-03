import { createJoeComputed, createJoeSignal } from '@joe/core';

export function library(): string {
  return 'library';
}

export function createLibrarySignal<T>(initialValue: T) {
  const value = createJoeSignal(initialValue);
  const readonlyValue = createJoeComputed(() => value());
  return { value, readonlyValue };
}
