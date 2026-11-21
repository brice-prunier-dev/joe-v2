import {
    Tobject,
    ArrayViewFactory,
    Tarray,
    Objview,
    Setview,
    ModelNotifications,
    asMutable,
    ElementNotifications,
    ElementEvent
} from 'joe-fx';
import {Observable, Subscription} from 'rxjs';
import {RuntimeEntry} from '../types';
import {isPromise} from '../helpers';
import {BaseModel} from './base.model';
import {Signal, WritableSignal, signal} from '@angular/core';

export class ListViewModel<T, V extends Objview<T>> extends BaseModel<Setview<V>> {
    private readonly _vmSubscriptions: Subscription;

    protected readonly _canCancelS: WritableSignal<boolean> = signal(false);
    protected readonly _canSaveS: WritableSignal<boolean> = signal(false);

    constructor(entry: RuntimeEntry, type: Tarray, ...args: any[]) {
        super(entry, type, args);
        this._vmSubscriptions = new Subscription();
    }

    public get canCancelS(): Signal<boolean> {
        return this._canCancelS;
    }

    public get canSaveS(): Signal<boolean> {
        return this._canSaveS;
    }

    public loadAsyncRequest(data$: Promise<T[]> | Observable<T[]>, forceLocalError = false): Promise<Setview<V>> {
        const self = this;
        if (!this._runningOp) {
            this.setRunningOp('Loading...');
        }
        if (isPromise(data$)) {
            return data$
                .then((json: T[]) => {
                    self.loadData(json);
                    return self._model;
                })
                .catch((err) => {
                    self.setError(err, forceLocalError);
                    return Promise.reject(err);
                });
        }

        return new Promise<Setview<V>>((resolve, reject) => {
            (data$ as Observable<T[]>).subscribe({
                next: (json: T[]) => {
                    self.loadData(json);
                    resolve(self._model);
                },
                error: (err) => {
                    self.setError(err, forceLocalError);
                    reject(err);
                }
            });
        });
    }

    public loadData(data: T[]) {
        const arrayType = this.type as unknown as Tarray<T>;
        arrayType.prepare(data);

        const setview =
            arrayType.viewctor !== undefined
                ? (new arrayType.viewctor(data, arrayType) as Setview<V>)
                : (ArrayViewFactory.Create(data, arrayType) as Setview<V>);

        this.setModel(setview);
    }

    override  notifyChanges(
        event: ElementEvent = {type: ModelNotifications.stateChanged, source: ''},
    ): void {
        super.notifyChanges(event);
        switch (event.type) {
            case ElementNotifications.endEdit:
            case ElementNotifications.cancelEdit:
            case ElementNotifications.editing:
            case ElementNotifications.dataChanged:
            case ElementNotifications.validation:
            case ModelNotifications.endOfOperation:
                const model = this.model;                
                this._editingS.set(model.$isEditing);
                const canCancel = model.$isEditing && model.$editor!.isTouched();
                const canSave = !this.running && model.$canSave;
                this._canCancelS.set(canCancel);
                this._canSaveS.set(canSave);    
                this._modelS.set(asMutable(this._model));
                break;

            case ModelNotifications.startOfOperation:
                this._canCancelS.set(false);
                this._canSaveS.set(false);
                break;
        }
    }

    public page(size: number, index: number): V[] {
        return this._model.slice(index * size, (index + 1) * size);
    }



    override setModel(value: Setview<V>) {
        const curent = this._model;
        if (curent !== value) {
            const arrayType = (this.type as Tarray<T>);

            if (value.length > 0
                && arrayType.hasObjectItems
                && (arrayType.items as Tobject).index?.sort) {
                value = ArrayViewFactory.SortFromPropertyList<V>(
                    value,
                    (arrayType.items as unknown as Tobject).index!.sort as string[]
                ) as Setview<V>;
            }

            this._model = value;
            // this._modelS.set(asMutable(value));

            if (!this.isNullModel(value)) {
                value.$src.viewmodel = this;
            }
            this.onLoad();
            this.notifyChanges({type: ModelNotifications.loaded, source: this});
        }
    }

    protected override initNullModel(type: Tarray): Setview<V> {
        return type.viewctor !== undefined
            ? (new type.viewctor([], undefined, type) as Setview<V>)
            : (ArrayViewFactory.Create([], type) as Setview<V>);
    }
}
