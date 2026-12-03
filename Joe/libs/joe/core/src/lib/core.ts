import {
  computed,
  signal,
  type Signal,
  type WritableSignal,
} from '@angular/core';

export function core(): string {
  return 'core';
}

export function createJoeSignal<T>(initialValue: T): WritableSignal<T> {
  return signal(initialValue);
}

export function createJoeComputed<T>(computation: () => T): Signal<T> {
  return computed(computation);
}
