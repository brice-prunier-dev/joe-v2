/**
 * Base of the view editors: the `IViewEditor` session of a view (plan-005 V11, V22).
 */
import type { ChangeOp, ChangeSet } from '../../common/types/index.js';
import { applyChangeSet } from '../changeset.js';
import { CHILD_VIEWS, CLOSE_EDIT, WRITE_CHANGES } from '../internal.js';
import { ViewBase, type ViewEditorBase } from '../view-base.js';

/**
 * Editing session of a view. `endEdit()` and `cancelEdit()` close the session of the whole
 * document (root view) unless `localBranch` is true.
 */
export abstract class ViewEditor<V extends ViewBase = ViewBase> implements ViewEditorBase {
  protected constructor(protected readonly view: V) {}

  applyChangeSet(changeset: ChangeSet): void {
    applyChangeSet(this.view, changeset);
  }

  cancelEdit(localBranch = false, raiseNotif = true): void {
    this.#target(localBranch)[CLOSE_EDIT]('cancelEdit', raiseNotif);
  }

  endEdit(localBranch = false, raiseNotif = true): void {
    this.#target(localBranch)[CLOSE_EDIT]('endEdit', raiseNotif);
  }

  #target(localBranch: boolean): ViewBase {
    if (localBranch || this.view.$isRoot()) {
      return this.view;
    }
    const root = this.view.$root();
    return root instanceof ViewBase && root.$isEditing ? root : this.view;
  }

  abstract isDirty(property?: string): boolean;

  isPristine(): boolean {
    return !this.isTouched();
  }

  isTouched(): boolean {
    return this.isDirty() || this.view[CHILD_VIEWS]().some((child) => child.$editor?.isTouched() === true);
  }

  writeChangeSet(changeset: ChangeSet, _path?: readonly [string, string]): void {
    this.view[WRITE_CHANGES](changeset);
  }

  abstract changeState(member: unknown): ChangeOp | undefined;

  /** `upd` when the child view holds changes. */
  protected childState(member: unknown): ChangeOp | undefined {
    return member instanceof ViewBase && member.$editor?.isTouched() === true ? 'upd' : undefined;
  }
}
