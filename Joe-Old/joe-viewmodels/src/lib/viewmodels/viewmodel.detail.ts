import {
    ChangeSet,
    Tobject,
    MetadataHelper,
    JoeLogger,
    IViewElement,
    IElementContext,
    ModelNotifications,
    asMutable,
    ElementEvent,
    ElementNotifications,
    isAssigned
} from 'joe-fx';
import {RuntimeEntry} from '../types';
import {isPromise} from '../helpers';
import {Observable} from 'rxjs';
import {BaseModel} from './base.model';
import {Signal, WritableSignal, signal} from '@angular/core';

export interface IViewModelBehavior<VM> {
    after_create?: (vm: VM) => void;
    after_update?: (vm: VM) => void;
    before_save?: (vm: VM) => void;
    notify?: (message: string, action: string) => void;
    refresh?: () => void;
}

export class DetailViewModel<T, V extends IViewElement & T> extends BaseModel<V> implements IElementContext {
    private _editBehavior: WeakRef<IViewModelBehavior<this>> | undefined;
    private _modelChangeset?: ChangeSet;

    protected readonly _canCancelS: WritableSignal<boolean> = signal(false);
    protected readonly _canSaveS: WritableSignal<boolean> = signal(false);

    lastChanges?: ChangeSet;

    constructor(entry: RuntimeEntry, type: Tobject, ...args: any[]) {
        super(entry, type, args);
    }

    get canCancelS(): Signal<boolean> {
        return this._canCancelS;
    }

    get canSaveS(): Signal<boolean> {
        return this._canSaveS;
    }

    get editBehavior(): IViewModelBehavior<this> | undefined {
        return this._editBehavior?.deref();
    }

    set editBehavior(value: IViewModelBehavior<this> | undefined) {
        this._editBehavior = value ? new WeakRef(value) : undefined;
    }

    get isNewView(): boolean {
        return this.loadedS() && this.type
            ? !(this.type as Tobject<T>).getRev(this.model.$src.obj)
            : false;
    }

    loadAsyncRequest(
        data: Promise<T> | Observable<T>,
        objType?: Tobject<T>,
        forceLocalError = false
    ): Promise<V> {
        if (!this._runningOp) {
            this.setRunningOp('Loading...');
        }
        const self = this;
        if (isPromise(data)) {
            return data
                .then((json: T) => {
                    self.loadModel(json, objType);
                    return self._model;
                })
                .catch((err) => {
                    self.setError(err, forceLocalError);
                    return Promise.reject(err);
                });
        }

        return new Promise<V>((resolve, reject) => {
            (data as Observable<T>).subscribe({
                next: (json: T) => {
                    self.loadModel(json, objType);
                    resolve(self._model);
                },
                error: (err) => {
                    self.setError(err, forceLocalError);
                    reject(err);
                }
            });
        });
    }

    loadModel(data: any, objType?: Tobject<any>): void {
        const dataType = (objType || this.type) as Tobject<any>;
       if (MetadataHelper.isNotPrepared(data) && isAssigned(dataType)) {
            dataType.prepare(data);
        }
        this.setModel(new dataType.viewctor!(data) as V);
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

    override release(): void {
        super.release();
        this._model.$src.viewmodel = undefined;
    }

    restoreState() {
        this._model.$edit().applyChangeSet(this._modelChangeset!);
    }

    async saveAsync(notifyToParent: boolean = false): Promise<void> {
        JoeLogger.group('SAVE on ' + this.contextname);
        const editBehavior = this.editBehavior;
        const view = this._model;
        if (editBehavior && editBehavior.before_save) {
            editBehavior.before_save(this);
        }
        if (this._canSaveS()) {
            const self = this;
            const cs: ChangeSet = [];
            view.$editor!.writeChangeSet(cs);
            this.lastChanges = cs;
            this.clearError();
            this.notifyChanges({
                type: ModelNotifications.startOfOperation,
                source: `Saving ${this.contextname}...`
            });
            try {

                const isNewView = this.isNewView;
                await this.persistAsync(view)

                view.$endEdit();
                if (editBehavior) {
                    if (editBehavior.notify) {
                        editBehavior.notify(
                            self.contextname,
                            self.isNewView ? 'Created' : 'Updated');
                    }
                    if (editBehavior.refresh) {
                        editBehavior.refresh();
                    }
                    if (editBehavior.after_create && isNewView) {
                        editBehavior.after_create(self);
                    } else if (editBehavior.after_update && !isNewView) {
                        editBehavior.after_update(self);
                    }
                }
                self.notifyChanges({
                    type: ModelNotifications.endOfOperation,
                    source: view
                });
                JoeLogger.endgroup();
                self.onSave();
            }
            catch(err) {
                self.setError(err, notifyToParent);
                if (self.editBehavior && self.editBehavior.notify) {
                    self.editBehavior.notify('Saving ' + self.contextname, 'Failed');
                }
                JoeLogger.endgroup();
                return Promise.reject(err);
            };
        } else {
            this.notifyChanges({type: ModelNotifications.stateChanged, source: this});
            if (this.editBehavior) {
                if (this.editBehavior.notify) {
                    this.editBehavior.notify(this.contextname + ' validation', 'Unvalid');
                }
                if (this.editBehavior.refresh) {
                    this.editBehavior.refresh();
                }
            }
            this.setError(this.contextname + ' validation failed', notifyToParent);
        }
    }

     onSave(): void {
        JoeLogger.log(`${this.contextname} onSave()`);
    }

    override setModel(value: V) {
        const curent = this._model;
        if (curent !== value) {
            curent.$src.viewmodel = undefined;
            this._model = value;
            if (!this.isNullModel(value)) {
                value.$src.viewmodel = this;
            }
            this.onLoad();
            this.notifyChanges({type: ModelNotifications.loaded, source: this});
        }
    }

    spareState() {
        if (this._editingS()) {
            const cs: ChangeSet = [];
            this._model.$editor!.writeChangeSet(cs);
            this._modelChangeset = cs;
        }
    }

    protected override initNullModel(type: Tobject): V {
        // return new type.viewctor!(type.defaultValue()) as V;
        return new type.viewctor!(type.defaultValue(), undefined, type) as V;


    }

    protected async persistAsync(view: V): Promise<any> {
        return await Promise.resolve();
    }
}
