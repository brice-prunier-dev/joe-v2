import {
    Tobject,
    ArrayViewFactory,
    AnyDef,
    Tarray
} from 'joe-fx';
import {Observable} from 'rxjs';
import {RuntimeEntry, IRuntimeContext} from '../types';
import {isPromise} from '../helpers';
import {BaseModel} from './base.model';

export class ListDataModel<T> extends BaseModel<T[]> {
    // _region Constructors (1)
    constructor(entry: RuntimeEntry, type: Tobject, ...args: any[] ) {
        super(entry, type, args);
    }

    public loadAsyncRequest(data$: Promise<T[]> | Observable<T[]>, objType?: Tobject<T>, forceLocalError = false): Promise<T[]> {
        const self = this;
        if (!this._runningOp) {
            this.setRunningOp('Loading...');
        }
        if (isPromise(data$)) {
            return data$
                .then((json: T[]) => {
                    self.loadModel(json, objType);
                    return self._model;
                })
                .catch((err) => {
                    self.setError(err, !forceLocalError);
                    return Promise.reject(err);
                });
        }

        return new Promise<T[]>((resolve, reject) => {
            (data$ as Observable<T[]>).subscribe({
                next: (json: T[]) => {
                    self.loadModel(json, objType);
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
     * @param objType List item Type.
     */
    public loadModel(data: T[], objType?: AnyDef) {
        const dataType = objType || this.type;
        if (data.length > 0
            && dataType instanceof Tobject
            && (dataType as Tobject).index?.sort) {
            data = ArrayViewFactory.SortFromPropertyList(data, (dataType as Tobject).index!.sort as string[]);
        }
        this.setModel(data);
    }

    public page(size: number, index: number): T[] {
        return this._model.slice(index * size, (index + 1) * size);
    }

    protected override initNullModel(type: Tarray): T[] {
        return [] as T[];
    }
}
