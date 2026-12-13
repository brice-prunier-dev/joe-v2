
/**
 * Model to define an external model reference
 */
export interface RelationDefData {
    rev?: string;
    href: string;
    path?: string;
    title?: string;
    type?: string;
}



/**
 * Model to define an external model reference
 */
export interface ExternalRelationData {
    refId: string;
    refType: string;
    path?: string;
    rev?: string;
    title: string;
}

export interface ExternalRefData {
    id: string;
    type: string;
    path?: string;
    def: {
        name: string;
    }
    rev: {
        new: {
            by: string;
            on: string;
        };
        upd: {
            by: string;
            on: string;
        }
    }
}

/**
 * Model that declare an external model reference and spare its value.
 * 
 * Usefull when the reference may change but you need to keep its original value
 * @example: Address on an Order
 */
export interface ExternalTypedRelationData<T = object> extends ExternalRelationData {
    value: T;
}
