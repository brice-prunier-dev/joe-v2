/**
 * Change sets (plan-005 V12): operations written by the view editors and applied on a view
 * hierarchy.
 *
 * - `upd` with the selector `*` assigns `value` (a partial JSON) to the view at `path`,
 * - `upd` / `new` with a selector write a property, an item or an entry of the view at `path`,
 * - `del` removes the property, item or entry `selector` of the view at `path`,
 * - `new` without selector assigns a new root.
 *
 * Paths are document paths (`$>addresses>(sg-main)`): applying a change set on another view of
 * the same document gives the same state (round trip).
 */
import { readPath } from '../common/paths/path-resolver.js';
import type { ChangeOp, ChangeOperation, ChangeSet, IViewElement, Json } from '../common/types/index.js';
import { APPLY } from './internal.js';
import { ViewBase } from './view-base.js';

/** Build a change operation on the view `view`. */
export function changeOf(
  op: ChangeOp,
  view: IViewElement,
  selector: string | undefined,
  typeName: string,
  value: Json | undefined,
): ChangeOperation {
  const base = { path: view.$src.docPath, typeName, ...(selector === undefined ? {} : { selector }) };
  if (op === 'del') {
    return { op, ...base, ...(value === undefined ? {} : { value }) };
  }
  return { op, ...base, value: value ?? null };
}

/** Apply a change set on the document of `view`. */
export function applyChangeSet(view: IViewElement, changeset: ChangeSet): void {
  const root = view.$root();
  for (const change of changeset) {
    const target = readPath(root, change.path);
    if (!(target instanceof ViewBase)) {
      throw new Error(`Change set: no view at "${change.path}".`);
    }
    target[APPLY](change);
  }
}
