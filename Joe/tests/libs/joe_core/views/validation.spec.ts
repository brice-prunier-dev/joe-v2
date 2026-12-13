import { expect, test } from '@playwright/test';
/**
 * Validation of views, ported from `Joe-Old/joe-fx/test/validations.test.ts` (plan-005 V13).
 */
import { ObjectType, ObjectView, ValidationSummary, type IViewElement } from '@joe/core';
import { AddressView, getSociety_SG, SocietyType, SocietyView, STR_TYPE } from './fixtures.js';

const NEW_ADDRESS = {
  oid: 'sg-new',
  kind: 'new',
  city: 'PARIS',
  num: 6,
  street: 'rue new',
  info: { region: 'test' },
};

test.describe('Validation on views (ported)', () => {
  test('editing a view does not change the validation of its JSON source', () => {
    const sg = getSociety_SG();
    const view = new SocietyView(sg);
    (view.addresses.$getByIndex('sg-main') as AddressView).city = '';
    expect(SocietyType.validate(sg).withError()).toBe(false);
  });

  test('is valid once the invalid child address is removed', () => {
    const view = new SocietyView(getSociety_SG());
    const main = view.addresses.$getByIndex('sg-main') as AddressView;
    main.city = '';
    expect(view.$validation.withError()).toBe(true);
    view.addresses.$remove(main);
    expect(view.$validate().withError()).toBe(false);
  });

  test('parents receive the errors of an invalid child address', () => {
    const view = new SocietyView(getSociety_SG());
    const main = view.addresses.$getByIndex('sg-main') as AddressView;
    main.city = '';
    expect(view.$validation.withError()).toBe(true);
    expect(main.$validation.isValid('city')).toBe(false);
    expect(view.addresses.$validation.errors).toHaveProperty(['(sg-main)', 'city']);
    expect(view.$validation.errors).toHaveProperty(['addresses', '(sg-main)', 'city']);
  });

  test('is invalid with more than 4 addresses', () => {
    const view = new SocietyView(getSociety_SG());
    const address = view.addresses.$newChild<AddressView>();
    address.$assign(NEW_ADDRESS);
    view.addresses.$add(address);
    expect(view.$validation.withError()).toBe(true);
    expect(view.addresses.$validation.errors._).toHaveProperty('_lstMaxlength');
  });

  test('fills a validation summary from the view errors', () => {
    const view = new SocietyView(getSociety_SG());
    view.oid = 'sg[test]';
    const address = view.addresses.$newChild<AddressView>();
    address.$assign(NEW_ADDRESS);
    view.addresses.$add(address);
    const summary = SocietyType.fillValidationSummary(view.$validation.errors, new ValidationSummary(), '$');
    expect(summary.hasMessages).toBe(true);
  });

  test('publishes the parent errors through errorsS', () => {
    const view = new SocietyView(getSociety_SG());
    view.$validate();
    const before = view.$validation.errorsS();
    (view.addresses.$getByIndex('sg-main') as AddressView).city = '';
    expect(view.$validation.errorsS()).not.toBe(before);
  });

  test('a frozen view does not validate', () => {
    const view = new SocietyView(getSociety_SG());
    view.$tracking = false;
    (view.addresses.$getByIndex('sg-main') as AddressView).city = '';
    expect(view.$validation.withError()).toBe(false);
    view.$tracking = true;
    expect(view.$validation.withError()).toBe(true);
  });

  test('$validateAsync awaits the asynchronous rules', async () => {
    type Code = { code: string };
    const CodeType = new ObjectType<Code>({
      type: 'object',
      title: 'Code',
      properties: { code: STR_TYPE },
      required: ['code'],
      asyncRules: {
        code: async (c) => (c.code === 'taken' ? { _taken: true } : undefined),
      },
    });
    class CodeView extends ObjectView<Code> {
      declare code: string;
      constructor(data?: unknown, parent?: IViewElement) {
        super(CodeType, data, parent);
      }
    }
    const view = new CodeView({ code: 'taken' });
    const state = await view.$validateAsync('code');
    expect(state.errors).toHaveProperty(['code', '_taken']);
    view.code = 'free';
    expect((await view.$validateAsync('code')).isValid()).toBe(true);
  });
});
