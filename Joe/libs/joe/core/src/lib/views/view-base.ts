/**
 * Base class of the views (plan-005 V3): hierarchy, tracking, notifications, validation, editing
 * session and release, shared by `ObjectView`, `ListView` and `MapView`.
 */
import { PATH_ROOT, PATH_UNASSIGNED } from '../common/constants.js';
import { isBlank, isObject } from '../common/guards.js';
import { clearInfo, getInfo, isPrepared, isViewElement, linkInfo } from '../common/metadata.js';
import { createSignal } from '../common/reactivity.js';
import type {
  ChangeOperation,
  ChangeSet,
  ElementNotification,
  ElementType,
  IElementInfo,
  IValidationState,
  IViewEditor,
  IViewElement,
  Json,
  ReadableValue,
  ValidationScope,
  WritableValue,
} from '../common/types/index.js';
import type { ValidationState } from '../common/validation.js';
import { propagateToParents } from '../typedefs/validation-tree.js';
import {
  APPLY,
  CHILD_VIEWS,
  CLOSE_EDIT,
  COMMIT,
  RELINK,
  ROLLBACK,
  SET_PARENT,
  WRITE_CHANGES,
} from './internal.js';

/** Element type held by a view info: a polymorphic type is resolved first. */
export type ViewType = IElementInfo['type'];

/** Editor of a view, as the views use it. */
export type ViewEditorBase = IViewEditor & {
  /** The view (excluding its children) is modified. */
  isDirty(property?: string): boolean;
};

type Refreshable = { $refreshChild(selector: string, data: unknown): void };

/**
 * Base class of the views.
 *
 * - **Hierarchy**: `$parent()` is the parent view (the view itself when root); the paths are kept
 *   by the shared {@link IElementInfo} (`$src`).
 * - **Tracking** (V16): a view follows its parent unless frozen (`$tracking = false`); a frozen
 *   view neither validates nor notifies, and enabling it again revalidates it (`enforceState`).
 * - **Editing**: the first change creates an editor and switches the ancestors to edit mode;
 *   `$endEdit()` and `cancelEdit()` apply to the whole document by default.
 * - **Release** (V17): a released view throws on any access to its source.
 */
export abstract class ViewBase<T = unknown> implements IViewElement<T> {
  #src: IElementInfo<T>;
  #parent: IViewElement | undefined;
  #tracking: boolean | undefined;
  #released = false;
  #editor: ViewEditorBase | undefined;
  readonly #validation: ValidationState;
  readonly #version: WritableValue<number> = createSignal(0);

  protected constructor(type: ElementType, data: unknown, parent: IViewElement | undefined, validation: ValidationState) {
    if (isViewElement(data)) {
      throw new Error(`${type.title}: a view cannot be the source of another view (use $clone()).`);
    }
    const source = isBlank(data) ? type.defaultValue() : data;
    if (!isObject(source)) {
      throw new Error(`${type.title}: the source of a view must be an object or an array.`);
    }
    if (!isPrepared(source)) {
      if (parent === undefined) {
        type.prepare(source, undefined, PATH_ROOT);
      } else {
        type.prepare(source, parent, PATH_UNASSIGNED);
      }
    }
    const concrete = type.type === 'xobject' ? type.resolve(source) : type;
    this.#src = linkInfo(source, this, concrete) as IElementInfo<T>;
    this.#parent = parent;
    this.#validation = validation;
  }

  // ─── State ─────────────────────────────────────────────────────────────────

  get $src(): IElementInfo<T> {
    if (this.#released) {
      throw new Error('This view has been released.');
    }
    return this.#src;
  }

  get $validation(): IValidationState<T> {
    return this.#validation as unknown as IValidationState<T>;
  }

  get $versionS(): ReadableValue<number> {
    return this.#version;
  }

  get $editor(): IViewEditor | undefined {
    return this.#editor;
  }

  get $isEditing(): boolean {
    return this.#editor !== undefined;
  }

  /** The view is editing, touched and valid. */
  get $canSave(): boolean {
    return this.#editor !== undefined && this.#editor.isTouched() && !this.#validation.withError();
  }

  get $tracking(): boolean {
    return this.#tracking ?? this.#parent?.$tracking ?? true;
  }

  /** `false` freezes the view and its children; `true` follows the parent again (and revalidates). */
  set $tracking(value: boolean) {
    const was = this.$tracking;
    this.#tracking = value ? undefined : false;
    if (!was && this.$tracking) {
      this.$validate('enforceState');
    }
  }

  /** Editor of the view, typed for the subclasses. */
  protected get editor(): ViewEditorBase | undefined {
    return this.#editor;
  }

  /** The view as an untyped view element (`IValidationState<T>` is invariant in `T`). */
  protected get self(): IViewElement {
    return this as unknown as IViewElement;
  }

  /** Element type of the view. */
  protected get type(): ViewType {
    return this.$src.type;
  }

  // ─── Hierarchy ─────────────────────────────────────────────────────────────

  $isRoot(): boolean {
    return this.#parent === undefined;
  }

  $parent(): IViewElement {
    return this.#parent ?? this.self;
  }

  $root(): IViewElement {
    let view: IViewElement = this.self;
    while (!view.$isRoot()) {
      view = view.$parent();
    }
    return view;
  }

  /** Attach the view to `parent` at `path`, or detach it. */
  [SET_PARENT](parent: IViewElement | undefined, path: string = PATH_UNASSIGNED): void {
    this.#parent = parent;
    if (parent === undefined) {
      this.$src.unsetParent();
    } else {
      parent.$src.setParentChildView(this.self, path);
    }
  }

  // ─── Notifications ─────────────────────────────────────────────────────────

  /**
   * Route a notification (V23):
   * - `editing` / `silentEditing`: the editor is created and the parents switch to edit mode
   *   (`editing` is raised, `silentEditing` is not),
   * - `endEdit` / `cancelEdit`: raised by the view closing its session,
   * - `dataChanged` / `validation`: raised, then bubbled to the parent (tracking views only).
   *
   * Raising increments `$versionS` and calls the view model of the element, if any.
   */
  $notify(event: ElementNotification): void {
    switch (event) {
      case 'editing':
      case 'silentEditing':
        if (this.#editor === undefined) {
          this.#editor = this.createEditor();
          this.#parent?.$notify(event);
          if (event === 'editing') {
            this.#raise(event);
          }
        }
        return;
      case 'endEdit':
      case 'cancelEdit':
        this.#raise(event);
        return;
      default:
        if (this.$tracking) {
          this.#raise(event);
          this.#parent?.$notify(event);
        }
    }
  }

  #raise(event: ElementNotification): void {
    if (!this.$tracking) {
      return;
    }
    this.#version.update((version) => version + 1);
    getInfo(this)?.viewmodel?.notifyChanges({ type: event, source: this });
  }

  // ─── Validation ────────────────────────────────────────────────────────────

  /**
   * Validate the view with its type, write its errors on the parent views (plan-004 T18), then
   * raise `validation` (not for a `property` scope, nor for an already computed `state`).
   * A frozen view returns its state as is.
   */
  $validate(scope: ValidationScope = 'state', scopeRef?: unknown): IValidationState<T> {
    if (!this.$tracking) {
      return this.$validation;
    }
    const computed = this.#validation.initialized;
    this.type.validate(this, scope, scopeRef);
    propagateToParents(this.self);
    if (scope !== 'property' && (scope !== 'state' || !computed)) {
      this.$notify('validation');
    }
    return this.$validation;
  }

  /** Asynchronous validation: object views run their asynchronous rules (V13). */
  $validateAsync(_property?: string): Promise<IValidationState<T>> {
    return Promise.resolve(this.$validate());
  }

  /** Freeze the view; the returned function restores its tracking (and revalidates it). */
  protected freeze(): () => void {
    const saved = this.#tracking;
    this.#tracking = false;
    return () => {
      this.#tracking = saved;
      if (this.$tracking) {
        this.$validate('enforceState');
      }
    };
  }

  // ─── Editing ───────────────────────────────────────────────────────────────

  /**
   * Switch the view (and its parents) to edit mode.
   * @param forceTracking enable the tracking first.
   * @param doNotification raise `editing` (default) or switch silently.
   */
  $edit(forceTracking = false, doNotification = true): IViewEditor {
    if (forceTracking) {
      this.$tracking = true;
    }
    this.$notify(doNotification ? 'editing' : 'silentEditing');
    return this.#editor as IViewEditor;
  }

  /** End the editing session of the document (of this branch when `local`). */
  $endEdit(local = false, raiseNotif = true): void {
    const editor = this.#editor ?? (local ? undefined : this.$root().$editor);
    editor?.endEdit(local, raiseNotif);
  }

  /** Commit (`endEdit`) or roll back (`cancelEdit`) the branch, then raise the event. */
  [CLOSE_EDIT](event: 'endEdit' | 'cancelEdit', raiseNotif: boolean): void {
    if (event === 'endEdit') {
      this[COMMIT]();
    } else {
      this[ROLLBACK]();
      if (this.$tracking) {
        this.$validate('enforceState');
      }
    }
    if (raiseNotif) {
      this.$notify(event);
    }
  }

  /** Commit the editing children first, then the view changes (V11). */
  [COMMIT](): void {
    if (this.#editor === undefined) {
      return;
    }
    for (const child of this[CHILD_VIEWS]()) {
      if (child.$isEditing) {
        child[COMMIT]();
      }
    }
    this.commitChanges();
    this.#editor = undefined;
  }

  /** Restore the view, then roll back the children it held before and after the restore. */
  [ROLLBACK](): void {
    if (this.#editor === undefined) {
      return;
    }
    const before = this[CHILD_VIEWS]();
    this.rollbackChanges();
    this.#editor = undefined;
    for (const child of new Set([...before, ...this[CHILD_VIEWS]()])) {
      child[ROLLBACK]();
    }
  }

  // ─── Refresh ───────────────────────────────────────────────────────────────

  /**
   * Replace the source of the view (V18). A child view refreshes its entry in its parent.
   * @param keepChanges re-apply the pending changes on the new source.
   */
  $refresh(data: unknown, keepChanges = false): void {
    if (!this.$isRoot()) {
      (this.$parent() as unknown as Refreshable).$refreshChild(this.$src.path, data);
      return;
    }
    const changes: ChangeSet = [];
    if (keepChanges) {
      this.#editor?.writeChangeSet(changes);
    }
    this[ROLLBACK]();
    this[RELINK](data, undefined, PATH_ROOT);
    if (changes.length > 0) {
      this.$edit(false, false).applyChangeSet(changes);
    }
    this.$validate('enforceState');
    this.$notify('dataChanged');
  }

  /** Replace the source JSON: the child views are rebuilt, the view instance is kept. */
  [RELINK](data: unknown, parent: IViewElement | undefined, path: string): void {
    if (!isObject(data) || isViewElement(data)) {
      throw new Error(`${this.type.title}: a view can only be refreshed with JSON data.`);
    }
    const previous = this.$src;
    const type = previous.type;
    this.releaseChildren();
    if (previous.obj !== data) {
      type.unprepare(previous.obj);
    }
    type.prepare(data, parent, parent === undefined ? PATH_ROOT : path);
    const info = linkInfo(data, this, type) as IElementInfo<T>;
    info.viewmodel ??= previous.viewmodel;
    this.#src = info;
    if (parent !== undefined) {
      this[SET_PARENT](parent, path);
    }
    this.#validation.clear();
    this.buildChildren();
  }

  // ─── Release ───────────────────────────────────────────────────────────────

  /** Release the view and its children: any later access throws. */
  $release(): void {
    if (this.#released) {
      return;
    }
    for (const child of this[CHILD_VIEWS]()) {
      child.$release();
    }
    this.releaseChildren();
    clearInfo(this);
    this.#editor = undefined;
    this.#released = true;
  }

  // ─── JSON ──────────────────────────────────────────────────────────────────

  $asString(): string {
    return JSON.stringify(this.$json());
  }

  abstract $json(): Json;
  abstract $children(): Record<string, IViewElement> | IViewElement[] | undefined;
  abstract $clone(parent?: IViewElement): IViewElement<T>;

  // ─── Subclass hooks ────────────────────────────────────────────────────────

  /** Editor of the view (created on the first change). */
  protected abstract createEditor(): ViewEditorBase;
  /** Write the changes of the editor into the source JSON (the children are committed). */
  protected abstract commitChanges(): void;
  /** Restore the view state from the source JSON (the children are rolled back next). */
  protected abstract rollbackChanges(): void;
  /** Forget the child views (they are released by the caller). */
  protected abstract releaseChildren(): void;
  /** Build the child views from the source JSON (after a relink). */
  protected abstract buildChildren(): void;

  abstract [CHILD_VIEWS](): ViewBase[];
  abstract [WRITE_CHANGES](changeset: ChangeSet): void;
  abstract [APPLY](change: ChangeOperation): void;
}
