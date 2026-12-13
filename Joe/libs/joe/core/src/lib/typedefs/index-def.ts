/**
 * Index of an element type (plan-004 T15): identity (`id`), revision (`rev`) and default sort.
 *
 * The definition is normalised once: every key becomes an explicit Joe path (`'name'` → `'.>name'`),
 * read on an instance with `readPath` (plain JSON or a view).
 */
import { PATH_LOCAL, PATH_NEXT } from '../common/constants.js';
import { isBlank, isNumber, isString } from '../common/guards.js';
import { indexSelector, normalizePath, positionSelector } from '../common/paths/path-parser.js';
import { readPath } from '../common/paths/path-resolver.js';
import type { Comparer, IndexDef, IndexValue, JsonObject } from '../common/types/index.js';
import { toArray } from '../common/utils.js';

type IndexPart = string | number;

/** Key of an index object: the property name for a local single property path, the path otherwise. */
function indexObjectKey(path: string): string {
  const local = PATH_LOCAL + PATH_NEXT;
  const rest = path.startsWith(local) ? path.substring(local.length) : undefined;
  return rest !== undefined && !rest.includes(PATH_NEXT) ? rest : path;
}

function readPart(obj: unknown, path: string): IndexPart | undefined {
  const value = readPath<unknown>(obj, path);
  return isString(value) || isNumber(value) ? value : undefined;
}

/** Merge index definitions: `id` comes from the most derived one, `rev` and `sort` when defined. */
export function mergeIndexDef(base: IndexDef | undefined, derived: IndexDef | undefined): IndexDef | undefined {
  if (base === undefined || derived === undefined) {
    return derived ?? base;
  }
  return {
    id: derived.id,
    ...((derived.rev ?? base.rev) === undefined ? {} : { rev: derived.rev ?? base.rev }),
    ...((derived.sort ?? base.sort) === undefined ? {} : { sort: derived.sort ?? base.sort }),
  };
}

/** Normalised index of an element type. */
export class IndexModel {
  /** Identity paths. */
  readonly id: readonly string[];
  /** Revision path. */
  readonly rev: string | undefined;
  /** Sort paths, as given in the definition (a trailing `!` sorts descending). */
  readonly sort: readonly string[];

  private constructor(def: IndexDef) {
    this.id = toArray(def.id).map((key) => normalizePath(key));
    this.rev = def.rev === undefined ? undefined : normalizePath(def.rev);
    this.sort = toArray(def.sort).map((key) => key);
  }

  /** Index model of a definition (`undefined` without definition or identity). */
  static of(def: IndexDef | undefined): IndexModel | undefined {
    return def === undefined || toArray(def.id).length === 0 ? undefined : new IndexModel(def);
  }

  /**
   * Index values of an instance: a single value, or one value per identity path.
   * @returns `null` when a value is blank (ex. a new instance without identifier).
   */
  valueOf(obj: unknown): IndexValue | null {
    if (isBlank(obj)) {
      return null;
    }
    const parts = this.id.map((path) => readPart(obj, path));
    if (parts.some((part) => part === undefined || part === '')) {
      return null;
    }
    return parts.length === 1 ? (parts[0] as IndexPart) : (parts as IndexPart[]);
  }

  /**
   * Index object built from index values (the matching criteria of an `(…)` path selector).
   * @example index `{ id: ['lastName', 'name>first'] }`, `['Doe', 'John']` → `{ lastName: 'Doe', '.>name>first': 'John' }`
   */
  objectOf(value: IndexValue): JsonObject {
    const values = Array.isArray(value) ? value : [value];
    const result: JsonObject = {};
    this.id.forEach((path, i) => {
      result[indexObjectKey(path)] = values[i] as IndexPart;
    });
    return result;
  }

  /**
   * Path selector of an instance in its collection: `(values)`, or `[position]` when its index
   * values are blank.
   * @throws when the values are blank and no position is given.
   */
  selectorOf(obj: unknown, position?: number, title = ''): string {
    const value = this.valueOf(obj);
    if (value !== null) {
      return indexSelector(value);
    }
    if (position !== undefined) {
      return positionSelector(position);
    }
    throw new Error(`Index value is null on "${title}" instance: ${JSON.stringify(obj)}`);
  }

  revOf(obj: unknown): IndexPart | null {
    return this.rev === undefined || isBlank(obj) ? null : (readPart(obj, this.rev) ?? null);
  }

  /** Values of the sort paths (the identity paths when no sort is defined). */
  sortValuesOf(obj: unknown): (IndexPart | undefined)[] {
    const paths = this.sort.length > 0 ? this.sort.map((key) => normalizePath(key.replace(/!$/, ''))) : this.id;
    return paths.map((path) => readPart(obj, path));
  }

  /** Comparer on the sort paths (the identity paths when no sort is defined). */
  comparer<T = unknown>(): Comparer<T> {
    return indexComparer<T>(this.sort.length > 0 ? this.sort : this.id);
  }
}

function compareParts(a: IndexPart | undefined, b: IndexPart | undefined): number {
  if (a === b) {
    return 0;
  }
  if (a === undefined) {
    return 1; // blank values last
  }
  if (b === undefined) {
    return -1;
  }
  if (isNumber(a) && isNumber(b)) {
    return a - b;
  }
  return String(a).localeCompare(String(b), undefined, { sensitivity: 'base', numeric: true });
}

/**
 * Comparer of instances on Joe paths: the next path is used only when the previous ones are equal.
 * A path ending with `!` sorts descending; strings are compared case and accent insensitively,
 * blank values sort last.
 *
 * @example
 * people.sort(indexComparer(['name>last', 'age!']));
 */
export function indexComparer<T = unknown>(sortKeys: readonly string[]): Comparer<T> {
  const criteria = sortKeys.map((key) => {
    const descending = key.endsWith('!');
    return { path: normalizePath(descending ? key.slice(0, -1) : key), descending };
  });
  return (a, b) => {
    for (const { path, descending } of criteria) {
      const result = compareParts(readPart(a, path), readPart(b, path));
      if (result !== 0) {
        return descending ? -result : result;
      }
    }
    return 0;
  };
}

/** Sorted copy of `items` on the sort of an index definition (unchanged order without index). */
export function sortByIndex<T>(items: Iterable<T>, index: IndexDef | undefined): T[] {
  const copy = Array.from(items);
  const model = IndexModel.of(index);
  return model === undefined ? copy : copy.sort(model.comparer<T>());
}
