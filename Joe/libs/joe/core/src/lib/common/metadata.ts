/**
 * Element metadata store (plan-003 C11, C12; plan-004 T11).
 *
 * Joe links an {@link IElementInfo} (type, path, parent...) to each prepared JSON element and to
 * the views built on it. The link lives in a module-private `WeakMap`: the JSON data is never
 * modified (frozen objects can be prepared) and the info is released with its object.
 *
 * Infos are {@link ElementInfo} instances unless another factory is registered with
 * {@link registerElementInfoFactory} (ex. a fake in tests).
 */
import { PATH_NEXT, PATH_ROOT, PATH_UNASSIGNED } from './constants.js';
import { isBlank, isObject } from './guards.js';
import type {
  AnyDef,
  ElementType,
  IArrayType,
  IElementContext,
  IElementInfo,
  IMapType,
  IObjectType,
  IViewElement,
  PropertyKind,
} from './types/index.js';

/** Element type an info can hold: a polymorphic type is resolved to its object type first. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type InfoType = IArrayType | IObjectType<any> | IMapType;

/** Creates the info of a JSON element. */
export type ElementInfoFactory = (obj: object, type: ElementType) => IElementInfo;

function concreteType(obj: object, type: ElementType): InfoType {
  return type.type === 'xobject' ? (type.resolve(obj) as IObjectType) : type;
}

/**
 * Type and hierarchy metadata of a JSON element.
 *
 * `path` is the selector of the element in its parent (`$` for a root, `name`, `[2]`, `(main)`...)
 * and `docPath` its path from the document root (ex. `$>addresses>(main)`).
 */
export class ElementInfo<T = unknown> implements IElementInfo<T> {
  #obj: T | undefined;
  #parent: IElementInfo | undefined;
  #path: string = PATH_UNASSIGNED;
  #type: InfoType;
  #viewmodel: WeakRef<IElementContext> | undefined;

  constructor(obj: T, type: ElementType) {
    this.#obj = obj;
    this.#type = concreteType(obj as object, type);
  }

  /** The element is linked to a document: neither it nor an ancestor is detached. */
  get attached(): boolean {
    return !this.detached && (this.#parent === undefined || this.#parent.attached);
  }

  /** The element has been removed from its parent (or never added to one). */
  get detached(): boolean {
    const path = this.#path;
    return (
      path === PATH_UNASSIGNED ||
      path === `[${PATH_UNASSIGNED}]` ||
      (path === PATH_ROOT && this.#parent !== undefined)
    );
  }

  get docPath(): string {
    return this.#parent === undefined ? this.#path : this.#parent.docPath + PATH_NEXT + this.#path;
  }

  get isRoot(): boolean {
    return this.#parent === undefined && this.#path === PATH_ROOT;
  }

  get kind(): 'object' | 'array' | 'map' {
    return this.#type.type;
  }

  get obj(): T {
    return this.#obj as T;
  }

  get parent(): IElementInfo | undefined {
    return this.#parent;
  }

  get path(): string {
    return this.#path;
  }

  get type(): InfoType {
    return this.#type;
  }

  get viewmodel(): IElementContext | undefined {
    return this.#viewmodel?.deref();
  }

  /** The first view model set is kept (weakly referenced) until it is unset. */
  set viewmodel(value: IElementContext | undefined) {
    if (value === undefined) {
      this.#viewmodel = undefined;
    } else {
      this.#viewmodel ??= new WeakRef(value);
    }
  }

  keyIndex(key: unknown): string {
    return `${this.#path}${PATH_NEXT}[${JSON.stringify(key).replace(/"/g, '')}]`;
  }

  parentRelativePathInfo(): [string, string | undefined] {
    return this.#parent === undefined
      ? [this.#path, undefined]
      : [this.#parent.docPath, this.#path];
  }

  release(): void {
    this.#obj = undefined;
    this.#parent = undefined;
  }

  retype(type: InfoType): void {
    this.#type = type;
  }

  root(): IElementInfo {
    let info: IElementInfo = this;
    while (info.parent !== undefined) {
      info = info.parent;
    }
    return info;
  }

  setParent(path: string, parent: IElementInfo): void {
    this.#path = path;
    this.#parent = parent;
  }

  setParentChildView(view: IViewElement, path: string = PATH_ROOT): void {
    view.$src.setParent(path, this);
  }

  setPath(path: string): void {
    this.#path = path;
  }

  unsetParent(): this {
    this.#path = PATH_UNASSIGNED;
    this.#parent = undefined;
    return this;
  }

  /**
   * Write a property of the element. The previous value is detached when replaced;
   * a map entry is deleted when the value is blank.
   */
  write(property: string, value: unknown): void {
    const obj = this.#obj as Record<string, unknown> | undefined;
    if (obj === undefined) {
      throw new Error(`Cannot write "${property}": the element info has been released.`);
    }
    const previous = obj[property];
    if (this.#type.type === 'map' && isBlank(value)) {
      delete obj[property];
    } else {
      obj[property] = value;
    }
    if (previous !== value) {
      detachInfo(previous);
    }
  }
}

const defaultFactory: ElementInfoFactory = (obj, type) => new ElementInfo(obj, type);

const store = new WeakMap<object, IElementInfo>();
let infoFactory: ElementInfoFactory = defaultFactory;

/** Register the element info factory; call it without argument to restore {@link ElementInfo}. */
export function registerElementInfoFactory(factory?: ElementInfoFactory): void {
  infoFactory = factory ?? defaultFactory;
}

function createInfo(obj: object, type: ElementType): IElementInfo {
  return infoFactory(obj, type);
}

/** Info linked to `obj`, if any. */
export function getInfo(obj: unknown): IElementInfo | undefined {
  return isObject(obj) ? store.get(obj) : undefined;
}

/** `obj` has a linked info. */
export function isPrepared(obj: unknown): boolean {
  return getInfo(obj) !== undefined;
}

/** Info linked to `obj`, created with the registered factory when missing. */
export function ensureInfo(obj: object, type: ElementType): IElementInfo {
  let info = store.get(obj);
  if (info === undefined) {
    info = createInfo(obj, type);
    store.set(obj, info);
  }
  return info;
}

/**
 * Link a view to the info of its JSON source.
 *
 * When `obj` is `undefined`, a default value is created from `type`. When `obj` has no info yet,
 * it is created from `type`; when its info has another (non polymorphic) type, it is retyped.
 *
 * @returns the shared info.
 */
export function linkInfo(obj: object | undefined, view: object, type?: ElementType): IElementInfo {
  let source = obj;
  if (source === undefined) {
    if (type === undefined) {
      throw new Error('Invalid link: the source is undefined and no type is provided to create it.');
    }
    const value = type.defaultValue();
    if (!isObject(value)) {
      throw new Error(`Invalid link: the default value of type "${type.title}" is not an object.`);
    }
    source = value;
  }
  let info = store.get(source);
  if (info === undefined) {
    if (type === undefined) {
      throw new Error('Invalid link: the source has no info and no type is provided.');
    }
    info = createInfo(source, type);
    store.set(source, info);
  } else if (type !== undefined && type.type !== 'xobject' && info.type !== type) {
    info.retype(type);
  }
  store.set(view, info);
  return info;
}

/** Remove the info linked to `obj` (the info itself is not released). */
export function clearInfo(obj: unknown): void {
  if (isObject(obj)) {
    store.delete(obj);
  }
}

/**
 * Release the info of `obj`: the items of an array are always released, the properties of an
 * object only when `recursive` is true.
 */
export function releaseInfo(obj: unknown, recursive = false): void {
  if (!isObject(obj)) {
    return;
  }
  if (Array.isArray(obj)) {
    for (const item of obj) {
      releaseInfo(item, recursive);
    }
  } else if (recursive) {
    for (const value of Object.values(obj)) {
      releaseInfo(value, recursive);
    }
  }
  store.get(obj)?.release();
}

/** Detach `obj` from its parent: it becomes the root of its own hierarchy. */
export function detachInfo(obj: unknown): void {
  getInfo(obj)?.unsetParent();
}

/** `obj` is a view: it has an info whose source is another object. */
export function isView(obj: unknown): boolean {
  const info = getInfo(obj);
  return info !== undefined && info.obj !== obj;
}

/** `value` is a view element (it exposes `$src`). */
export function isViewElement(value: unknown): value is IViewElement {
  return isObject(value) && value['$src'] !== undefined;
}

/** Property kind of a definition. A tuple is an array definition whose `items` is a list. */
export function propertyKindOf(def: AnyDef): PropertyKind {
  switch (def.type) {
    case 'object':
    case 'xobject':
      return 'object';
    case 'map':
      return 'map';
    case 'array':
      return Array.isArray(def.items) ? 'tuple' : 'list';
    default:
      return 'scalar';
  }
}

/** Joe type name of a prepared element, otherwise its JavaScript type (`'object'`, `'array'`...). */
export function typeNameOf(obj: unknown): string {
  const info = getInfo(obj);
  if (info !== undefined) {
    return info.type.title;
  }
  return Object.prototype.toString.call(obj).slice(8, -1).toLowerCase();
}
