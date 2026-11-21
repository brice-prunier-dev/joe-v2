import { IViewElement, ObjectDef, Objview, PartialData, Tobject } from 'joe-fx';
import { LabelData, LabelDef } from '../label';
import { t } from 'joe-types';
import { OidData, OidDef } from '../oid';
//
// ─── ITEM ───────────────────────────────────────────────────────────────────────
//

/**
 * { oid, label } interface for reference/description pair
 */
export interface OitemlData extends OidData, LabelData {}

export const OitemlDef: ObjectDef<OitemlData> = {
    type: 'object',
    title: 'Label-OItem',
    extends: [OidDef, LabelDef],
    properties: {},
    required: [...OidDef.required, ...LabelDef.required],
    index: { id: 'oid', sort: ['$>label'] }
};
/**
 * { oid, label }
 */
export const OitemlType: Tobject<OitemlData> = t.object.as(OitemlDef);

// export const ItemTypeCollection: joe.Tarray = t.array.of( OitemlType );
export class OitemlView extends Objview<OitemlData> implements OitemlData {
    declare public oid: string;
    declare public label: string;
    constructor(entity?: PartialData<OitemlData>, parent?: IViewElement) {
        super(OitemlType, entity, parent);
    }
}
OitemlType.viewctor = OitemlView;

// tslint:disable-next-line: variable-name
export const NULL_OITEML: OitemlData = { oid: '', label: '' };
