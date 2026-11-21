import {OitemlData, OitemlDef} from './oitem-l.model';
import {DescriptionData, DescriptionDef} from '../label';
import {IViewElement, ObjectDef, Objview, PartialData, Tobject} from 'joe-fx';
import {t} from 'joe-types';

//
// ─── ITEM WITH DESC ───────────────────────────────────────────────────────────────────
//


/**
 * {
 *  oid, label,
 *  desc
 * }
 */
export interface OitemlDescData extends OitemlData, DescriptionData {
}


export const OitemlDescDef: ObjectDef<OitemlDescData> = {
    type: 'object',
    title: 'Label&Desc-OItem',
    extends: [OitemlDef, DescriptionDef],
    properties: {},
    required: [...OitemlDef.required, ...DescriptionDef.required],
    index: {id: 'oid', sort: ['$>label']}
};
/**
 * { oid, label }
 */
export const OitemlDescType: Tobject<OitemlDescData> = t.object.as(OitemlDescDef);


export class OitemlDescView extends Objview<OitemlDescData> implements OitemlDescData {
    declare public oid: string;
    declare public label: string;
    declare public description: string;
    constructor(entity?: PartialData<OitemlDescData>, parent?: IViewElement, supertype: Tobject<OitemlDescData> = OitemlDescType) {
        super(supertype, entity, parent);
    }
}
OitemlDescType.viewctor = OitemlDescView;

