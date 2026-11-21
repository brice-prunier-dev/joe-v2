import { IViewElement, ObjectDef, Objview, PartialData, Tobject, isBlank } from 'joe-fx';
import { t } from 'joe-types';
import { IdDef, IdData } from '../id';
import { VersionData, VersionDef, VersionView } from './version.element.model';

/**
 *  name,description
 */
export interface DocumentModelData extends IdData {
    version: VersionData;
    _type: string;
    _part: string;
}

export const DocumentModelDef: ObjectDef<DocumentModelData> = {
    type: 'object',
    title: 'Document-Model',
    extends: [IdDef],
    properties: {
        _type: t.string.id,
        _part: t.string.id,
        version: t.object.as(VersionDef)
    },
    required: [...IdDef.required],
    index: { id: 'id', rev: '$>version>updateDate' }
};
/**
 * { oid, label }
 */
export const DocumentModelType: Tobject<DocumentModelData> = t.object.as(DocumentModelDef);


// export const ItemTypeCollection: joe.Tarray = t.array.of( DocumentModelType );
export class DocumentModelView extends Objview<DocumentModelData> implements DocumentModelData{
    declare id: string;
    declare _part: string;
    declare _type: string;
    declare version: VersionView;
    constructor(entity?: PartialData<DocumentModelData>, parent?: IViewElement, supertype: Tobject<DocumentModelData> = DocumentModelType) {
        super(supertype ?? DocumentModelType, entity, parent);
    }

    get isNew(): boolean {
        return (this.$src.obj as DocumentModelData).version?.updateDate === undefined;
    }
}
DocumentModelType.viewctor = DocumentModelView;
// tslint:disable-next-line: variable-name
