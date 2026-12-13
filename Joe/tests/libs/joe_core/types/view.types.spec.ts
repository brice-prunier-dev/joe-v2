import { expect, test } from '@playwright/test';
import { createSignal } from '@joe/core';
import type {
  ChangeOperation,
  ChangeSet,
  ElementEvent,
  IElementContext,
  IListViewOps,
  IMapViewOps,
  IObjectViewOps,
  IViewEditor,
  IViewElement,
  Ref,
} from '@joe/core';
import { accepts, assertType, type Equals } from './type-assert.js';

/** String keys of `T` that do not start with `$`. */
type NonJoeKeys<T> = Exclude<keyof T & string, `$${string}`>;

test.describe('view.types', () => {
  test('ChangeOperation is discriminated by op', () => {
    const changes: ChangeSet = [
      { op: 'new', path: '$', typeName: 'Person', value: { name: 'Doe' } },
      { op: 'upd', path: '$', selector: '*', typeName: 'Scalar', value: { age: 41 } },
      { op: 'del', path: '$', selector: 'address', typeName: 'Address' },
    ];
    // @ts-expect-error an update requires a value
    accepts<ChangeOperation>({ op: 'upd', path: '$', typeName: 'Scalar' });
    // @ts-expect-error unknown operation
    accepts<ChangeOperation>({ op: 'none', path: '$', typeName: 'Scalar', value: 1 });

    const withValue = changes.filter((c) => c.op !== 'del').map((c) => c.value);
    expect(withValue).toEqual([{ name: 'Doe' }, { age: 41 }]);
  });

  test('ElementEvent is discriminated by type', () => {
    const describe = (event: ElementEvent): string => {
      switch (event.type) {
        case 'dataChanged':
        case 'validation':
        case 'editing':
        case 'silentEditing':
        case 'cancelEdit':
        case 'endEdit':
          return 'element';
        case 'startOfOperation':
        case 'endOfOperation':
        case 'stateChanged':
        case 'loaded':
        case 'refresh':
        case 'custom':
          return 'model';
        default: {
          const exhaustive: never = event;
          return exhaustive;
        }
      }
    };
    // @ts-expect-error unknown notification
    accepts<ElementEvent>({ type: 'unknown' });
    expect(describe({ type: 'loaded', source: 1 })).toBe('model');
    expect(describe({ type: 'endEdit' })).toBe('element');
  });

  test('IElementContext publishes its model through modelS', () => {
    type Model = { count: number };
    const model: Model = { count: 0 };
    const events: ElementEvent[] = [];
    const modelS = createSignal<Ref<Model>>({ value: model });
    const context: IElementContext<Model> = {
      modelS,
      notifyChanges: (event) => {
        events.push(event);
        model.count++;
        modelS.set({ value: model });
      },
    };

    context.notifyChanges({ type: 'dataChanged', source: model });
    expect(context.modelS().value.count).toBe(1);
    expect(events).toHaveLength(1);
  });

  test('view element members are all prefixed by $ (IViewEditor excepted)', () => {
    assertType<Equals<NonJoeKeys<IViewElement>, never>>();
    assertType<Equals<NonJoeKeys<IObjectViewOps>, never>>();
    assertType<Equals<NonJoeKeys<IListViewOps<string>>, never>>();
    assertType<Equals<NonJoeKeys<IMapViewOps<string>>, never>>();
    // IViewEditor is aggregated by a view element: it keeps plain member names.
    accepts<keyof IViewEditor>('endEdit');
    // @ts-expect-error IViewEditor members are not $-prefixed
    accepts<keyof IViewEditor>('$endEdit');
    expect(true).toBe(true);
  });
});
