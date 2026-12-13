/**
 * Built-in error texts (plan-004 T13): the texts of every error identifier written by the Joe
 * types. `errorText()` falls back to this table when no text is registered.
 *
 * The argument names are the ones the types write (ex. `minexclusive`, `actualLength`).
 */
import type { JsonObject } from './types/index.js';

/** Turns the arguments of an error into a human readable text. */
export type ErrorTextFn = (args: JsonObject) => string;

const text = (value: unknown): string =>
  typeof value === 'string' ? value : JSON.stringify(value);

const list = (value: unknown): string => (Array.isArray(value) ? value.map(text).join(', ') : text(value));

/** Built-in texts, by error identifier. */
export const DEFAULT_ERROR_TEXTS: Readonly<Record<string, ErrorTextFn>> = Object.freeze({
  // Any type
  _required: () => 'Required!',
  _badtype: (args) =>
    args['subtypedef'] === undefined
      ? `Should be a ${text(args['typedef'])} !`
      : `Should be a ${text(args['typedef'])} ${text(args['subtypedef'])}!`,

  // String
  _strMinlength: (args) =>
    `Should be at least ${text(args['minlength'])} chars long! (current length: ${text(args['actualLength'])})`,
  _strMaxlength: (args) =>
    `Should not be more than ${text(args['maxlength'])} chars long! (current length: ${text(args['actualLength'])})`,
  _strPattern: (args) => `Should match ${text(args['patternModel'] ?? args['pattern'])} pattern!`,
  _strEnum: (args) => `Should be one of ${list(args['enum'])}!`,

  // Number
  _numPattern: (args) => `Should be a ${text(args['model'])}!`,
  _numMinimum: (args) => `Should be greater or equal to ${text(args['minimum'])}!`,
  _numMinExclusive: (args) => `Should be greater than ${text(args['minexclusive'])}!`,
  _numMaximum: (args) => `Should be lower or equal to ${text(args['maximum'])}!`,
  _numMaxExclusive: (args) => `Should be lower than ${text(args['maxexclusive'])}!`,

  // Array & tuple
  _lstMinlength: (args) => `Required at least ${text(args['minlength'])} item(s)!`,
  _lstMaxlength: (args) => `Required at most ${text(args['maxlength'])} item(s)!`,
  _lstIndex: (args) => `${list(args['index'])}: not a unique identifier!`,
  _tplLength: (args) =>
    `Should hold ${text(args['length'])} item(s)! (currently: ${text(args['actualLength'])})`,

  // Map
  _mapMinlength: (args) => `Required at least ${text(args['minlength'])} item(s)!`,
  _mapMaxlength: (args) =>
    `Is bounded to a maximum of ${text(args['maxlength'])} item(s)! (currently: ${text(args['actualLength'])})`,
  _mapKey: (args) => `Invalid key(s): ${list(args['keys'])}!`,

  // Object
  asyncrule: (args) =>
    args['running'] === true
      ? 'Asynchronous validation is running...'
      : `Runtime Error: ${text(args['error'])}`,
  _indexrule: () => 'Is not unique...',
});
