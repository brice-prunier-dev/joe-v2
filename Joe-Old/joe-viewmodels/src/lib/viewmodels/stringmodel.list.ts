import {
    Tobject,
    ArrayViewFactory,
    AnyDef,
    Tarray,
    Tstring,
    Tnumber
} from 'joe-fx';
import {Observable} from 'rxjs';
import {RuntimeEntry, IRuntimeContext} from '../types';
import {isPromise} from '../helpers';
import {BaseModel} from './base.model';
import {t} from 'joe-types';

export class StringListDataModel extends BaseModel<string[]> {
    // _region Constructors (1)
    constructor(entry: RuntimeEntry, type: Tstring, ...args: any[] ) {
        super(entry, t.string.token, args);
    }

    public loadAsyncRequest(data$: Promise<string[]> | Observable<string[]>, strType?: Tstring, forceLocalError = false): Promise<string[]> {
        const self = this;
        if (!this._runningOp) {
            this.setRunningOp('Loading...');
        }
        if (isPromise(data$)) {
            return data$
                .then((json: string[]) => {
                    self.loadModel(json, strType);
                    return self._model;
                })
                .catch((err) => {
                    self.setError(err, !forceLocalError);
                    return Promise.reject(err);
                });
        }

        return new Promise<string[]>((resolve, reject) => {
            (data$ as Observable<string[]>).subscribe({
                next: (json: string[]) => {
                    self.loadModel(json, strType);
                    resolve(self._model);
                },
                error: (err) => {
                    self.setError(err, !forceLocalError);
                    reject(err);
                }
            });
        });
    }

    /**
     * Set the input data as model view.
     * The process will how the list should be sorted from item Type definition.
     * @param data list of item (Json).
     * @param strType List item Type.
     */
    public loadModel(data: string[], strType?: Tstring) {
        const dataType = strType || this.type;
        if (data.length > 0) {
            data.sort();
        }
        this.setModel(data);
    }

    public page(size: number, index: number): string[] {
        return this._model.slice(index * size, (index + 1) * size);
    }

    protected override initNullModel(type: Tarray): string[] {
        return [] as string[];
    }
}
