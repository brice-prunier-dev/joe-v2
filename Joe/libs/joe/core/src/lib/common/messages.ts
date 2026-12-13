/**
 * Error texts and element messages (plan-003 C9, C10).
 */
import { DEFAULT_ERROR_TEXTS, type ErrorTextFn } from './error-texts.js';
import { isFunction, isObject, isString } from './guards.js';
import type {
  ErrorEntries,
  IElementMessage,
  IValidationSummary,
  IViewElement,
  Json,
  JsonObject,
  MessageSeverity,
  ValidationErrors,
} from './types/index.js';

// ─── Error texts ─────────────────────────────────────────────────────────────

const registry = new Map<string, ErrorTextFn>();

/**
 * Register the text of an error (it overrides a built-in text).
 * @returns a function removing the registration.
 */
export function registerErrorText(errorId: string, text: ErrorTextFn): () => void {
  registry.set(errorId, text);
  return () => {
    if (registry.get(errorId) === text) {
      registry.delete(errorId);
    }
  };
}

/** Human readable text of an error. */
export function errorText(errorId: string, args?: Json): string {
  const text = registry.get(errorId) ?? DEFAULT_ERROR_TEXTS[errorId];
  if (text === undefined) {
    return `Missing register message: ${errorId} with ${JSON.stringify(args ?? {}, null, 2)}`;
  }
  return text(isObject(args) && !Array.isArray(args) ? (args as JsonObject) : {});
}

/** Texts of all the errors of a target, separated by `, `; `undefined` when there is no error. */
export function errorsText(entries: ErrorEntries | undefined): string | undefined {
  if (entries === undefined) {
    return undefined;
  }
  const texts = Object.entries(entries).map(([errorId, args]) => errorText(errorId, args));
  return texts.length === 0 ? undefined : texts.join(', ');
}

/**
 * Text of an error payload of any shape: a string, an `Error`, an object with an `error`,
 * `message` or `data` member, or a function returning one of them.
 *
 * @returns the text truncated to `maxLength` characters, `undefined` for an empty payload.
 */
export function toErrorText(payload: unknown, maxLength = 100): string | undefined {
  if (payload === undefined || payload === null || payload === '' || payload === false) {
    return undefined;
  }
  if (isString(payload)) {
    return payload.substring(0, maxLength);
  }
  if (isFunction(payload)) {
    return toErrorText((payload as () => unknown)(), maxLength);
  }
  if (isObject(payload)) {
    for (const member of ['error', 'message', 'data']) {
      const value = payload[member];
      if (value) {
        return toErrorText(value, maxLength);
      }
    }
  }
  return (JSON.stringify(payload) ?? String(payload)).substring(0, maxLength);
}

/**
 * `Error` of an error payload of any shape (see {@link toErrorText}).
 * @returns `undefined` for a `null` or `undefined` payload.
 */
export function toError(payload: unknown): Error | undefined {
  if (payload === undefined || payload === null) {
    return undefined;
  }
  if (payload instanceof Error) {
    return payload;
  }
  if (isString(payload)) {
    return new Error(payload);
  }
  if (!isObject(payload)) {
    return new Error(String(payload));
  }
  const { error, data, message } = payload;
  if (error) {
    if (isString(error)) {
      return new Error(error);
    }
    const detail = isObject(error) ? error['detail'] : undefined;
    return isString(detail) ? new Error(detail) : toError(error);
  }
  if (data) {
    return toError(data);
  }
  if (isString(message)) {
    return new Error(message);
  }
  return new Error('Unknown Error');
}

// ─── Element messages ────────────────────────────────────────────────────────

/** Create an immutable element message. */
export function elementMessage(
  msg: string,
  path: string,
  qualifier: string,
  type: MessageSeverity = 'error',
): IElementMessage {
  return Object.freeze({ msg, path, qualifier, type });
}

/**
 * Message container, ex. all the errors of an element hierarchy.
 */
export class ValidationSummary implements IValidationSummary {
  #messages: IElementMessage[] = [];

  get messages(): readonly IElementMessage[] {
    return this.#messages;
  }

  /** No message has the `error` severity. */
  get isValid(): boolean {
    return !this.#messages.some((message) => message.type === 'error');
  }

  get hasMessages(): boolean {
    return this.#messages.length > 0;
  }

  clear(): this {
    this.#messages = [];
    return this;
  }

  push(message: IElementMessage): this {
    this.#messages.push(message);
    return this;
  }

  /** Add one error message per error of `errors` (the message path is the error target). */
  fillErrors(errors: ValidationErrors): this {
    for (const [target, entries] of Object.entries(errors)) {
      for (const [errorId, args] of Object.entries(entries ?? {})) {
        this.push(elementMessage(errorText(errorId, args), target, errorId));
      }
    }
    return this;
  }

  /** Add the validation errors of a view hierarchy, as written by its type. */
  fillFromView(view: IViewElement): this {
    view.$src.type.fillValidationSummary(view.$validation.errors, this, view.$src.docPath);
    return this;
  }
}
