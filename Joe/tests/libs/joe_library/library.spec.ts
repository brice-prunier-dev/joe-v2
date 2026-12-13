import { expect, test } from '@playwright/test';
import { library } from '../../../libs/joe/library/src/lib/library.js';

test.describe('library', () => {
  test('should work', () => {
    expect(library()).toEqual('library');
  });
});
