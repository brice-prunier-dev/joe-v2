import {IRuntimeContext, RuntimeEntry} from '../types';
import {isPromise} from '../helpers';
import {Tobject, MetadataHelper} from 'joe-fx';
import {Observable} from 'rxjs';
import {OitemlType} from 'joe-models';
import {BaseModel} from './base.model';

export class DetailDataModel<T = any> extends BaseModel<T> {
    // #region Constructors (1)

    constructor(entry: RuntimeEntry, type: Tobject = OitemlType, ...args: any[] ) {
        super(entry, type, args);
        this.contextname = `Data (${type.title})`;
    }

    // #endregion Constructors (1)

    // #region Protected Methods (1)

    protected override initNullModel(type: Tobject): T {
        return type.defaultValue() as T;
    }

    // #endregion Protected Methods (1)

    // #region Public Methods (2)

    loadAsyncRequest(data$: Promise<T> | Observable<T>, objType?: Tobject<T>, forceLocalError = false): Promise<T> {
        const self = this;
        if (!this._runningOp) {
            this.setRunningOp('Loading...');
        }
        if (isPromise(data$)) {
            return data$
                .then((json: T) => {
                    self.loadData(json, objType);
                    return Promise.resolve(self._model);
                })
                .catch((err) => {
                    self.setError(err, forceLocalError);
                    return Promise.reject(err);
                });
        }

        return new Promise<T>((resolve, reject) => {
            (data$ as Observable<T>).subscribe({
                next: (json: T) => {
                    self.loadData(json, objType);
                    resolve(self._model);
                },
                error: (err) => {
                    self.setError(err, forceLocalError);
                    reject(err);
                }
            });
        });
    }

    loadData(data: T, objType?: Tobject<any>): void {
        const dataType = (objType || this.type) as Tobject;
        const jsonUnprepared = MetadataHelper.isNotPrepared(data);
        if (jsonUnprepared) {
            if (dataType) {
                dataType.prepare(data);
            }
        }
        this.setModel(data);
    }

    // #endregion Public Methods (2)
}
