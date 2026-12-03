import { sharedModels } from '../src/lib/shared-models.js';

describe('sharedModels', () => {
  it('should work', () => {
    expect(sharedModels()).toEqual('core-library-shared-models');
  });
});
