/**
 * Helpers shared by the element types: validation states, rules, propagation to the parent views,
 * validation summaries and element preparation (plan-004 T9, T18).
 */
import { PATH_ROOT } from '../common/constants.js';
import { isObject } from '../common/guards.js';
import { elementMessage, errorText } from '../common/messages.js';
import { clearInfo, ensureInfo, getInfo, isPrepared, isViewElement } from '../common/metadata.js';
import { joinPath } from '../common/paths/path-parser.js';
import type {
  ErrorEntries,
  IArrayType,
  IMapType,
  IObjectType,
  IPropertyHandler,
  IValidationSummary,
  IViewElement,
  ValidationErrors,
  ValidationRule,
  ValidationScope,
} from '../common/types/index.js';
import { isRequiredError, matchPrerequisites, ValidationState } from '../common/validation.js';

// ─── Validation states ───────────────────────────────────────────────────────

/** Scope of the children validation: `enforceState` is kept, any other scope becomes `state`. */
export function childScope(scope: ValidationScope): ValidationScope {
  return scope === 'enforceState' ? 'enforceState' : 'state';
}

/**
 * Validation state of a target: the `$validation` state of a view, otherwise a new state
 * (a JSON value has no state of its own).
 */
export function stateOf<S extends ValidationState>(target: unknown, create: () => S): S {
  if (isViewElement(target)) {
    const state = target.$validation;
    if (state instanceof ValidationState) {
      return state as S;
    }
  }
  return create();
}

/** Items of an array, or of an iterable (list view). */
export function itemsOf(target: unknown): readonly unknown[] | undefined {
  if (Array.isArray(target)) {
    return target;
  }
  if (isObject(target) && Symbol.iterator in target) {
    return Array.from(target as unknown as Iterable<unknown>);
  }
  return undefined;
}

/**
 * Entries of a map: the `[key, value]` iterator of a map view, otherwise the own enumerable keys,
 * Joe members (`$…`) excluded.
 */
export function entriesOf(target: object): [string, unknown][] {
  if (isViewElement(target) && Symbol.iterator in target) {
    return Array.from(target as unknown as Iterable<[string, unknown]>);
  }
  return Object.entries(target).filter(([key]) => !key.startsWith('$'));
}

/** Error entries of the element itself (`_`), collected during a validation pass. */
export type OwnErrors = Record<string, ErrorEntries[string]>;

/** Entries set by a rule, by state and target: they are removed before the rule runs again. */
const ruleResults = new WeakMap<ValidationState, Map<string, ErrorEntries | undefined>>();

/**
 * Run the rules of an element and write its own errors (`_`).
 *
 * - A target rule runs when its target and its prerequisites hold no error; its previous result is
 *   removed first, so that a fixed value clears the rule error.
 * - The `_` rule runs when its prerequisites hold no error; its result is merged with `own`.
 */
export function applyRules<T>(
  state: ValidationState,
  target: T,
  own: OwnErrors,
  rules: Readonly<Record<string, ValidationRule<T> | undefined>> | undefined,
): void {
  let selfErrors: ErrorEntries | undefined;
  if (rules !== undefined) {
    let previous = ruleResults.get(state);
    for (const [key, rule] of Object.entries(rules)) {
      if (rule === undefined) {
        continue;
      }
      if (key === '_') {
        selfErrors = matchPrerequisites(state.errors, rule.prerequisites) ? rule.rule(target) : undefined;
        continue;
      }
      const record = state.errors as Record<string, ErrorEntries | undefined>;
      if (previous?.has(key) === true) {
        if (record[key] === previous.get(key)) {
          state.setItemErrors(key, undefined);
        }
        previous.delete(key);
      }
      if (matchPrerequisites(state.errors, [key, ...(rule.prerequisites ?? [])])) {
        const result = rule.rule(target);
        state.setItemErrors(key, result);
        if (record[key] !== undefined) {
          previous ??= new Map();
          ruleResults.set(state, previous);
          previous.set(key, record[key]);
        }
      }
    }
  }
  state.setItemErrors('_', { ...own, ...selfErrors });
}

/** Errors of a child state as the error entries of its parent target. */
export function asEntries(errors: ValidationErrors | undefined): ErrorEntries | undefined {
  return errors as ErrorEntries | undefined;
}

// ─── Propagation ─────────────────────────────────────────────────────────────

/**
 * Write the errors of a view on its ancestors, up to the root (was `corelateValidationWithParents`).
 * Each parent state publishes the change (plan-004 T18).
 */
export function propagateToParents(view: IViewElement): void {
  let child = view;
  while (!child.$isRoot()) {
    const parent = child.$parent();
    if (parent === child) {
      return;
    }
    parent.$validation.setItemErrors(child.$src.path, asEntries(child.$validation.result()));
    child = parent;
  }
}

// ─── Summaries ───────────────────────────────────────────────────────────────

/** Push one message per error of `entries`. */
export function pushEntries(
  summary: IValidationSummary,
  entries: ErrorEntries | undefined,
  path: string,
  qualifier?: string,
): void {
  for (const [errorId, args] of Object.entries(entries ?? {})) {
    summary.push(elementMessage(errorText(errorId, args), path, qualifier ?? errorId));
  }
}

/**
 * Push the errors of a child value: the errors map of an element child is delegated to its type;
 * the errors of a scalar (or a required error) are pushed on the parent path, qualified by `target`.
 */
export function pushChildErrors(
  summary: IValidationSummary,
  handler: IPropertyHandler<unknown> | undefined,
  entries: ErrorEntries | undefined,
  parentPath: string,
  target: string,
): void {
  if (handler !== undefined && handler.kind !== 'scalar' && !isRequiredError(entries)) {
    const type = handler.def as IObjectType;
    type.fillValidationSummary(entries as ValidationErrors, summary, joinPath(parentPath, target));
  } else {
    pushEntries(summary, entries, parentPath, target);
  }
}

// ─── Preparation ─────────────────────────────────────────────────────────────

/** Element type an info can hold. */
export type LinkedType = IObjectType | IArrayType | IMapType;

/**
 * Link `obj` to its type info and to its parent (plan-003 C11).
 *
 * The parent is set when the info is created or detached; without parent, `obj` is a root.
 * @returns `obj` was not prepared yet (its children must be prepared).
 */
export function linkElement(type: LinkedType, obj: object, parent: unknown, path: string): boolean {
  const fresh = !isPrepared(obj);
  const info = ensureInfo(obj, type);
  if (fresh || info.detached) {
    if (parent === undefined || parent === null) {
      info.setPath(PATH_ROOT);
    } else {
      const parentInfo = getInfo(parent);
      if (parentInfo === undefined) {
        throw new Error(`${type.title}: the parent of "${path}" should be prepared first.`);
      }
      info.setParent(path, parentInfo);
    }
  }
  return fresh;
}

/** Release the info of `obj` once its children are unprepared. */
export function unlinkElement(obj: unknown, unprepareChildren: (obj: object) => void): void {
  if (!isObject(obj)) {
    return;
  }
  const info = getInfo(obj);
  if (info === undefined || info.obj !== obj) {
    return;
  }
  unprepareChildren(obj);
  info.release();
  clearInfo(obj);
}
