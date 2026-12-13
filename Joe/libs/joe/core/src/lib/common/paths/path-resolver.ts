/**
 * Joe path resolution (plan-003 C15): read and write values along a path, on views or prepared JSON.
 *
 * - On a view element, navigation uses its `$root()`, `$parent()`, `$get()` (object and map views)
 *   and `$at()` (list views) members; writes use `$set()` and `$replace()`.
 * - On JSON, navigation to the root or the parent uses the element info (see `metadata.ts`);
 *   an unprepared object is its own root.
 * - `(index)` selectors need the collection items to be prepared: their type builds the index object.
 */
import { PATH_LOCAL, PATH_ROOT } from '../constants.js';
import { isFunction, isNonBlankString, isObject } from '../guards.js';
import { getInfo, isViewElement } from '../metadata.js';
import type { IIndexable } from '../types/index.js';
import { parsePath, type IndexObject, type Selector } from './path-parser.js';

export type ReadPathOptions = {
  /** Number of trailing selectors to ignore (ex. `1` reads the parent of the target). */
  readonly skipLast?: number;
};

type Indexed = Record<PropertyKey, unknown>;

function itemsOf(node: unknown): readonly unknown[] | undefined {
  if (Array.isArray(node)) {
    return node;
  }
  if (isObject(node) && Symbol.iterator in node) {
    return Array.from(node as unknown as Iterable<unknown>);
  }
  return undefined;
}

function rootOf(node: object): unknown {
  if (isViewElement(node)) {
    return node.$root();
  }
  const info = getInfo(node);
  return info === undefined ? node : info.root().obj;
}

function parentOf(node: object, path: string): unknown {
  if (isViewElement(node)) {
    return node.$parent();
  }
  const info = getInfo(node);
  if (info === undefined) {
    throw new Error(`${path}: the target should be prepared to navigate to its parent.`);
  }
  return info.parent?.obj;
}

function memberOf(node: object, key: string | number): unknown {
  if (typeof key === 'number') {
    // List views expose their items through `$at`.
    const at = (node as Indexed)['$at'];
    return isFunction(at) ? (at as (index: number) => unknown).call(node, key) : (node as Indexed)[key];
  }
  const getter = (node as Indexed)['$get'];
  return isFunction(getter) ? (getter as (key: string) => unknown).call(node, key) : (node as Indexed)[key];
}

/** Replace the item at `index`: list views through `$replace`. */
function writeItem(node: Indexed, index: number, value: unknown): void {
  const replace = node['$replace'];
  if (isFunction(replace)) {
    (replace as (index: number, value: unknown) => unknown).call(node, index, value);
  } else {
    node[index] = value;
  }
}

function findByIndexObject(items: readonly unknown[], match: IndexObject): number {
  return items.findIndex((item) => matchesIndexObject(item, match));
}

function indexOfSelector(
  node: unknown,
  selector: Extract<Selector, { kind: 'indexValues' | 'indexObject' }>,
  path: string,
): number {
  const items = itemsOf(node);
  if (items === undefined || items.length === 0) {
    return -1;
  }
  if (selector.kind === 'indexObject') {
    return findByIndexObject(items, selector.match);
  }
  const type = getInfo(items[0])?.type as Partial<IIndexable> | undefined;
  if (type === undefined || !isFunction(type.buildIndexObjFromSelectorValue)) {
    throw new Error(`${path}: the collection items should be prepared with an indexed type.`);
  }
  return findByIndexObject(items, type.buildIndexObjFromSelectorValue(selector.value) as IndexObject);
}

function step(origin: unknown, node: unknown, selector: Selector, path: string): unknown {
  if (selector.kind === 'local') {
    return origin;
  }
  if (!isObject(node)) {
    return undefined;
  }
  switch (selector.kind) {
    case 'root':
      return rootOf(node);
    case 'parent':
      return parentOf(node, path);
    case 'property':
      return memberOf(node, selector.name);
    case 'position':
      return memberOf(node, selector.index);
    case 'indexValues':
    case 'indexObject': {
      const index = indexOfSelector(node, selector, path);
      return index < 0 ? undefined : itemsOf(node)?.[index];
    }
  }
}

function resolve(current: unknown, selectors: readonly Selector[], path: string): unknown {
  let node = current;
  for (const selector of selectors) {
    node = step(current, node, selector, path);
    if (node === undefined || node === null) {
      return undefined;
    }
  }
  return node;
}

/**
 * Read the element or value targeted by a Joe path.
 *
 * @example
 * readPath(society, '$>addresses>(main)>city');
 * readPath(society, '$>addresses>{kind: main}>city');
 * readPath(address, '..>name'); // sibling property (address must be prepared)
 */
export function readPath<T = unknown>(
  current: unknown,
  path: string,
  options: ReadPathOptions = {},
): T | undefined {
  if (current === undefined || current === null || !isNonBlankString(path)) {
    return undefined;
  }
  const selectors = parsePath(path);
  const skip = options.skipLast ?? 0;
  return resolve(current, skip > 0 ? selectors.slice(0, -skip) : selectors, path) as T | undefined;
}

/**
 * Write a value at a Joe path.
 *
 * The last selector must be a property, a position or an item selector (the item is replaced).
 * Map views are written through `$set`.
 *
 * @returns `true` when written, `false` when the parent of the target does not exist or the item is not found.
 */
export function writePath(current: unknown, path: string, value: unknown): boolean {
  const selectors = parsePath(path);
  const last = selectors[selectors.length - 1];
  if (last === undefined) {
    return false;
  }
  const parent = resolve(current, selectors.slice(0, -1), path);
  if (!isObject(parent)) {
    return false;
  }
  switch (last.kind) {
    case 'property': {
      const setter = parent['$set'];
      if (isFunction(setter)) {
        (setter as (key: string, value: unknown) => unknown).call(parent, last.name, value);
      } else {
        parent[last.name] = value;
      }
      return true;
    }
    case 'position':
      writeItem(parent, last.index, value);
      return true;
    case 'indexValues':
    case 'indexObject': {
      const index = indexOfSelector(parent, last, path);
      if (index < 0) {
        return false;
      }
      writeItem(parent, index, value);
      return true;
    }
    default:
      throw new Error(`${path}: cannot write to a "${last.kind}" selector.`);
  }
}

/**
 * `instance` matches every entry of `match`. A key starting with `.` or `$` is a Joe path
 * read on `instance`; an empty `match` matches nothing.
 */
export function matchesIndexObject(instance: unknown, match: IndexObject): boolean {
  if (!isObject(instance)) {
    return false;
  }
  const entries = Object.entries(match);
  return (
    entries.length > 0 &&
    entries.every(([key, expected]) =>
      key.startsWith(PATH_LOCAL) || key.startsWith(PATH_ROOT)
        ? readPath(instance, key) === expected
        : instance[key] === expected,
    )
  );
}

/** `instance` is prepared and its path is `path`. */
export function hasPath(instance: unknown, path: string): boolean {
  const current = getInfo(instance)?.path;
  return isNonBlankString(current) && current === path;
}
