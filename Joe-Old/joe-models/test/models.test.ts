import {JoeLogger} from "joe-fx";
import {ExternalRelationData} from "joe-types";
import {ExternalRelationType, OitemlView} from "../src";


describe('Joe-Models', () => {
    beforeEach(() => {
        JoeLogger.isProd = true;
    });

    test('OitemlView has oid & label"', () => {
        const item = new OitemlView();
        item.$assign({
            oid: 'Oid',
            label: 'Label'
        });
        item.$editor!.endEdit(true);
        const data = item.$src.obj;
        expect(data.oid).toBe('Oid');
        expect(data.label).toBe('Label');
    });

    test('RelationDef Type Label matches sort index def', () => {
        const externalRef: ExternalRelationData = {
            refId: 'meteor',
            refType: 'Application-Model',
            path: '$',
            title: 'Meteor ($)'
        };
        const label = ExternalRelationType.getLabel(externalRef);
        expect(label).toBe('External-Relation (Application-Model, meteor, $)');
    });
});