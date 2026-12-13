/**
 * Joe path grammar symbols.
 *
 * A Joe path is a list of selectors separated by {@link PATH_NEXT}, ex. `$>addresses>(main)>city`.
 */

/**
 * Temporary path of a new child element that is not yet part of a document hierarchy.
 * The path is updated when the element is added to the hierarchy.
 */
export const PATH_UNASSIGNED = '_?_';

/** First selector of a path starting from the root of the current hierarchy. */
export const PATH_ROOT = '$';

/** First selector of a path starting from the current element. */
export const PATH_LOCAL = '.';

/** Selector moving to the parent of the current element (ex. `..>parentProp`). */
export const PATH_PARENT = '..';

/** Selector separator (ex. `$>prop`). */
export const PATH_NEXT = '>';

/** Key / value separator in an index object selector (ex. `{kind: main}`). */
export const KEYVALUE_SEPARATOR = ':';

/** Separator of several values (ex. `(Xxx, #12)` or `{kind: main, rank: #1}`). */
export const KEYVALUEPAIR_SEPARATOR = ',';

/**
 * Numeric prefix of a selector value: path values are strings by default.
 * `#12` is the integer 12, `##1.5` is the decimal 1.5.
 */
export const NUMERIC_PREFIX = '#';
