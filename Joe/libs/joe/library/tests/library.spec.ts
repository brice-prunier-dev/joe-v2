import { expect, test } from '@playwright/test';
import { library } from '../src/lib/library.js';

test.describe('library', () => {
  test('should work', () => {
    expect(library()).toEqual('library');
  });
});
