import { expect, test } from '@playwright/test';
import { sharedModels } from '../../../libs/shared-models/src/lib/shared-models.js';

test.describe('sharedModels', () => {
  test('should work', () => {
    expect(sharedModels()).toEqual('core-library-shared-models');
  });
});
