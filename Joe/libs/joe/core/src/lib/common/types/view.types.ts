/**
 * Joe view types: view elements, editors, change sets, element context and events.
 *
 * Every getter, setter and method of a view element contract (`IViewElement`, `IObjectViewOps`,
 * `IListViewOps`, `IMapViewOps`) is prefixed by `$`: Joe behaviours are easy to identify and
 * never collide with data properties. Exception: the `Symbol.iterator` protocol of list views.
 * `IViewEditor`, `IElementInfo` and `IElementContext` are aggregated by a view element and keep
 * plain member names.
 *
 * Type-only module: it must not contain runtime code.
 */
import type {
  DeepPartial,
  IValidationState,
  Json,
  KeyOf,
  ReadableValue,
  Ref,
  Scalar,
  ValidationScope,
} from './core.types.js';
import type { ElementType, IArrayType, IMapType, IObjectType } from './typedef.types.js';

// ─── Change sets ─────────────────────────────────────────────────────────────

/** Change operation code: inserted, deleted or updated. */
export type ChangeOp = 'new' | 'del' | 'upd';

type ChangeOperationBase<K extends ChangeOp> = {
  readonly op: K;
  /** Joe path of the modified element. */
  readonly path: string;
  /** Property name or collection index. */
  readonly selector?: string;
  /** Type name of the modified element. */
  readonly typeName: string;
};

/**
 * Data modification, discriminated by `op`:
 * - `new`: `value` is the inserted JSON,
 * - `upd`: `value` is the new JSON value,
 * - `del`: `value` optionally keeps the deleted JSON.
 */
export type ChangeOperation =
  | (ChangeOperationBase<'new'> & { readonly value: Json })
  | (ChangeOperationBase<'upd'> & { readonly value: Json })
  | (ChangeOperationBase<'del'> & { readonly value?: Json });

/** List of {@link ChangeOperation} applied on a view between two states. */
export type ChangeSet = ChangeOperation[];

/** Collection modification cache of a view editor. */
export type EditCache<T> = {
  readonly deleted: T;
  readonly inserted: T;
  readonly modified: T;
};

// ─── Events ──────────────────────────────────────────────────────────────────

/** Notifications raised by a view element. */
export type ElementNotification =
  | 'dataChanged'
  | 'validation'
  | 'editing'
  | 'silentEditing'
  | 'cancelEdit'
  | 'endEdit';

/** Notifications raised by a model (view model). */
export type ModelNotification =
  | 'startOfOperation'
  | 'endOfOperation'
  | 'stateChanged'
  | 'dataChanged'
  | 'loaded'
  | 'refresh'
  | 'custom';

/** Element or model event, discriminated by `type`. */
export type ElementEvent = {
  [K in ElementNotification | ModelNotification]: { readonly type: K; readonly source?: unknown };
}[ElementNotification | ModelNotification];

/** Context (ex. a view model) receiving the events of the elements it publishes. */
export type IElementContext<V = unknown> = {
  /** Published model: a new `Ref` is set on each change. */
  readonly modelS: ReadableValue<Ref<V>>;

  notifyChanges(event: ElementEvent): void;
};

// ─── Element metadata ────────────────────────────────────────────────────────

/** Type & hierarchy metadata linked to a JSON element. */
export type IElementInfo<T = unknown> = {
  readonly attached: boolean;
  readonly detached: boolean;
  /** Joe path relative to the document root. */
  readonly docPath: string;
  readonly isRoot: boolean;
  readonly kind: 'object' | 'array' | 'map';
  readonly obj: T;
  readonly parent: IElementInfo | undefined;
  readonly path: string;
  readonly type: IArrayType | IObjectType | IMapType;
  viewmodel?: IElementContext;

  keyIndex(key: unknown): string;
  parentRelativePathInfo(): [string, string | undefined];
  release(): void;
  /** Change the type of the element (ex. a polymorphic value resolved to another object type). */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  retype(type: IArrayType | IObjectType<any> | IMapType): void;
  root(): IElementInfo;
  setParent(path: string, parent: IElementInfo): void;
  setParentChildView(view: IViewElement, path: string): void;
  setPath(path: string): void;
  unsetParent(): IElementInfo<T>;
  write(property: string, value: unknown): void;
};

// ─── Views ───────────────────────────────────────────────────────────────────

/**
 * Editing session of a view (object, list or map view).
 * Created when a view switches to edit mode, released on `endEdit()` or `cancelEdit()`.
 */
export type IViewEditor = {
  /** Apply a change set on the view. */
  applyChangeSet(changeset: ChangeSet): void;
  /**
   * Cancel the editing session: changes are dropped and the view reads its source again.
   * @param localBranch when false, the call is re-applied from the root element.
   */
  cancelEdit(localBranch?: boolean, raiseNotif?: boolean): void;
  /**
   * End the editing session: changes are applied to the source JSON.
   * @param localBranch when false, the call is re-applied from the root element.
   * @param raiseNotif when false, no notification is raised.
   */
  endEdit(localBranch?: boolean, raiseNotif?: boolean): void;
  /** The view (`'*'`, default) or the given property is modified. */
  isDirty(property?: string): boolean;
  /** The view is unchanged. */
  isPristine(): boolean;
  /** The view or any of its child views is modified. */
  isTouched(): boolean;
  /** Write the view changes into `changeset`. */
  writeChangeSet(changeset: ChangeSet, path?: readonly [string, string]): void;
  /**
   * Change state of a member: a property name (object view), an item (list view) or a key
   * (map view). `undefined` when the member is unchanged.
   */
  changeState(member: unknown): ChangeOp | undefined;
};

/** Options of `$assign`. */
export type AssignOptions = {
  /** Raise `dataChanged` once assigned (default `true`; nested assignments pass `false`). */
  readonly root?: boolean;
  /** Remove the members absent from the assigned value (list items, map entries, object properties). */
  readonly reset?: boolean;
};

/**
 * Members shared by any view element: a typed proxy over a JSON element.
 * A view element is an object view, a list view (array) or a map view (dictionary).
 */
// A bare `IViewElement` stands for any view: `IValidationState<T>` is invariant in `T`, so a typed
// view (`IViewElement<AddressData>`) would not be assignable to `IViewElement<unknown>`.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type IViewElement<T = any> = {
  readonly $canSave: boolean;
  /** Editor, set while the view is editing. */
  readonly $editor?: IViewEditor;
  readonly $isEditing: boolean;
  /** Metadata of the source JSON element. */
  readonly $src: IElementInfo<T>;
  /** Validation & notification are enabled. */
  $tracking: boolean;
  /** Validation state of the view (`_` key targets the view itself). */
  readonly $validation: IValidationState<T>;
  /** Version of the view, incremented on each notification it raises. */
  readonly $versionS: ReadableValue<number>;

  $asString(): string;
  $children(): Record<string, IViewElement> | IViewElement[] | undefined;
  /** New view of a copy of the current state (`parent` attaches it, detached otherwise). */
  $clone(parent?: IViewElement): IViewElement<T>;
  $edit(forceTracking?: boolean, doNotification?: boolean): IViewEditor;
  $endEdit(local?: boolean, raiseNotif?: boolean): void;
  $isRoot(): boolean;
  /** Current state as plain JSON. */
  $json(): Json;
  $notify(event: ElementNotification): void;
  /** Parent element, or the element itself when root. */
  $parent(): IViewElement;
  $release(): void;
  $root(): IViewElement;
  /**
   * Validate the view against its type: type validation, then rules, then async rules
   * (each step only when the previous one is valid).
   * @param scopeRef extra parameter required by the scope (ex. the property name for `property`).
   */
  $validate(scope?: ValidationScope, scopeRef?: unknown): IValidationState<T>;
  /**
   * Run the asynchronous rules of an object view (all of them, or the rule of `property`);
   * other views resolve to their validation state.
   */
  $validateAsync(property?: string): Promise<IValidationState<T>>;
};

/** Class building a view element. */
export type ViewConstructor<V extends IViewElement = IViewElement, D = unknown> = new (
  data?: D,
  parent?: IViewElement,
  type?: ElementType,
) => V;

/** Object view operations. */
export type IObjectViewOps<T = unknown> = {
  $assign(value: DeepPartial<T>, options?: AssignOptions): IObjectViewOps<T>;
  /** New detached view for the element property `property` (assign it to add it). */
  $newChild<U extends IViewElement>(property: KeyOf<T>, initData?: unknown): U;
  /** Replace the source of the view (a child view refreshes its entry in its parent). */
  $refresh(data: T, keepChanges?: boolean): void;
  $refreshChild(property: KeyOf<T>, data: unknown): void;
};

/** List view (array) operations. */
export type IListViewOps<T extends Scalar | IViewElement> = Iterable<T> & {
  readonly $containsScalars: boolean;
  /** Snapshot of the items (use it for `find`, `filter`, `map`...). */
  readonly $items: readonly T[];
  readonly $length: number;

  $assign(value: readonly unknown[], options?: AssignOptions): IListViewOps<T>;
  $at(index: number): T | undefined;
  /** Item whose index values are `values` (or the single selector `'(id)'`). */
  $getByIndex(...values: (string | number)[]): T | undefined;
  $indexOfPath(path: string): number;
  $newChild<U extends IViewElement>(initData?: unknown): U;
  $refresh(data: unknown[], keepChanges?: boolean): void;
  $refreshChild(selector: string, data: unknown): void;
  $add(input: T, index?: number): void;
  $remove(input: T): void;
  $removeAt(index: number): void;
  $replace(index: number, input: T): void;
};

/** Map view (dictionary) operations. */
export type IMapViewOps<T extends Scalar | IViewElement> = Iterable<[string, T]> & {
  readonly $containsScalars: boolean;
  readonly $length: number;

  $assign(value: Readonly<Record<string, unknown>>, options?: AssignOptions): IMapViewOps<T>;
  $newChild<U extends IViewElement>(initData?: unknown): U;
  $refresh(data: Record<string, unknown>, keepChanges?: boolean): void;
  $refreshChild(key: string, data: unknown): void;
  $delete(key: string): boolean;
  $get(key: string): T | undefined;
  $has(key: string): boolean;
  $keys(): string[];
  $set(key: string, value: T | undefined): IMapViewOps<T>;
};
