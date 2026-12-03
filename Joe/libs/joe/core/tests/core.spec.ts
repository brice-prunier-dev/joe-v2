import { core } from '../src/lib/core.js';
import { createJoeComputed, createJoeSignal } from '../src/lib/core.js';

describe('core', () => {
  it('should work', () => {
    expect(core()).toEqual('core');
  });

  it('creates Angular signals that remain usable in Jest.js', () => {
    const value = createJoeSignal(1);
    const doubled = createJoeComputed(() => value() * 2);

    expect(doubled()).toBe(2);
    value.set(3);
    expect(doubled()).toBe(6);
  });
});
