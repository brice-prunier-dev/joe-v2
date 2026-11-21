import { IViewElement, ObjectDef, Objview, PartialData, Tobject } from 'joe-fx';
import { t } from 'joe-types';
import { DescriptionData, DescriptionDef } from '../label';
import { NameData, NameDef } from '../name';


//
// ─── ITEM WITH DESC ───────────────────────────────────────────────────────────────────
//


/**
 *  name,description
 */
export interface NameDescData extends NameData, DescriptionData {
}

export const NameDescDef: ObjectDef<NameDescData> = {
    type: 'object',
    title: 'Name-Desc',
    extends: [ NameDef, DescriptionDef ],
    properties: {},
    required: ['name', 'description'],
    index: { id: 'name', sort: 'name' }
};
/**
 *  name,description
 */
export const NameDescType: Tobject<NameDescData> = t.object.as(NameDescDef);

/**
 *  name,description
 */
export class NameDescView extends Objview<NameDescData> implements NameDescData {
    declare public name: string;
    declare public description: string;
    constructor(entity?: PartialData<NameDescData>, parent?: IViewElement, supertype: Tobject<NameDescData> = NameDescType) {
        super(supertype, entity, parent);
    }
}
NameDescType.viewctor = NameDescView;

// tslint:disable-next-line: variable-name
export const NULL_NAMEDESC: NameDescData = { name: '', description: '' };