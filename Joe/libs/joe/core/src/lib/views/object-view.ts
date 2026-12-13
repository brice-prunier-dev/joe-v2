/**
 * Object view (was `Objview`), plan-005 V2, V6, V9, V11, V15, V20, V21.
 */
import { isBlank, isObject } from '../common/guards.js';
import { isViewElement } from '../common/metadata.js';
import type {
  AssignOptions,
  ChangeOperation,
  ChangeSet,
  DeepPartial,
  ElementType,
  IObjectType,
  IObjectViewOps,
  IPropertyHandler,
  IUnionObjectType,
  IValidationState,
  IViewElement,
  JsonObject,
  KeyOf,
} from '../common/types/index.js';
import { clone } from '../common/utils.js';
import { ValidationState } from '../common/validation.js';
import { defineAccessors, installAccessors } from './accessors.js';
import { changeOf } from './changeset.js';
import { PropertyCache } from './edit-cache.js';
import { ObjectViewEditor } from './editors/object-view.editor.js';
import { APPLY, CHILD_VIEWS, jsonOf, RELINK, SET_PARENT, sourceOf, WRITE_CHANGES } from './internal.js';
import { createView, newChildView, readChild } from './materialize.js';
import { ViewBase, type ViewEditorBase } from './view-base.js';

type Handlers = Readonly<Record<string, IPropertyHandler<unknown>>>;

/**
 * View of an object: each property of the type reads and writes through an accessor installed on
 * the view class (declare the properties with `declare`, see {@link defineView}).
 *
 * - Scalar properties read the source value; element properties read a child view. An absent
 *   optional element reads `undefined`, an absent required element a default child view (V9).
 * - Writing a property switches the view (and its parents) to edit mode, validates the property,
 *   calls {@link $propertyChanged} and raises `dataChanged`. The source JSON is written when the
 *   session ends (`$endEdit()`), and restored by `cancelEdit()`.
 *
 * @example
 * class AddressView extends ObjectView<AddressData> implements AddressData {
 *   declare oid: string;
 *   declare city: string;
 *   constructor(data?: DeepPartial<AddressData>, parent?: IViewElement) {
 *     super(AddressType, data, parent);
 *   }
 * }
 * defineView(AddressType, AddressView);
 */
export class ObjectView<T = unknown> extends ViewBase<T> implements IObjectViewOps<T> {
  /** Child views read from the source, by property. */
  readonly #children = new Map<string, ViewBase>();
  #cache: PropertyCache | undefined;

  constructor(type: IObjectType<T> | IUnionObjectType<T>, data?: unknown, parent?: IViewElement) {
    super(type as ElementType, data, parent, new ValidationState());
    const properties = Object.keys(this.#handlers);
    if (new.target === ObjectView) {
      defineAccessors(this, ObjectView.prototype, properties);
    } else {
      installAccessors(new.target.prototype, ObjectView.prototype, properties);
    }
  }

  get #objectType(): IObjectType {
    return this.type as IObjectType;
  }

  get #handlers(): Handlers {
    return this.#objectType.allProperties as unknown as Handlers;
  }

  get #source(): Record<string, unknown> {
    return this.$src.obj as Record<string, unknown>;
  }

  // ─── Members ───────────────────────────────────────────────────────────────

  /**
   * Value of a property: the pending change, otherwise the source value (a child view for an
   * element). `original` ignores the pending change.
   */
  $get(property: string, original = false): unknown {
    const cache = this.#cache;
    if (!original && cache?.has(property) === true) {
      return cache.get(property);
    }
    const handler = this.#handlers[property];
    const value = this.#source[property];
    if (handler === undefined || handler.kind === 'scalar') {
      return value;
    }
    const cached = this.#children.get(property);
    if (cached !== undefined && (cached.$src.obj === value || isBlank(value))) {
      return cached;
    }
    const child = readChild(handler, value, this.self, property) as ViewBase | undefined;
    if (child === undefined) {
      this.#children.delete(property);
    } else {
      this.#children.set(property, child);
    }
    return child;
  }

  /**
   * Write a property: a JSON value of an element property is wrapped in a view, a view is
   * attached to this view. The view switches to edit mode.
   */
  $set(property: string, value: unknown): this {
    const handler = this.#handlers[property];
    if (handler === undefined) {
      throw new Error(`${this.#objectType.title}: unknown property "${property}".`);
    }
    const current = this.$get(property);
    if (current === value) {
      return this;
    }
    let next = value;
    if (handler.kind !== 'scalar' && isObject(value)) {
      next = createView(handler.def as ElementType, value, this.self, property);
    }
    const original = this.$get(property, true);
    this.$edit();
    (this.#cache as PropertyCache).set(property, next, original);
    if (current instanceof ViewBase && current !== next) {
      current[SET_PARENT](undefined);
    }
    if (next instanceof ViewBase && next === original) {
      next[SET_PARENT](this.self, property);
    }
    this.$propertyChanged(property as KeyOf<T>, next);
    this.$validate('property', property);
    this.$notify('dataChanged');
    return this;
  }

  /** Hook called after a property is written (V15). */
  protected $propertyChanged(_property: KeyOf<T>, _value: unknown): void {
    // Overridden by the view classes.
  }

  $children(): Record<string, IViewElement> {
    const children: Record<string, IViewElement> = {};
    for (const [name, handler] of Object.entries(this.#handlers)) {
      if (handler.kind !== 'scalar') {
        const child = this.$get(name);
        if (isViewElement(child)) {
          children[name] = child;
        }
      }
    }
    return children;
  }

  /**
   * New detached view for the element property `property` (V8): assign it to the property to
   * add it to this view.
   */
  $newChild<U extends IViewElement>(property: KeyOf<T>, initData?: unknown): U {
    return newChildView<U>(this.#handlers[property], initData, `${this.#objectType.title}.${property}`);
  }

  // ─── Assign, refresh, clone ────────────────────────────────────────────────

  /**
   * Assign a partial value (V20): element properties holding a view are assigned recursively
   * (a polymorphic value of another variant is replaced); `reset` clears the absent properties.
   */
  $assign(value: DeepPartial<T>, options: AssignOptions = {}): this {
    const record = value as Record<string, unknown>;
    const restore = this.freeze();
    try {
      for (const [name, handler] of Object.entries(this.#handlers)) {
        if (!(name in record)) {
          if (options.reset === true && !isBlank(this.$get(name))) {
            this.$set(name, undefined);
          }
          continue;
        }
        const next = record[name];
        const current = this.$get(name);
        if (handler.kind !== 'scalar' && isObject(next) && !isViewElement(next) && current instanceof ViewBase) {
          const def = handler.def as ElementType;
          const sameVariant = def.type !== 'xobject' || def.resolve(next) === current.$src.type;
          if (sameVariant) {
            (current as unknown as { $assign(v: unknown, o: AssignOptions): unknown }).$assign(next, {
              root: false,
              ...(options.reset === undefined ? {} : { reset: options.reset }),
            });
            continue;
          }
        }
        this.$set(name, next);
      }
    } finally {
      restore();
    }
    if (options.root !== false) {
      this.$notify('dataChanged');
    }
    return this;
  }

  /** Replace the source of the element property `property` (V18, B12). */
  $refreshChild(property: KeyOf<T>, data: unknown): void {
    const handler = this.#handlers[property];
    if (handler === undefined) {
      throw new Error(`${this.#objectType.title}: unknown property "${property}".`);
    }
    this.#cache?.discard(property);
    const child = this.#children.get(property);
    this.$src.write(property, data);
    if (child !== undefined) {
      if (isObject(data)) {
        child[RELINK](data, this.self, property);
      } else {
        child.$release();
        this.#children.delete(property);
      }
    } else {
      handler.prepare(data, this.$src.obj, property);
    }
    this.$validate('property', property);
    this.$notify('dataChanged');
  }

  $clone(parent?: IViewElement): IViewElement<T> {
    return createView(this.type, clone(this.$json()), parent) as unknown as IViewElement<T>;
  }

  // ─── Validation ────────────────────────────────────────────────────────────

  /** Run the asynchronous rules (all of them, or the rule of `property`), V13. */
  override async $validateAsync(property?: string): Promise<IValidationState<T>> {
    this.$validate();
    return (await this.#objectType.validateAsync(this, 'state', property)) as IValidationState<T>;
  }

  // ─── JSON ──────────────────────────────────────────────────────────────────

  $json(): JsonObject {
    const source = this.#source;
    const handlers = this.#handlers;
    const json: JsonObject = {};
    for (const [name, handler] of Object.entries(handlers)) {
      let value: unknown;
      if (this.#cache?.has(name) === true) {
        value = this.#cache.get(name);
      } else if (handler.kind !== 'scalar') {
        const child = this.#children.get(name);
        value = child !== undefined && (child.$src.obj === source[name] || child.$isEditing) ? child : source[name];
      } else {
        value = source[name];
      }
      if (value !== undefined) {
        json[name] = jsonOf(value);
      }
    }
    for (const [name, value] of Object.entries(source)) {
      if (!(name in handlers) && value !== undefined) {
        json[name] = jsonOf(value);
      }
    }
    return json;
  }

  // ─── Editing (ViewBase hooks) ──────────────────────────────────────────────

  protected createEditor(): ViewEditorBase {
    this.#cache = new PropertyCache();
    return new ObjectViewEditor(this as unknown as ViewBase, this.#cache, (property) => this.$get(property));
  }

  /** Write the changed properties (the source of a view), then the edited default children. */
  protected commitChanges(): void {
    const cache = this.#cache as PropertyCache;
    const source = this.#source;
    for (const [property, value] of cache.entries()) {
      this.$src.write(property, sourceOf(value));
      if (value instanceof ViewBase) {
        this.#children.set(property, value);
      } else {
        this.#children.delete(property);
      }
    }
    for (const [property, child] of this.#children) {
      if (isBlank(source[property]) && !cache.has(property)) {
        this.$src.write(property, child.$src.obj);
      }
    }
    this.#cache = undefined;
  }

  /** Detach the assigned views, attach the original ones again. */
  protected rollbackChanges(): void {
    const cache = this.#cache as PropertyCache;
    for (const [property, value] of cache.entries()) {
      const original = cache.original(property);
      if (value instanceof ViewBase && value !== original) {
        value[SET_PARENT](undefined);
      }
      if (original instanceof ViewBase) {
        original[SET_PARENT](this.self, property);
      }
    }
    this.#cache = undefined;
  }

  protected releaseChildren(): void {
    this.#children.clear();
  }

  protected buildChildren(): void {
    // Child views are read lazily.
  }

  [CHILD_VIEWS](): ViewBase[] {
    const views = new Set<ViewBase>(this.#children.values());
    for (const [, value] of this.#cache?.entries() ?? []) {
      if (value instanceof ViewBase) {
        views.add(value);
      }
    }
    return [...views];
  }

  /**
   * Changes of the object: one `upd *` holding the changed scalars, one operation per changed
   * element property, then the changes of the child views. A new root writes one `new`.
   */
  [WRITE_CHANGES](changeset: ChangeSet): void {
    const type = this.#objectType;
    if (this.$isRoot() && type.isNew(this.$src.obj)) {
      changeset.push(changeOf('new', this.self, undefined, type.title, this.$json()));
      return;
    }
    const scalars: JsonObject = {};
    let withScalars = false;
    const elements: ChangeOperation[] = [];
    const cache = this.#cache;
    for (const [property, value] of cache?.entries() ?? []) {
      const handler = this.#handlers[property] as IPropertyHandler<unknown>;
      if (handler.kind === 'scalar') {
        scalars[property] = jsonOf(value ?? null);
        withScalars = true;
        continue;
      }
      const state = cache?.state(property);
      const typeName = handler.def.title;
      elements.push(
        state === 'del'
          ? changeOf('del', this.self, property, typeName, jsonOf(cache?.original(property)) ?? undefined)
          : changeOf(state === 'new' ? 'new' : 'upd', this.self, property, typeName, jsonOf(value)),
      );
    }
    if (withScalars) {
      changeset.push(changeOf('upd', this.self, '*', type.title, scalars));
    }
    changeset.push(...elements);
    for (const child of this.#children.values()) {
      if (child.$isEditing && cache?.has(child.$src.path) !== true) {
        child[WRITE_CHANGES](changeset);
      }
    }
  }

  [APPLY](change: ChangeOperation): void {
    const selector = change.selector;
    if (change.op === 'del') {
      if (selector !== undefined) {
        this.$set(selector, undefined);
      }
    } else if (selector === undefined || selector === '*') {
      this.$assign(change.value as DeepPartial<T>, { root: false });
    } else {
      this.$set(selector, change.value);
    }
  }
}
