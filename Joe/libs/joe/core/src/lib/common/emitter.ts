/**
 * Typed event emitter (plan-003 C7): framework-free replacement of an RxJS `Subject`.
 *
 * Use a signal (`ReadableValue`) for state that a late subscriber must read,
 * and an emitter for events that only tell that something happened.
 */
import type { EventHandler, IEmitter } from './types/index.js';

/**
 * Create a typed event emitter.
 *
 * Handlers run synchronously, in subscription order, on a snapshot of the subscriptions:
 * a handler may unsubscribe itself (or others) during `emit`. A handler that throws stops the
 * `emit` loop and the error propagates to the caller.
 *
 * @example
 * const events = emitter<{ changed: ElementEvent; released: void }>();
 * const off = events.on('changed', (event) => console.log(event.type));
 * events.emit('changed', { type: 'dataChanged' });
 * events.emit('released');
 * off();
 */
export function emitter<Events extends Record<string, unknown>>(): IEmitter<Events> {
  const handlers = new Map<keyof Events, Set<EventHandler<never>>>();

  const off = (type: keyof Events, handler: EventHandler<never>): void => {
    const set = handlers.get(type);
    if (set?.delete(handler) && set.size === 0) {
      handlers.delete(type);
    }
  };

  const on: IEmitter<Events>['on'] = (type, handler) => {
    const fn = handler as EventHandler<never>;
    let set = handlers.get(type);
    if (!set) {
      set = new Set();
      handlers.set(type, set);
    }
    set.add(fn);
    return () => off(type, fn);
  };

  return {
    on,
    once(type, handler) {
      const unsubscribe = on(type, (data) => {
        unsubscribe();
        handler(data);
      });
      return unsubscribe;
    },
    emit(type, ...args) {
      const set = handlers.get(type);
      if (set) {
        for (const handler of [...set]) {
          (handler as EventHandler<unknown>)(args[0]);
        }
      }
    },
    clear(type) {
      if (type === undefined) {
        handlers.clear();
      } else {
        handlers.delete(type);
      }
    },
  };
}
