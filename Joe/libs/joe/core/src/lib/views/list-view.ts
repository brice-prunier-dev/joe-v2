/**
 * List view (was `Setview`), plan-005 V2, V4, V19: a view of an array or a tuple.
 */
import { PATH_LOCAL, PATH_NEXT, PATH_UNASSIGNED } from '../common/constants.js';
import { isObject } from '../common/guards.js';
import { isViewElement } from '../common/metadata.js';
import { parsePositionSelector, parseSelector, positionSelector, splitPath } from '../common/paths/path-parser.js';
import { readPath } from '../common/paths/path-resolver.js';
import type {
  AssignOptions,
  ChangeOperation,
  ChangeSet,
  Comparer,
  ElementType,
  IArrayType,
  IListViewOps,
  IndexDef,
  IndexValue,
  IPropertyHandler,
  IViewElement,
  Json,
  Scalar,
  ValidationScope,
} from '../common/types/index.js';
import { clone } from '../common/utils.js';
import { ListValidationState } from '../common/validation.js';
import { IndexModel } from '../typedefs/index-def.js';
import { changeOf } from './changeset.js';
import { ItemsCache } from './edit-cache.js';
import { ListViewEditor } from './editors/list-view.editor.js';
import { APPLY, CHILD_VIEWS, jsonOf, RELINK, SET_PARENT, sourceOf, WRITE_CHANGES } from './internal.js';
import { createView, newChildView, readChild } from './materialize.js';
import { ViewBase, type ViewEditorBase } from './view-base.js';

type IndexSource = { readonly indexDef?: IndexDef; readonly index?: IndexDef; readonly oneOf?: readonly IndexSource[] };

/** Index model of the items of a list (object, polymorphic or tuple items). */
function itemsIndexOf(handler: IPropertyHandler<unknown> | undefined): IndexModel | undefined {
  if (handler === undefined || handler.kind === 'scalar') {
    return undefined;
  }
  const def = handler.def as unknown as IndexSource;
  return IndexModel.of(def.indexDef ?? def.index ?? def.oneOf?.[0]?.indexDef);
}

function sameIndexValue(a: IndexValue | null, b: IndexValue): boolean {
  return a !== null && JSON.stringify(a) === JSON.stringify(b);
}

/**
 * View of an array (V4): it is not an `Array`. Items are read with `for…of`, `$at(i)` or `$items`,
 * and changed with `$add`, `$remove`, `$removeAt` and `$replace` only.
 *
 * - Object items are child views keyed by their index selector, `(id)`, or their position, `[i]`.
 * - An indexed list keeps its items sorted on insertion (index sort, else identity, V19).
 * - A scalar list may hold the same value twice; views are matched by identity.
 * - A tuple list (`TupleType`) types each item by its position.
 */
export class ListView<T extends Scalar | IViewElement = Scalar | IViewElement>
  extends ViewBase
  implements IListViewOps<T>
{
  #items: T[] = [];
  #cache: ItemsCache<T> | undefined;
  #index: IndexModel | null | undefined;

  constructor(type: IArrayType, data?: readonly unknown[], parent?: IViewElement) {
    super(type, data, parent, new ListValidationState());
    this.buildChildren();
  }

  get #source(): unknown[] {
    return this.$src.obj as unknown[];
  }

  get #arrayType(): IArrayType {
    return this.type as IArrayType;
  }

  #handlerAt(position: number): IPropertyHandler<unknown> | undefined {
    const type = this.#arrayType;
    return (type.isTuple ? type.slots?.[position] : type.itemsTypeDef) as IPropertyHandler<unknown> | undefined;
  }

  /** Index model of the items (`undefined` for scalar or non indexed items). */
  get #itemsIndex(): IndexModel | undefined {
    if (this.#index === undefined) {
      const handler = this.#handlerAt(0);
      const indexed = this.#arrayType.withIndex && handler?.kind === 'object';
      this.#index = indexed ? (itemsIndexOf(handler) ?? null) : null;
    }
    return this.#index ?? undefined;
  }

  /** Selector of an item: `(id)` for an indexed item, `[i]` otherwise. */
  #keyOf(item: unknown, position: number): string {
    return isObject(item) && !this.#arrayType.isTuple
      ? this.#arrayType.getIndexPath(item, position)
      : positionSelector(position);
  }

  /** Attach each item view at its current selector. */
  #rekey(): void {
    this.#items.forEach((item, i) => {
      if (item instanceof ViewBase) {
        const key = this.#keyOf(item, i);
        if (item.$parent() !== this || item.$src.path !== key) {
          item[SET_PARENT](this, key);
        }
      }
    });
  }

  /** Item from an input: a view as is, a JSON element as a new view, a scalar as is. */
  #toItem(input: unknown, position: number): T {
    const handler = this.#handlerAt(position);
    if (handler !== undefined && handler.kind !== 'scalar' && isObject(input)) {
      return createView(handler.def as ElementType, input, this, PATH_UNASSIGNED) as unknown as T;
    }
    return input as T;
  }

  #changed(scope: ValidationScope, key: string): void {
    this.$validate(scope, key);
    this.$notify('dataChanged');
  }

  // ─── Read ──────────────────────────────────────────────────────────────────

  get $containsScalars(): boolean {
    return this.#arrayType.containsScalars;
  }

  get $items(): readonly T[] {
    return [...this.#items];
  }

  get $length(): number {
    return this.#items.length;
  }

  [Symbol.iterator](): Iterator<T> {
    return [...this.#items][Symbol.iterator]();
  }

  $at(index: number): T | undefined {
    return this.#items[index];
  }

  $children(): IViewElement[] {
    return this.#items.filter((item): item is T & IViewElement => isViewElement(item));
  }

  /**
   * Item whose index values are `values`: `$getByIndex('sg-main')`, `$getByIndex('car/{id}', 'get')`
   * (composite index or tuple index), or the selector `$getByIndex('(sg-main)')`.
   */
  $getByIndex(...values: (string | number)[]): T | undefined {
    let value: IndexValue = values.length === 1 ? (values[0] as string | number) : values;
    if (typeof value === 'string' && value.startsWith('(') && value.endsWith(')')) {
      const selector = parseSelector(value);
      if (selector.kind === 'indexValues') {
        value = selector.value;
      }
    }
    const index = this.#arrayType.isTuple ? undefined : itemsIndexOf(this.#handlerAt(0));
    if (index === undefined) {
      return undefined;
    }
    return this.#items.find((item) => isObject(item) && sameIndexValue(index.valueOf(item), value));
  }

  /** Position of the item targeted by the last selector of `path` (`(id)`, `[i]`, `{k: v}`), -1 when absent. */
  $indexOfPath(path: string): number {
    const selector = splitPath(path).pop();
    if (selector === undefined) {
      return -1;
    }
    if (selector.startsWith('[')) {
      const position = parsePositionSelector(selector);
      return position < this.#items.length ? position : -1;
    }
    const item = readPath(this, PATH_LOCAL + PATH_NEXT + selector);
    return item === undefined ? -1 : this.#items.indexOf(item as T);
  }

  // ─── Write ─────────────────────────────────────────────────────────────────

  /**
   * Add an item (a view, a JSON element or a scalar). Without `index`, an indexed list inserts it
   * before the first greater item, any other list appends it.
   */
  $add(input: T, index?: number): void {
    const item = this.#toItem(input, index ?? this.#items.length);
    this.$edit();
    const position = Math.min(index ?? this.#insertionIndex(item), this.#items.length);
    this.#items.splice(position, 0, item);
    this.#rekey();
    this.#changed('property', this.#itemsIndex !== undefined ? this.#keyOf(item, position) : positionSelector(position));
  }

  #insertionIndex(item: T): number {
    const comparer = this.#itemsIndex?.comparer<unknown>() as Comparer<unknown> | undefined;
    if (comparer === undefined || !isObject(item)) {
      return this.#items.length;
    }
    const position = this.#items.findIndex((other) => comparer(item, other) < 0);
    return position < 0 ? this.#items.length : position;
  }

  /** Remove an item (a view by identity, a scalar by its first occurrence). */
  $remove(input: T): void {
    const position = this.#items.indexOf(input);
    if (position >= 0) {
      this.$removeAt(position);
    }
  }

  $removeAt(index: number): void {
    const item = this.#items[index];
    if (index < 0 || index >= this.#items.length) {
      return;
    }
    const key = this.#keyOf(item, index);
    this.$edit();
    this.#items.splice(index, 1);
    if (item instanceof ViewBase) {
      item[SET_PARENT](undefined);
    }
    this.#rekey();
    this.#changed('removeChild', key);
  }

  /** Replace the item at `index` (any list, V19). */
  $replace(index: number, input: T): void {
    if (index < 0 || index >= this.#items.length) {
      throw new RangeError(`${this.#arrayType.title}: no item at position ${index}.`);
    }
    const previous = this.#items[index] as T;
    if (previous === input) {
      return;
    }
    const previousKey = this.#keyOf(previous, index);
    const item = this.#toItem(input, index);
    this.$edit();
    this.#items[index] = item;
    if (previous instanceof ViewBase) {
      previous[SET_PARENT](undefined);
    }
    this.#rekey();
    const key = this.#keyOf(item, index);
    if (key !== previousKey) {
      this.$validate('removeChild', previousKey);
    }
    this.#changed('property', this.#itemsIndex !== undefined ? key : positionSelector(index));
  }

  /** New detached item view (add it with `$add`). */
  $newChild<U extends IViewElement>(initData?: unknown): U {
    return newChildView<U>(this.#handlerAt(this.#items.length), initData, this.#arrayType.title);
  }

  /**
   * Assign items (V20): indexed items are matched by index value (assigned recursively, added
   * when absent), other items by position; `reset` removes the unmatched items.
   */
  $assign(value: readonly unknown[], options: AssignOptions = {}): this {
    const restore = this.freeze();
    try {
      const index = this.#itemsIndex;
      if (index !== undefined) {
        const matched = new Set<T>();
        for (const input of value) {
          const id = isObject(input) ? index.valueOf(input) : null;
          const current = id === null ? undefined : this.#items.find((item) => sameIndexValue(index.valueOf(item), id));
          if (current instanceof ViewBase && !isViewElement(input)) {
            (current as unknown as { $assign(v: unknown, o: AssignOptions): unknown }).$assign(input, { root: false });
            matched.add(current as unknown as T);
          } else {
            const item = this.#toItem(input, this.#items.length);
            this.$add(item);
            matched.add(item);
          }
        }
        if (options.reset === true) {
          for (const item of [...this.#items]) {
            if (!matched.has(item)) {
              this.$remove(item);
            }
          }
        }
      } else {
        value.forEach((input, i) => {
          const current = this.#items[i];
          if (i >= this.#items.length) {
            this.$add(input as T);
          } else if (current instanceof ViewBase && isObject(input) && !isViewElement(input)) {
            (current as unknown as { $assign(v: unknown, o: AssignOptions): unknown }).$assign(input, { root: false, reset: true });
          } else if (current !== input) {
            this.$replace(i, input as T);
          }
        });
        if (options.reset === true) {
          while (this.#items.length > value.length) {
            this.$removeAt(this.#items.length - 1);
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

  /** Replace the source of the item at `selector` (V18, B9). */
  $refreshChild(selector: string, data: unknown): void {
    const position = this.$indexOfPath(selector);
    if (position < 0) {
      throw new Error(`${this.#arrayType.title}: no item at "${selector}".`);
    }
    const previous = this.#items[position] as T;
    const source = this.#source;
    const sourceIndex = source.indexOf(sourceOf(previous));
    if (sourceIndex >= 0) {
      source[sourceIndex] = data;
    }
    if (previous instanceof ViewBase && isObject(data)) {
      previous[RELINK](data, this, this.#keyOf(previous, position));
    } else {
      if (previous instanceof ViewBase) {
        previous.$release();
      }
      const item = readChild(this.#handlerAt(position), data, this, positionSelector(position)) as T;
      this.#items[position] = item;
      this.#cache?.replace(previous, item);
    }
    this.#rekey();
    this.#changed('enforceState', selector);
  }

  $clone(parent?: IViewElement): IViewElement {
    return createView<IViewElement>(this.type, clone(this.$json()), parent);
  }

  $json(): Json[] {
    return this.#items.map((item) => jsonOf(item));
  }

  // ─── Editing (ViewBase hooks) ──────────────────────────────────────────────

  protected createEditor(): ViewEditorBase {
    this.#cache = new ItemsCache(this.#items);
    return new ListViewEditor<T>(this, this.#cache, () => this.#items);
  }

  /** Write the items (their source) in the source array, in place. */
  protected commitChanges(): void {
    const source = this.#source;
    source.splice(0, source.length, ...this.#items.map((item) => sourceOf(item)));
    this.#cache = undefined;
    this.#rekey();
  }

  /** Restore the original items; the inserted views are detached. */
  protected rollbackChanges(): void {
    const original = (this.#cache as ItemsCache<T>).original;
    for (const item of this.#items) {
      if (item instanceof ViewBase && !original.includes(item)) {
        item[SET_PARENT](undefined);
      }
    }
    this.#items = [...original];
    this.#cache = undefined;
    this.#rekey();
  }

  protected releaseChildren(): void {
    this.#items = [];
  }

  protected buildChildren(): void {
    this.#index = undefined;
    this.#items = this.#source.map(
      (value, i) => readChild(this.#handlerAt(i), value, this, this.#keyOf(value, i)) as T,
    );
  }

  [CHILD_VIEWS](): ViewBase[] {
    return this.#items.filter((item): item is T & ViewBase => item instanceof ViewBase);
  }

  /**
   * Changes of the list: an indexed list writes `del` (by original selector) and `new` operations,
   * then the changes of the kept items; any other list writes one `upd *` with all its items.
   */
  [WRITE_CHANGES](changeset: ChangeSet): void {
    const cache = this.#cache;
    const typeName = this.#arrayType.title;
    if (this.#itemsIndex === undefined) {
      if (cache?.isDirty(this.#items) === true || this[CHILD_VIEWS]().some((child) => child.$editor?.isTouched() === true)) {
        changeset.push(changeOf('upd', this, '*', typeName, this.$json()));
      }
      return;
    }
    const original = cache?.original ?? this.#items;
    original.forEach((item, i) => {
      if (!this.#items.includes(item)) {
        changeset.push(changeOf('del', this, this.#keyOf(item, i), typeName, jsonOf(item)));
      }
    });
    this.#items.forEach((item, i) => {
      if (!original.includes(item)) {
        changeset.push(changeOf('new', this, this.#keyOf(item, i), typeName, jsonOf(item)));
      } else if (item instanceof ViewBase && item.$isEditing) {
        item[WRITE_CHANGES](changeset);
      }
    });
  }

  [APPLY](change: ChangeOperation): void {
    const selector = change.selector;
    switch (change.op) {
      case 'new': {
        const position = selector?.startsWith('[') === true ? parsePositionSelector(selector) : undefined;
        this.$add(change.value as T, position);
        return;
      }
      case 'del': {
        const position = selector === undefined ? -1 : this.$indexOfPath(selector);
        if (position >= 0) {
          this.$removeAt(position);
        }
        return;
      }
      case 'upd':
        if (selector === undefined || selector === '*') {
          this.$assign(change.value as unknown[], { root: false, reset: true });
        } else {
          const position = this.$indexOfPath(selector);
          if (position >= 0) {
            this.$replace(position, change.value as T);
          }
        }
        return;
    }
  }
}
