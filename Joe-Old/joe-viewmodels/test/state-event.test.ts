import {ViewModelManager, queryById, DEFAULT_OUTLET} from '../src';
import {JoeLogger} from "joe-fx";
import {SocietyDetailViewModel } from './_viewmodels';



describe('ViewModel Event ', () => {
    const vmm = new ViewModelManager();
    beforeEach(() => {
        JoeLogger.isProd = true;
        vmm.clearViewModels();
    });

    
    it('two calls to resolveCurrentDataContext return the same object with the same state', () => {
        const afSocietyVm = vmm.resolveCurrentDataContext<SocietyDetailViewModel>(
            SocietyDetailViewModel, 
            queryById('af'),
            DEFAULT_OUTLET);
        
        afSocietyVm.loadOp();
        afSocietyVm.model.name.legal = 'test';

        const afSocietyVm2 = vmm.resolveCurrentDataContext<SocietyDetailViewModel>(
            SocietyDetailViewModel, 
            queryById('af'),
            DEFAULT_OUTLET);

            expect(afSocietyVm2).toBe(afSocietyVm);
            expect(afSocietyVm2.model.$isEditing).toBeTruthy();
        
       // expect(vmIsEdititng).toBeTruthy();
    });

    


   


});