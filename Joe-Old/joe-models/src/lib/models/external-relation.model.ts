import { IViewElement, Objview, Tobject, ObjectDef, isStringAssigned, PartialData } from 'joe-fx';
import { t, ExternalRelationData } from 'joe-types';

/**
 * {
 *  rev?, href, path, kind, title
 * }
 */
export const ExternalExternalRelation: ObjectDef<ExternalRelationData> = {
    type: 'object',
    title: 'External-Relation',
    properties: {
        refId: t.string.id,
        refType: t.string.token,
        rev: t.string.id,
        title: t.string.words,
        path: t.string.comment
    },
    required: ['refId', 'refType', 'path', 'title'],
    index: { id: ['refId', 'refType', 'path'], sort: ['refType', 'refId', 'path']}
};
/**
 * {
 *  rev?, href, path, kind, title
 * }
 */
export const ExternalRelationType: Tobject<ExternalRelationData> =
    t.object.as<ExternalRelationData>(ExternalExternalRelation);

/**
 * {href
 *  ref$, paths[]
 * }
 */
export class ExternalRelationView<T extends {} = {}> extends Objview<ExternalRelationData> implements ExternalRelationData {
    constructor(entity?: PartialData<ExternalRelationData>, parent?: IViewElement) {
        super(ExternalRelationType, entity, parent);
    }
    #value: WeakRef<T> | undefined;
    declare refId: string;
    declare refType: string;
    declare rev: string | undefined;
    declare path: string;
    declare title: string;

    isAssigned(): boolean {
        return !this.validate().withError();
    }

    isUnassigned(): boolean {
        return !this.isAssigned();
    }

    get value(): T | undefined {
        return  this.#value?.deref();
    }

    set value(value: T | undefined ) {
        this.#value = value ? undefined : new WeakRef<T>(value!);    ;
    }
 
}
ExternalRelationType.viewctor = ExternalRelationView;
