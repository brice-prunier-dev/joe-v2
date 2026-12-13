/**
 * Joe path grammar (plan-003 C14, C16): pure string functions, no element access.
 *
 * A Joe path is a list of selectors separated by `>`:
 *
 * | Selector | Kind | Meaning |
 * |---|---|---|
 * | `$` | `root` | root of the current hierarchy |
 * | `.` | `local` | current element |
 * | `..` | `parent` | parent of the current element |
 * | `name` | `property` | property of an object (or entry of a map) |
 * | `[2]` | `position` | item of an array, by position |
 * | `(main)`, `(Xxx, #12)` | `indexValues` | item of a collection, by its index value(s) |
 * | `{kind: main}` | `indexObject` | item of a collection, by property values |
 *
 * Values are strings unless prefixed: `#12` is the integer 12, `##1.5` the decimal 1.5.
 * `>` and `,` nested in `()`, `[]` or `{}` do not split (ex. `(Xxx, $>env>(prod))` is one selector).
 */
import {
  KEYVALUE_SEPARATOR,
  KEYVALUEPAIR_SEPARATOR,
  NUMERIC_PREFIX,
  PATH_LOCAL,
  PATH_NEXT,
  PATH_PARENT,
  PATH_ROOT,
} from '../constants.js';
import type { IndexValue } from '../types/index.js';

/** Value of an index object selector: property name (or Joe path) → expected value. */
export type IndexObject = Readonly<Record<string, string | number>>;

/** A parsed path selector, discriminated by `kind`. */
export type Selector =
  | { readonly kind: 'root' }
  | { readonly kind: 'local' }
  | { readonly kind: 'parent' }
  | { readonly kind: 'property'; readonly name: string }
  | { readonly kind: 'position'; readonly index: number }
  | { readonly kind: 'indexValues'; readonly value: IndexValue }
  | { readonly kind: 'indexObject'; readonly match: IndexObject };

export type SelectorKind = Selector['kind'];

const OPENING = '([{';
const CLOSING = ')]}';

/** Split `text` on `separator` (one character) where it is not nested in `()`, `[]` or `{}`. */
function splitTopLevel(text: string, separator: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const char = text.charAt(i);
    if (OPENING.includes(char)) {
      depth++;
    } else if (CLOSING.includes(char)) {
      depth = Math.max(0, depth - 1);
    } else if (char === separator && depth === 0) {
      parts.push(text.substring(start, i));
      start = i + 1;
    }
  }
  parts.push(text.substring(start));
  return parts;
}

function isWrapped(text: string, open: string, close: string): boolean {
  return text.length >= 2 && text.startsWith(open) && text.endsWith(close);
}

/** Remove the first and last characters (the brackets) and trim. */
function unwrap(text: string): string {
  return text.substring(1, text.length - 1).trim();
}

/**
 * Split a path into its selectors (as text).
 *
 * @example
 * splitPath('$>accounts>(tran_c, meteor, $>environments>(prod))') // ['$', 'accounts', '(tran_c, meteor, $>environments>(prod))']
 */
export function splitPath(path: string): string[] {
  return path.length === 0 ? [] : splitTopLevel(path, PATH_NEXT);
}

/**
 * Decode a scalar selector value.
 * @example decodeScalarSelector('Xxx') // 'Xxx'; '#12' → 12; '##1.23' → 1.23
 */
export function decodeScalarSelector(text: string): string | number {
  if (text.startsWith(NUMERIC_PREFIX + NUMERIC_PREFIX)) {
    return Number.parseFloat(text.substring(2));
  }
  if (text.startsWith(NUMERIC_PREFIX)) {
    return Number.parseInt(text.substring(1), 10);
  }
  return text;
}

function encodeScalarSelector(value: string | number): string {
  if (typeof value === 'number') {
    return Number.isInteger(value)
      ? NUMERIC_PREFIX + String(value)
      : NUMERIC_PREFIX + NUMERIC_PREFIX + String(value);
  }
  return value;
}

/**
 * Decode index values, with or without the surrounding parentheses.
 * @example decodeIndexValue('(#12, tyty, ##1.23)') // [12, 'tyty', 1.23]; 'Xxx' → 'Xxx'
 */
export function decodeIndexValue(text: string): IndexValue {
  const content = isWrapped(text, '(', ')') ? unwrap(text) : text;
  const values = splitTopLevel(content, KEYVALUEPAIR_SEPARATOR).map((s) =>
    decodeScalarSelector(s.trim()),
  );
  return values.length === 1 ? (values[0] as string | number) : values;
}

/**
 * Encode index values (without parentheses).
 * @example encodeIndexValue(['Xxx', 1.23]) // 'Xxx,##1.23'
 */
export function encodeIndexValue(value: IndexValue): string {
  return typeof value === 'string' || typeof value === 'number'
    ? encodeScalarSelector(value)
    : value.map(encodeScalarSelector).join(KEYVALUEPAIR_SEPARATOR);
}

/**
 * Decode an index object, with or without the surrounding braces.
 * @example decodeIndexObject('{kind: main, rank: #1}') // { kind: 'main', rank: 1 }
 */
export function decodeIndexObject(text: string): IndexObject {
  const content = isWrapped(text, '{', '}') ? unwrap(text) : text;
  const result: Record<string, string | number> = {};
  if (content.length === 0) {
    return result;
  }
  for (const pair of splitTopLevel(content, KEYVALUEPAIR_SEPARATOR)) {
    const at = pair.indexOf(KEYVALUE_SEPARATOR);
    if (at < 0) {
      throw new Error(`Invalid index object selector "${text}": "${pair}" is not a key: value pair`);
    }
    result[pair.substring(0, at).trim()] = decodeScalarSelector(pair.substring(at + 1).trim());
  }
  return result;
}

function encodeIndexObject(match: IndexObject): string {
  const pairs = Object.entries(match).map(
    ([key, value]) => `${key}${KEYVALUE_SEPARATOR} ${encodeScalarSelector(value)}`,
  );
  return `{${pairs.join(`${KEYVALUEPAIR_SEPARATOR} `)}}`;
}

/** Parse one selector text. */
export function parseSelector(text: string): Selector {
  if (text === PATH_ROOT) {
    return { kind: 'root' };
  }
  if (text === PATH_PARENT) {
    return { kind: 'parent' };
  }
  if (text === PATH_LOCAL) {
    return { kind: 'local' };
  }
  if (isWrapped(text, '[', ']')) {
    return { kind: 'position', index: parsePositionSelector(text) };
  }
  if (isWrapped(text, '(', ')')) {
    return { kind: 'indexValues', value: decodeIndexValue(text) };
  }
  if (isWrapped(text, '{', '}')) {
    return { kind: 'indexObject', match: decodeIndexObject(text) };
  }
  return { kind: 'property', name: text };
}

/** Parse a path into its selectors. */
export function parsePath(path: string): Selector[] {
  return splitPath(path).map(parseSelector);
}

/** Write one selector as text (canonical form). */
export function formatSelector(selector: Selector): string {
  switch (selector.kind) {
    case 'root':
      return PATH_ROOT;
    case 'local':
      return PATH_LOCAL;
    case 'parent':
      return PATH_PARENT;
    case 'property':
      return selector.name;
    case 'position':
      return positionSelector(selector.index);
    case 'indexValues':
      return `(${encodeIndexValue(selector.value)})`;
    case 'indexObject':
      return encodeIndexObject(selector.match);
  }
}

/** Write selectors as a path (inverse of {@link parsePath}, in canonical form). */
export function formatPath(selectors: readonly Selector[]): string {
  return selectors.map(formatSelector).join(PATH_NEXT);
}

/**
 * Index selector of a collection item.
 *
 * @example
 * indexSelector('main') // '(main)'
 * indexSelector(12) // '(#12)'
 * indexSelector(['Xxx', 5]) // '(Xxx,#5)'
 * indexSelector({ p1: 'Xxx', p2: 5 }) // '(Xxx,#5)' (values of the index object)
 * indexSelector('(main)') // '(main)' (already a selector)
 */
export function indexSelector(value: IndexValue | IndexObject): string {
  if (typeof value === 'string') {
    if (value.length === 0) {
      return '';
    }
    return isWrapped(value, '(', ')') ? value : `(${value})`;
  }
  if (typeof value === 'number' || Array.isArray(value)) {
    return `(${encodeIndexValue(value as IndexValue)})`;
  }
  return `(${encodeIndexValue(Object.values(value))})`;
}

/** Position selector of an array item: `[n]` (unchanged when already a position selector). */
export function positionSelector(index: number | string): string {
  const text = String(index);
  return isWrapped(text, '[', ']') ? text : `[${text}]`;
}

/** Position of a position selector: `'[3]'` → 3. */
export function parsePositionSelector(selector: string): number {
  return Number.parseInt(isWrapped(selector, '[', ']') ? unwrap(selector) : selector, 10);
}

/** `path` starts with a path symbol: `$`, `.`, `..` or `>`. */
export function isPath(path: string): boolean {
  return (
    path.startsWith(PATH_ROOT) ||
    path.startsWith(PATH_NEXT) ||
    path.startsWith(PATH_LOCAL)
  );
}

/**
 * Make a path explicit: a bare property path is made local.
 * @example normalizePath('name') // '.>name'; '>name' → '.>name'; '$>name' → '$>name'
 */
export function normalizePath(path: string): string {
  if (!isPath(path)) {
    return PATH_LOCAL + PATH_NEXT + path;
  }
  return path.startsWith(PATH_NEXT) ? PATH_LOCAL + path : path;
}

/**
 * Last selector of a path: the path of an element from its parent (`''` for the root).
 * @example pathFromParent('$>addresses>(main)') // '(main)'
 */
export function pathFromParent(path: string): string {
  const parts = splitPath(path);
  const last = parts[parts.length - 1] ?? '';
  return last === PATH_ROOT ? '' : last;
}

/**
 * Append a selector to a parent path. The parent is returned unchanged when its last selector is `segment`.
 * @example joinPath('$>addresses', '(main)') // '$>addresses>(main)'
 */
export function joinPath(parent: string, segment?: string): string {
  if (segment === undefined || segment.length === 0) {
    return parent.length === 0 ? PATH_LOCAL : parent;
  }
  if (parent.length === 0) {
    return segment;
  }
  return parent === segment || parent.endsWith(PATH_NEXT + segment)
    ? parent
    : parent + PATH_NEXT + segment;
}
