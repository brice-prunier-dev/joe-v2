/**
 * Members shared by the views and their editors, keyed by symbols: they are not part of the
 * public view contracts (`IViewElement`, `IObjectViewOps`...).
 */
import { isObject } from '../common/guards.js';
import { isViewElement } from '../common/metadata.js';
import type { Json } from '../common/types/index.js';
import { clone } from '../common/utils.js';

/** Apply one change operation on the view (`ChangeOperation`). */
export const APPLY: unique symbol = Symbol('joe.view.apply');
/** Child views currently held by the view. */
export const CHILD_VIEWS: unique symbol = Symbol('joe.view.children');
/** Close the editing session of the view branch: commit (`endEdit`) or rollback (`cancelEdit`). */
export const CLOSE_EDIT: unique symbol = Symbol('joe.view.closeEdit');
/** Write the editor changes of the view branch into the source JSON. */
export const COMMIT: unique symbol = Symbol('joe.view.commit');
/** Replace the source JSON of the view, keeping the view instance. */
export const RELINK: unique symbol = Symbol('joe.view.relink');
/** Restore the view branch from its source JSON. */
export const ROLLBACK: unique symbol = Symbol('joe.view.rollback');
/** Attach the view to a parent view (or detach it). */
export const SET_PARENT: unique symbol = Symbol('joe.view.setParent');
/** Write the change operations of the view branch. */
export const WRITE_CHANGES: unique symbol = Symbol('joe.view.writeChanges');

/** Value stored in the source JSON for a view member: the source of a view, the value otherwise. */
export function sourceOf(value: unknown): unknown {
  return isViewElement(value) ? value.$src.obj : value;
}

/** JSON of a view member: the `$json()` of a view, a copy of an object, the value otherwise. */
export function jsonOf(value: unknown): Json {
  if (isViewElement(value)) {
    return value.$json();
  }
  return (isObject(value) ? clone(value) : value) as Json;
}
