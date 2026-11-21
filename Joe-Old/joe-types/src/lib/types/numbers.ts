import {NumberPattern, NumberDef} from 'joe-fx';

/**
 * Default value for an unset numeric ID.
 */
export const DEFAULT_NUM_ID: number = 0;

/**
 * Double type with 0 as default value
 */
export const DOUBLE_0: NumberDef = {
    type: 'number',
    title: 'DOUBLE_0',
    pattern: NumberPattern.DOUBLE,
    default: 0.0,
    minimum: Number.MIN_VALUE,
    maximum: Number.MAX_VALUE,
};

/**
 * Double type with no default value
 */
export const DOUBLE: NumberDef = {
    type: 'number',
    title: 'DOUBLE',
    pattern: NumberPattern.DOUBLE,
    minimum: Number.MIN_VALUE,
    maximum: Number.MAX_VALUE,
};

/**
 * Integer type with 0 as default value
 */
export const INT_0: NumberDef = {
    type: 'number',
    title: 'INT_0',
    pattern: NumberPattern.INT,
    default: 0,
    minimum: Number.MIN_SAFE_INTEGER,
    maximum: Number.MAX_SAFE_INTEGER,
};

/**
 * Integer type with no default value
 */
export const INT: NumberDef = {
    type: 'number',
    title: 'INT',
    pattern: NumberPattern.INT,
    minimum: Number.MIN_SAFE_INTEGER,
    maximum: Number.MAX_SAFE_INTEGER,
};

/**
 * Unsigned Double type with 0 as default value
 */
export const UDOUBLE_0: NumberDef = {
    type: 'number',
    title: 'UDOUBLE_0',
    pattern: NumberPattern.DOUBLE,
    default: 0.0,
    minimum: 0.0,
    maximum: Number.MAX_VALUE,
};

/**
 * Unsigned Double type with no default value
 */
export const UDOUBLE: NumberDef = {
    type: 'number',
    title: 'UDOUBLE',
    pattern: NumberPattern.DOUBLE,
    minimum: 0.0,
    maximum: Number.MAX_VALUE,
};
/**
 * Unsigned Integer type with 0 as default value
 */
export const UINT_0: NumberDef = {
    type: 'number',
    title: 'UINT_0',
    pattern: NumberPattern.INT,
    default: 0,
    minimum: Number.MIN_SAFE_INTEGER,
    maximum: Number.MAX_SAFE_INTEGER,
};
/**
 * Unsigned Integer strictly positive (>0)
 */
export const UINT_STRICT_POSITIVE: NumberDef = {
    type: 'number',
    title: 'UINT_STRICT_POSITIVE',
    pattern: NumberPattern.INT,
    minimum: 1,
    maximum: Number.MAX_SAFE_INTEGER,
};
/**
 * Unsigned Integer
 */
export const UINT: NumberDef = {
    type: 'number',
    title: 'UINT',
    pattern: NumberPattern.INT,
    minimum: Number.MIN_SAFE_INTEGER,
    maximum: Number.MAX_SAFE_INTEGER,
};
/**
 * Positive Integer ID Type with 0 as default value
 */
export const NUMID: NumberDef = {
        type: 'number',
        title: 'NUMID',
        pattern: NumberPattern.INT,
        minimum: 0,
        maximum: Number.MAX_SAFE_INTEGER,
        default: DEFAULT_NUM_ID
};
