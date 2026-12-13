import { expect, test } from '@playwright/test';
/**
 * View base: accessors, tracking, notifications, `$versionS`, release (plan-005 V3, V6, V7, V14,
 * V16, V17, V23).
 */
import {
  createSignal,
  createView,
  defineView,
  ObjectType,
  ObjectView,
  type ElementEvent,
  type IElementContext,
  type IViewElement,
  type Ref,
} from '@joe/core';
import { AddressView, getSociety_SG, SocietyNameType, SocietyNameView, SocietyType, SocietyView, STR_TYPE } from './fixtures.js';

function fakeContext(): IElementContext & { events: ElementEvent[] } {
  const events: ElementEvent[] = [];
  return {
    events,
    modelS: createSignal<Ref<unknown>>({ value: undefined }),
    notifyChanges: (event) => events.push(event),
  };
}

test.describe('Accessors (V6, V7)', () => {
  test('installs the accessors once, on the view class prototype', () => {
    const view = new SocietyNameView({ common: 'A', legal: 'B' });
    expect(Object.getOwnPropertyNames(view)).not.toContain('common');
    expect(Object.getOwnPropertyDescriptor(SocietyNameView.prototype, 'common')?.get).toBeDefined();
  });

  test('constructing a view does not assign the type viewctor (B19)', () => {
    type Tag = { label: string };
    const TagType = new ObjectType<Tag>({ type: 'object', title: 'Tag', properties: { label: STR_TYPE }, required: [] });
    class TagView extends ObjectView<Tag> {
      declare label: string;
      constructor(data?: unknown, parent?: IViewElement) {
        super(TagType, data, parent);
      }
    }
    new TagView({ label: 'x' });
    expect(TagType.viewctor).toBeUndefined();
    defineView(TagType, TagView);
    expect(createView(TagType, { label: 'y' })).toBeInstanceOf(TagView);
  });

  test('builds a generic view for a type without view class', () => {
    type Tag = { label: string };
    const TagType = new ObjectType<Tag>({ type: 'object', title: 'Tag', properties: { label: STR_TYPE }, required: [] });
    const view = createView<ObjectView<Tag> & Tag>(TagType, { label: 'x' });
    expect(view).toBeInstanceOf(ObjectView);
    expect(view.label).toBe('x');
    view.label = 'y';
    expect(view.$json()).toEqual({ label: 'y' });
  });

  test('rejects a data property declared without `declare`', () => {
    type Tag = { label: string };
    const TagType = new ObjectType<Tag>({ type: 'object', title: 'Tag', properties: { label: STR_TYPE }, required: [] });
    // What an ES2022 class field (`label = 'field';`, tsc define semantics) does after super().
    class BadView extends ObjectView<Tag> {
      constructor(data?: unknown, parent?: IViewElement) {
        super(TagType, data, parent);
        Object.defineProperty(this, 'label', { value: 'field', writable: true, enumerable: true, configurable: true });
      }
    }
    defineView(TagType, BadView);
    expect(() => createView(TagType, { label: 'x' })).toThrow(/declare label/);
  });
});

test.describe('Tracking (V16)', () => {
  test('a child follows its parent unless frozen', () => {
    const view = new SocietyView(getSociety_SG());
    expect(view.name.$tracking).toBe(true);
    view.$tracking = false;
    expect(view.name.$tracking).toBe(false);
    view.$tracking = true;
    view.name.$tracking = false;
    expect(view.name.$tracking).toBe(false);
    expect(view.$tracking).toBe(true);
  });
});

test.describe('Notifications (V14, V23)', () => {
  test('bubbles to the parents and the view model', () => {
    const view = new SocietyView(getSociety_SG());
    const context = fakeContext();
    view.$src.viewmodel = context;
    const version = view.$versionS();
    const nameVersion = view.name.$versionS();

    view.name.legal = 'X';

    expect(view.name.$versionS()).toBeGreaterThan(nameVersion);
    expect(view.$versionS()).toBeGreaterThan(version);
    expect(context.events.map((e) => e.type)).toEqual(expect.arrayContaining(['editing', 'dataChanged']));
    expect(context.events.every((e) => e.source === view)).toBe(true);

    view.$endEdit();
    expect(context.events.at(-1)?.type).toBe('endEdit');
  });

  test('silentEditing switches to edit mode without raising', () => {
    const view = new SocietyView(getSociety_SG());
    const context = fakeContext();
    view.$src.viewmodel = context;
    view.$edit(false, false);
    expect(view.$isEditing).toBe(true);
    expect(context.events).toEqual([]);
  });

  test('a frozen view does not notify', () => {
    const view = new SocietyView(getSociety_SG());
    const context = fakeContext();
    view.$src.viewmodel = context;
    view.$tracking = false;
    view.oid = 'x';
    expect(context.events).toEqual([]);
  });
});

test.describe('Editors (V22)', () => {
  test('reports the change state of a member', () => {
    const view = new SocietyView(getSociety_SG());
    const main = view.addresses.$getByIndex('sg-main') as AddressView;
    main.city = 'LYON';
    view.addresses.$remove(view.addresses.$getByIndex('sg-grc') as AddressView);
    const editor = view.addresses.$editor;
    expect(editor?.changeState(main)).toBe('upd');
    expect(view.$editor?.changeState('addresses')).toBe('upd');
    expect(main.$editor?.changeState('city')).toBe('upd');
    expect(main.$editor?.changeState('kind')).toBeUndefined();
    expect(view.$editor?.isTouched()).toBe(true);
    expect(view.$editor?.isDirty()).toBe(false);
    expect(view.$canSave).toBe(true);
  });
});

test.describe('Release (V17)', () => {
  test('a released view throws', () => {
    const view = new SocietyView(getSociety_SG());
    const name = view.name;
    view.$release();
    expect(() => view.oid).toThrow(/released/);
    expect(() => name.common).toThrow(/released/);
  });

  test('the JSON keeps its info once its view is released', () => {
    const sg = getSociety_SG();
    const view = new SocietyNameView(sg.name);
    view.$release();
    expect(SocietyNameType.validate(sg.name).isValid()).toBe(true);
    expect(SocietyType.prepare).toBeDefined();
  });
});
