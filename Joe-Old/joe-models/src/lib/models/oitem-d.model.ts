import {IViewElement, ObjectDef, Objview, Tobject} from 'joe-fx';
import {t} from 'joe-types';
import {OidData, OidDef} from '../oid';
import {DescriptionDef} from '../label';
//
// ─── ITEM ───────────────────────────────────────────────────────────────────────
//

/**
 * { oid, description } interface for reference/description pair
 */
export interface OitemdData extends OidData {
    description: string;
}

export const OitemdDef: ObjectDef<OitemdData> = {
    type: 'object',
    title: 'Description-OItem',
    extends: [OidDef, DescriptionDef],
    properties: {},
    required: [...OidDef.required, ...DescriptionDef.required],
    index: {id: 'oid', sort: ['$>description']}
};
/**
 * { oid, description }
 */
export const OitemdType: Tobject<OitemdData> = t.object.as(OitemdDef);

// export const ItemTypeCollection: joe.Tarray = t.array.of( OitemlType );
export class OitemdView extends Objview<OitemdData> implements OitemdData {
    declare oid: string;
    declare description: string;
    constructor(entity?: Partial<OitemdData>, parent?: IViewElement) {
        super(OitemdType, entity, parent);
    }
}
OitemdType.viewctor = OitemdView;

// tslint:disable-next-line: variable-name
export const NULL_OITEMD: OitemdData = {oid: '', description: ''};
