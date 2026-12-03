import { core } from '@joe/core';
import { library } from '@joe/types-library';

export function sharedModels(): string {
  return `${core()}-${library()}-shared-models`;
}
