import { expect, test } from '@playwright/test';
import {
  elementMessage,
  errorsText,
  errorText,
  registerErrorText,
  toError,
  toErrorText,
  ValidationSummary,
  type IElementInfo,
  type IViewElement,
  type ValidationErrors,
} from '@joe/core';

test.describe('error texts', () => {
  test('uses the built-in texts by default', () => {
    expect(errorText('_required')).toBe('Required!');
    expect(errorText('_badtype', { typedef: 'Map' })).toBe('Should be a Map !');
    expect(errorText('_badtype', { typedef: 'array', subtypedef: 'of string' })).toBe(
      'Should be a array of string!',
    );
  });

  test('registered texts override the built-in ones and can be removed', () => {
    const unregister = registerErrorText('_required', () => 'Mandatory');
    expect(errorText('_required')).toBe('Mandatory');
    unregister();
    expect(errorText('_required')).toBe('Required!');
  });

  test('passes the error arguments', () => {
    const unregister = registerErrorText('_min', (args) => `min ${String(args['min'])}`);
    expect(errorText('_min', { min: 3 })).toBe('min 3');
    unregister();
  });

  test('reports a missing text', () => {
    expect(errorText('_unknown', { a: 1 })).toContain('Missing register message: _unknown');
  });

  test('errorsText joins the texts of a target', () => {
    expect(errorsText({ _required: { required: true }, _badtype: { typedef: 'X' } })).toBe(
      'Required!, Should be a X !',
    );
    expect(errorsText({})).toBeUndefined();
    expect(errorsText(undefined)).toBeUndefined();
  });
});

test.describe('toErrorText', () => {
  test('reads strings, nested members and functions', () => {
    expect(toErrorText('boom')).toBe('boom');
    expect(toErrorText({ error: { message: 'nested' } })).toBe('nested');
    expect(toErrorText({ data: 'data' })).toBe('data');
    expect(toErrorText(new Error('err'))).toBe('err');
    expect(toErrorText(() => 'lazy')).toBe('lazy');
    expect(toErrorText({ code: 1 })).toBe('{"code":1}');
    expect(toErrorText(undefined)).toBeUndefined();
  });

  test('truncates to maxLength', () => {
    expect(toErrorText('x'.repeat(150))).toHaveLength(100);
    expect(toErrorText('abcdef', 3)).toBe('abc');
  });
});

test.describe('toError', () => {
  test('converts payloads to errors (B8)', () => {
    const err = new Error('same');
    expect(toError(err)).toBe(err);
    expect(toError('boom')?.message).toBe('boom');
    expect(toError({ error: 'server' })?.message).toBe('server');
    expect(toError({ error: { detail: 'detail' } })?.message).toBe('detail');
    expect(toError({ error: { message: 'inner' } })?.message).toBe('inner');
    expect(toError({ data: { message: 'data' } })?.message).toBe('data');
    expect(toError({ message: 'msg' })?.message).toBe('msg');
    expect(toError({})?.message).toBe('Unknown Error');
    expect(toError(404)?.message).toBe('404');
    expect(toError(null)).toBeUndefined();
  });
});

test.describe('element messages', () => {
  test('elementMessage creates a frozen message', () => {
    const message = elementMessage('Required!', '$>name', '_required');
    expect(message).toEqual({ msg: 'Required!', path: '$>name', qualifier: '_required', type: 'error' });
    expect(Object.isFrozen(message)).toBe(true);
  });

  test('ValidationSummary derives isValid from the message severities', () => {
    const summary = new ValidationSummary();
    expect(summary.isValid).toBe(true);
    expect(summary.hasMessages).toBe(false);

    summary.push(elementMessage('note', '$', 'x', 'warning'));
    expect(summary.isValid).toBe(true);
    expect(summary.hasMessages).toBe(true);

    summary.push(elementMessage('bad', '$', 'y'));
    expect(summary.isValid).toBe(false);

    summary.clear();
    expect(summary.messages).toEqual([]);
    expect(summary.isValid).toBe(true);
  });

  test('fillErrors adds one message per error', () => {
    const errors: ValidationErrors = {
      _: { _badtype: { typedef: 'Person' } },
      name: { _required: { required: true } },
    };
    const summary = new ValidationSummary().fillErrors(errors);
    expect(summary.messages).toEqual([
      { msg: 'Should be a Person !', path: '_', qualifier: '_badtype', type: 'error' },
      { msg: 'Required!', path: 'name', qualifier: '_required', type: 'error' },
    ]);
  });

  test('fillFromView delegates to the view type', () => {
    const errors: ValidationErrors = { name: { _required: { required: true } } };
    const calls: unknown[][] = [];
    const fill = (e: ValidationErrors, s: ValidationSummary, path: string) => {
      calls.push([e, s, path]);
      s.push(elementMessage('from type', path, Object.keys(e)[0] ?? ''));
      return s;
    };
    const view = {
      $src: { docPath: '$>person', type: { fillValidationSummary: fill } } as unknown as IElementInfo,
      $validation: { errors },
    } as unknown as IViewElement;

    const summary = new ValidationSummary().fillFromView(view);

    expect(calls).toEqual([[errors, summary, '$>person']]);
    expect(summary.messages[0]?.path).toBe('$>person');
  });
});
