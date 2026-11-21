import {RuntimeEntry, ListDataModel, DetailViewModel} from '../src';
import {SocietyData, SocietyType, SocietyView} from './_type-society';
import {getSociety_SG, getSociety_AF, getAllSocieties} from './_factories';
import { EVENT_StartOperation } from 'joe-fx';

export class SocietyListDataModel extends ListDataModel<SocietyData> {

    constructor(entry: RuntimeEntry) {
        super(entry, SocietyType);
        this.contextname = 'Societies';
    }

    public loadOp() {
        this.notifyChanges(EVENT_StartOperation('Loading...'));
        this.loadModel(getAllSocieties());
    }
}

export class SocietyDetailViewModel extends DetailViewModel<SocietyData, SocietyView> {
    constructor(entry: RuntimeEntry) {
        super(entry, SocietyType);
        this.contextname = 'Societies';
    }


    public loadOp() {
        this.notifyChanges(EVENT_StartOperation('Loading...'));
        const id = this.entry.query['id'] as string;
        if (id == 'af') {
            this.loadModel(getSociety_AF());
        } else if (id == 'sg') {
            this.loadModel(getSociety_SG());
        } else {
            this.setError(new Error(`Bad society id: "${id}".`));
        }

    }
}