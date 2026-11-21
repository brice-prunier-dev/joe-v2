import { IViewElement, ObjectDef, Objview, PartialData, Tobject } from 'joe-fx';
import { t } from 'joe-types';
/**
 * {
 *   createDate, createBy, updateDate, updateBy
 */
export interface VersionData {
    createDate: string;
    createBy: string;
    updateDate: string;
    updateBy: string;
}
/**
 * {
 *   createDate, createBy, updateDate, updateBy
 */
export const VersionDef: ObjectDef<VersionData> = {
    type: 'object',
    title: 'Model-Version',
    properties: {
        createDate: t.string.datetime_iso,
        createBy: t.string.name,
        updateDate:t.string.datetime_iso,
        updateBy: t.string.name
    },
    required: ['createDate', 'createBy', 'updateDate', 'updateBy'],
    index: { id: 'updateDate' }
};
/**
 * {
 *   createDate, createBy, updateDate, updateBy
 */
export const VersionType: Tobject<VersionData> = t.object.as<VersionData>(VersionDef);
/**
 * {
 *   createDate, createBy, updateDate, updateBy
 */
export class VersionView extends Objview<VersionData> implements VersionData {
    declare createDate: string;
    declare createBy: string;
    declare updateDate: string;
    declare updateBy: string;
    constructor(entity?: PartialData<VersionData>, parent?: IViewElement, supertype: Tobject<VersionData> = VersionType) {
        super(supertype, entity, parent);
    }
}
VersionType.viewctor = VersionView;