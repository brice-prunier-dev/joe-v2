/**
 * Map view (was `Mapview`), plan-005 V2, V5, V10: a view of a dictionary.
 */
import { isBlank, isObject } from '../common/guards.js';
import { detachInfo, isViewElement } from '../common/metadata.js';
import type {
  AssignOptions,
  ChangeOperation,
  ChangeSet,
  ElementType,
  IMapType,
  IMapViewOps,
  IPropertyHandler,
  IViewElement,
  JsonObject,
  Scalar,
} from '../common/types/index.js';
import { clone } from '../common/utils.js';
import { ListValidationState } from '../common/validation.js';
import { entriesOf } from '../typedefs/validation-tree.js';
import { changeOf } from './changeset.js';
import { EntriesCache } from './edit-cache.js';
import { MapViewEditor } from './editors/map-view.editor.js';
import { APPLY, CHILD_VIEWS, jsonOf, RELINK, SET_PARENT, sourceOf, WRITE_CHANGES } from './internal.js';
import { createView, newChildView, readChild } from './materialize.js';
import { ViewBase, type ViewEditorBase } from './view-base.js';

/**
 * View of a dictionary (V5): entries live in a private `Map`, so any key is allowed (`get`,
 * `length`, `$edit`...). Entries are read with `$get`, `$has`, `$keys` and `for…of`
 * (`[key, value]`), and changed with `$set` and `$delete`.
 *
 * Object entries are child views whose selector (`$src.path`) is their key.
 */
export class MapView<T extends Scalar | IViewElement = Scalar | IViewElement>
  extends ViewBase
  implements IMapViewOps<T>
{
  #entries = new Map<string, T>();
  #cache: EntriesCache<T> | undefined;

  constructor(type: IMapType, data?: Readonly<Record<string, unknown>>, parent?: IViewElement) {
    super(type, data, parent, new ListValidationState());
    this.buildChildren();
  }

  get #source(): Record<string, unknown> {
    return this.$src.obj as Record<string, unknown>;
  }

  get #mapType(): IMapType {
    return this.type as IMapType;
  }

  get #handler(): IPropertyHandler<unknown> | undefined {
    return this.#mapType.itemsTypeDef as IPropertyHandler<unknown> | undefined;
  }

  #toEntry(key: string, input: unknown): T {
    const handler = this.#handler;
    if (handler !== undefined && handler.kind !== 'scalar' && isObject(input)) {
      return createView(handler.def as ElementType, input, this, key) as unknown as T;
    }
    return input as T;
  }

  // ─── Read ──────────────────────────────────────────────────────────────────

  get $containsScalars(): boolean {
    return this.#mapType.containsScalars;
  }

  get $length(): number {
    return this.#entries.size;
  }

  [Symbol.iterator](): Iterator<[string, T]> {
    return [...this.#entries.entries()][Symbol.iterator]();
  }

  $get(key: string): T | undefined {
    return this.#entries.get(key);
  }

  $has(key: string): boolean {
    return this.#entries.has(key);
  }

  $keys(): string[] {
    return [...this.#entries.keys()];
  }

  $children(): Record<string, IViewElement> {
    const children: Record<string, IViewElement> = {};
    for (const [key, value] of this.#entries) {
      if (isViewElement(value)) {
        children[key] = value;
      }
    }
    return children;
  }

  // ─── Write ─────────────────────────────────────────────────────────────────

  /** Set an entry (a view, a JSON element or a scalar); a blank value deletes it. */
  $set(key: string, value: T | undefined): this {
    if (isBlank(value)) {
      this.$delete(key);
      return this;
    }
    const current = this.#entries.get(key);
    if (current === value && this.#entries.has(key)) {
      return this;
    }
    const entry = this.#toEntry(key, value);
    this.$edit();
    this.#entries.set(key, entry);
    if (current instanceof ViewBase && current !== entry) {
      current[SET_PARENT](undefined);
    }
    this.$validate('property', key);
    this.$notify('dataChanged');
    return this;
  }

  /** Delete an entry. @returns the entry existed. */
  $delete(key: string): boolean {
    if (!this.#entries.has(key)) {
      return false;
    }
    const current = this.#entries.get(key);
    this.$edit();
    this.#entries.delete(key);
    if (current instanceof ViewBase) {
      current[SET_PARENT](undefined);
    }
    this.$validate('removeChild', key);
    this.$notify('dataChanged');
    return true;
  }

  /** New detached entry view (add it with `$set`). */
  $newChild<U extends IViewElement>(initData?: unknown): U {
    return newChildView<U>(this.#handler, initData, this.#mapType.title);
  }

  /**
   * Assign entries (V20): object entries holding a view are assigned recursively, other entries
   * are set; `reset` deletes the absent keys.
   */
  $assign(value: Readonly<Record<string, unknown>>, options: AssignOptions = {}): this {
    const restore = this.freeze();
    try {
      for (const [key, input] of Object.entries(value)) {
        const current = this.#entries.get(key);
        if (current instanceof ViewBase && isObject(input) && !isViewElement(input)) {
          (current as unknown as { $assign(v: unknown, o: AssignOptions): unknown }).$assign(input, { root: false });
        } else {
          this.$set(key, input as T | undefined);
        }
      }
      if (options.reset === true) {
        for (const key of this.$keys()) {
          if (!(key in value)) {
            this.$delete(key);
          }
        }
      }
    } finally {
      restore();
    }
    if (options.root !== false) {
      this.$notify('dataChanged');
    }
    return this;
  }

  /** Replace the source of the entry `key` (V18, B9). */
  $refreshChild(key: string, data: unknown): void {
    const source = this.#source;
    const previous = this.#entries.get(key);
    if (isBlank(data)) {
      delete source[key];
    } else {
      source[key] = data;
    }
    if (previous instanceof ViewBase && isObject(data)) {
      previous[RELINK](data, this, key);
    } else {
      if (previous instanceof ViewBase) {
        previous.$release();
      }
      const entry = readChild(this.#handler, data, this, key) as T | undefined;
      if (entry === undefined) {
        this.#entries.delete(key);
      } else {
        this.#entries.set(key, entry);
        this.#cache?.replace(key, entry);
      }
    }
    this.$validate('property', key);
    this.$notify('dataChanged');
  }

  $clone(parent?: IViewElement): IViewElement {
    return createView<IViewElement>(this.type, clone(this.$json()), parent);
  }

  $json(): JsonObject {
    const json: JsonObject = {};
    for (const [key, value] of this.#entries) {
      json[key] = jsonOf(value);
    }
    return json;
  }

  // ─── Editing (ViewBase hooks) ──────────────────────────────────────────────

  protected createEditor(): ViewEditorBase {
    this.#cache = new EntriesCache(this.#entries);
    return new MapViewEditor<T>(this, this.#cache, () => this.#entries);
  }

  /** Write the entries (their source) in the source object, in place (B2, B3). */
  protected commitChanges(): void {
    const source = this.#source;
    for (const [key, value] of entriesOf(source)) {
      if (!this.#entries.has(key)) {
        delete source[key];
        detachInfo(value);
      }
    }
    for (const [key, value] of this.#entries) {
      source[key] = sourceOf(value);
    }
    this.#cache = undefined;
  }

  /** Restore the original entries (B4); the inserted views are detached. */
  protected rollbackChanges(): void {
    const original = (this.#cache as EntriesCache<T>).original;
    for (const [key, value] of this.#entries) {
      if (value instanceof ViewBase && original.get(key) !== value) {
        value[SET_PARENT](undefined);
      }
    }
    this.#entries = new Map(original);
    for (const [key, value] of this.#entries) {
      if (value instanceof ViewBase) {
        value[SET_PARENT](this, key);
      }
    }
    this.#cache = undefined;
  }

  protected releaseChildren(): void {
    this.#entries = new Map();
  }

  protected buildChildren(): void {
    const entries = new Map<string, T>();
    for (const [key, value] of entriesOf(this.#source)) {
      entries.set(key, readChild(this.#handler, value, this, key) as T);
    }
    this.#entries = entries;
  }

  [CHILD_VIEWS](): ViewBase[] {
    return [...this.#entries.values()].filter((value): value is T & ViewBase => value instanceof ViewBase);
  }

  /** Changes of the map: `del`, `new` and `upd` by key, then the changes of the kept entry views. */
  [WRITE_CHANGES](changeset: ChangeSet): void {
    const typeName = this.#mapType.title;
    const original = this.#cache?.original ?? this.#entries;
    for (const [key, value] of original) {
      if (!this.#entries.has(key)) {
        changeset.push(changeOf('del', this, key, typeName, jsonOf(value)));
      }
    }
    for (const [key, value] of this.#entries) {
      if (!original.has(key)) {
        changeset.push(changeOf('new', this, key, typeName, jsonOf(value)));
      } else if (original.get(key) !== value) {
        changeset.push(changeOf('upd', this, key, typeName, jsonOf(value)));
      } else if (value instanceof ViewBase && value.$isEditing) {
        value[WRITE_CHANGES](changeset);
      }
    }
  }

  [APPLY](change: ChangeOperation): void {
    const selector = change.selector;
    if (change.op === 'del') {
      if (selector !== undefined) {
        this.$delete(selector);
      }
    } else if (selector === undefined || selector === '*') {
      this.$assign(change.value as Record<string, unknown>, { root: false, reset: true });
    } else {
      this.$set(selector, change.value as T);
    }
  }
}
