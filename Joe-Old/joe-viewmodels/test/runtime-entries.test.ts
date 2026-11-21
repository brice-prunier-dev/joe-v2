import {ViewModelManager, queryDefault, queryById, DEFAULT_OUTLET} from '../src';
import {JoeLogger} from "joe-fx";
import {SocietyListDataModel, SocietyDetailViewModel} from './_viewmodels';

describe('ViewModelManager Entries ', () => {
    const vmm = new ViewModelManager();
    beforeEach(() => {
        JoeLogger.isProd = true;
        vmm.clearViewModels();
    });


    it('Validate resolveStaticDataContext return a static RuntimeContext', () => {
        const societyListVm = vmm.resolveStaticDataContext<SocietyListDataModel>(SocietyListDataModel, queryDefault);
        societyListVm.loadOp();

        expect(societyListVm.entry.static).toBeTruthy();
    });

    it('Validate resolveCurrentDataContext return a current RuntimeContext', () => {
        const societyListVm = vmm.resolveStaticDataContext<SocietyListDataModel>(SocietyListDataModel, queryDefault);
        societyListVm.loadOp();
        const afSocietyVm = vmm.resolveCurrentDataContext<SocietyDetailViewModel>(
            SocietyDetailViewModel,
            queryById('af'),
            DEFAULT_OUTLET);
        afSocietyVm.loadOp();

        expect(societyListVm.entry.static).toBeTruthy();

        expect(afSocietyVm.entry.current).toBeTruthy();
    });

    it('Validate multiple resolveCurrentDataContext return a current on last RuntimeContext', () => {
        const societyListVm = vmm.resolveStaticDataContext(SocietyListDataModel, queryDefault);
        societyListVm.loadOp();

        const afSocietyVm = vmm.resolveCurrentDataContext(
            SocietyDetailViewModel,
            queryById('af'),
            DEFAULT_OUTLET);
        afSocietyVm.loadOp();

        const sgSocietyVm = vmm.resolveCurrentDataContext(
            SocietyDetailViewModel,
            queryById('sg'),
            DEFAULT_OUTLET);
        sgSocietyVm.loadOp();

        expect(societyListVm.entry.static).toBeTruthy();
        expect(afSocietyVm.entry.current).toBeFalsy();
        expect(sgSocietyVm.entry.current).toBeTruthy();
    });




});
