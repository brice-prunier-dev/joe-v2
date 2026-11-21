import { IViewElement, ObjectDef, Objview, PartialData, Tobject } from 'joe-fx';
import { t } from 'joe-types';
import { NameData, NameDef } from '../name';
import { OidData, OidDef } from '../oid';

//
// ─── ITEM ───────────────────────────────────────────────────────────────────────
//

/**
 * { id, name } interface for reference/description pair
 */
export interface OitemnData extends OidData, NameData {}

export const OitemnDef: ObjectDef<OitemnData> = {
    type: 'object',
    title: 'Name-OItem',
    extends: [OidDef, NameDef],
    properties: {},
    required: [...OidDef.required, ...NameDef.required],
    index: { id: 'oid', sort: ['$>name'] }
};
/**
 * { id, name }
 */
export const OitemnType: Tobject<OitemnData> = t.object.as(OitemnDef);

// export const OitemnTypeCollection: joe.Tarray = t.array.of( OitemnType );
export class OitemnView extends Objview<OitemnData> implements OitemnData {
    declare oid: string;
    declare name: string;
    constructor(entity?: PartialData<OitemnData>, parent?: IViewElement) {
        super(OitemnType, entity, parent);
    }
}
OitemnType.viewctor = OitemnView;

export const NULL_OITEM: OitemnData = { oid: '', name: '' };


