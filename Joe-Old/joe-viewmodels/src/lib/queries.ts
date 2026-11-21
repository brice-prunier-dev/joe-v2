import {JsonObj, JsonScalar} from 'joe-fx';

/**
 * Query used to identify a `ViewModel` that will create a new instance.
 *
 * Until validation the `ViewModel` can't rely on the `Model` identity.  
 * 
 * Pre defined Query used by a Resolver to identify a `ViewModel`.
 * 
 * @remark
 * A VievModel Identity is compose of:
 * 
 * - its class name
 * - its query key values */
export function queryNew(context: string = 'default'): JsonObj {
    return { new: context };
}
/**
 * Query used to identify a `ViewModel` that is a `list all`.  
 * 
 * Pre defined Query used by a Resolver to identify a `ViewModel`.
 * 
 * @remark
 * A VievModel Identity is compose of:
 * 
 * - its class name
 * - its query key values */
export function queryList(context: string = 'default'): JsonObj {
    return { list: context };
}/**
 * Query used to identify a `ViewModel` that as no specific identity except to be the default.
 *
 * -> Can be used only once by `ViewModel` class.  
 * 
 * Pre defined Query used by a Resolver to identify a `ViewModel`.
 * 
 * @remark
 * A VievModel Identity is compose of:
 * 
 * - its class name
 * - its query key values */
export const queryDefault: JsonObj = {_: 'default'} as const;
export function queryDefaultFor(context: string): JsonObj {
    return { _: context };
}
/**
 * Function that returned the query to identify a `ViewModel` from its `Model` ID.  
 *
 * -> Used to distinct a specific instance of a `ViewModel` class.  
 * 
 * @remark
 * A VievModel Identity is compose of:
 * 
 * - its class name
 * - its query key values 
 */
export function queryById(id: JsonScalar) {
    return {id} as const;
}
export type QueryById = ReturnType<typeof queryById>;
export type QueryList = ReturnType<typeof queryList>;
export type QueryNew = ReturnType<typeof queryNew>;
export type QueryDefault = typeof queryDefault;


