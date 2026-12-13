import { createSignal } from '@joe/core';
import { library } from '@joe/types-library';

export function sharedModels(): string {
  const nameS = createSignal('shared-models');
  return `core-${library()}-${nameS()}`;
}
