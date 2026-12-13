import { expect, test } from '@playwright/test';
import { emitter, type ElementEvent } from '@joe/core';

type Events = { changed: ElementEvent; count: number; released: void };

test.describe('emitter', () => {
  test('calls the handlers of an event in subscription order', () => {
    const events = emitter<Events>();
    const calls: string[] = [];
    events.on('count', (n) => calls.push(`a${n}`));
    events.on('count', (n) => calls.push(`b${n}`));
    events.on('changed', (e) => calls.push(e.type));

    events.emit('count', 1);
    events.emit('changed', { type: 'dataChanged' });

    expect(calls).toEqual(['a1', 'b1', 'dataChanged']);
  });

  test('on returns the unsubscribe function', () => {
    const events = emitter<Events>();
    const received: number[] = [];
    const off = events.on('count', (n) => received.push(n));
    events.emit('count', 1);
    off();
    events.emit('count', 2);
    expect(received).toEqual([1]);
  });

  test('once handles the next occurrence only', () => {
    const events = emitter<Events>();
    const received: number[] = [];
    events.once('count', (n) => received.push(n));
    events.emit('count', 1);
    events.emit('count', 2);
    expect(received).toEqual([1]);
  });

  test('a handler may unsubscribe during emit (snapshot)', () => {
    const events = emitter<Events>();
    const calls: string[] = [];
    const offA = events.on('count', () => {
      calls.push('a');
      offA();
      offB();
    });
    const offB = events.on('count', () => calls.push('b'));
    events.emit('count', 1);
    events.emit('count', 2);
    expect(calls).toEqual(['a', 'b']);
  });

  test('clear removes the handlers of one or every event', () => {
    const events = emitter<Events>();
    const calls: string[] = [];
    events.on('count', () => calls.push('count'));
    events.on('released', () => calls.push('released'));
    events.clear('count');
    events.emit('count', 1);
    events.emit('released');
    events.clear();
    events.emit('released');
    expect(calls).toEqual(['released']);
  });

  test('types payloads: optional only for void events', () => {
    const events = emitter<Events>();
    events.emit('released');
    // @ts-expect-error the count payload is required
    events.emit('count');
    // @ts-expect-error wrong payload type
    events.emit('count', 'one');
    // @ts-expect-error unknown event
    events.on('unknown', () => undefined);
    expect(true).toBe(true);
  });

  test('a throwing handler propagates its error', () => {
    const events = emitter<Events>();
    events.on('count', () => {
      throw new Error('boom');
    });
    expect(() => events.emit('count', 1)).toThrow('boom');
  });
});
