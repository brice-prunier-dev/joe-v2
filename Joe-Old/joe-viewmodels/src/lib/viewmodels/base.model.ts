import {
    AnyDef,
    ElementEvent,
    ElementNotifications,
    EVENT_DataChanged,
    IElementContext,
    JoeLogger,
    Logger,
    ModelNotifications,
    Mutable,
    RuntimeError,
    asMutable,
    isBlank} from "joe-fx";
import {Subject, Subscription, timeout} from "rxjs";
import {Signal, WritableSignal, signal} from "@angular/core";
import {IRuntimeContext, RuntimeEntry} from "../types";
/**
 * Common ViewModel properties & behaviour
 */
export abstract class BaseModel<T = unknown> implements IRuntimeContext, IElementContext<T> {
    private _error: Error | null;
    private _stateChangedNotifWaiting: boolean = false;
    private _stateChangedToNotify: number = 0;
    private _dataChangedNotifWaiting: boolean = false;
    private _dataChangedToNotify: number = 0;
    protected readonly _errorS: WritableSignal<Error | null> = signal(null);
    protected readonly _editingS: WritableSignal<boolean> = signal(false);

    protected _runningOp: string | null = null;
    protected _running: boolean = false;
    protected readonly _runningS: WritableSignal<boolean> = signal(false);

    protected readonly _loadedS: WritableSignal<boolean> = signal(false);

    protected _model: T;
    protected readonly _modelS: WritableSignal<Mutable<T>>;

    protected readonly _nullmodel: T;
    protected readonly _onChanged: Subject<ElementEvent>;
    protected _loadingSub: Subscription;

    public setRunningOp(op: string | null) {
        if (this._runningOp !== op) {
            this._runningOp = op;
            this._running = op !== null;
            this._runningS.set(this._running);
        }
    }
    /**
     * Entry is an data object that enforce View Model lifecycle properties
     * @example static, editing, valid...
     *
     */
    public readonly entry: RuntimeEntry;
    /**
     *
     */
    public readonly type: AnyDef;

    /**
     * Meaning full context label
     */
    public contextname: string;
    /**
     * Current running operation when set
     *
     * @example 'Loading' , 'Saving', ...
     */

    /**
     *
     * @param entry instance that hold all the lifecycle properties
     * @param type View Type
     * @param parentContext optional
     */
    constructor(entry: RuntimeEntry, type: AnyDef, ...args: any[]) {
        this.entry = entry;
        this.type = type;
        this.contextname = `Model (${type.title})`;
        this._nullmodel = this.initNullModel(type);
        this._error = null;
        entry.instance = this;
        entry.active = true;
        this._loadingSub = new Subscription();
        this._onChanged = new Subject<ElementEvent>();
        this._model = this._nullmodel;
        this._modelS = signal<Mutable<T>>(asMutable(this._model));
    }


    get editingS(): Signal<boolean> {
        return this._editingS;
    }

    get error(): Error | null {
        return this._error;
    }
    /**
     * Current error.
     *
     * An Error may occured only when an Òperation` is done.
     *
     * For the ViewModel to be OK, Error should be undefined.
     *
     * However an Error may happen on remote calls.
     */
    get errorS(): Signal<Error | null> {
        return this._errorS;
    }
    /**
     * Error Flag
     *
     * The view model has an error due to the last opperation.
     */
    get failed(): boolean {
        return this._error !== null;
    }
    get loaded(): boolean {
        return this._model !== this._nullmodel;
    }
    /**
     * Loaded Flag
     *
     * The view is not the initial null view.
     */
    get loadedS(): Signal<boolean> {
        return this._loadedS;
    }
    get model(): T {
        return this._model;
    }
    get view(): T {
        return this._model;
    }
    /**
     * Async Model View
     */
    get modelS(): WritableSignal<Mutable<T>> {
        return this._modelS;
    }
    /**
     * Observable that trigger any Changes:
     *
     * The change description is
     *
     * - ModelNotifications.stateChanged: When an operation start or ends
     *
     * or
     *
     * - CommandNotification.DataChanged: a change on the {@link view | View}
     */
    get onChanged(): Subject<ElementEvent> {
        return this._onChanged;
    }
    get running() {
        return this.runningOp !== null;
    }
    get runningS(): Signal<boolean> {
        return this._runningS;
    }

    get runningOp(): string | null {
        return this._runningOp;
    }




    getParentContext<P>(): P {
        if (isBlank(this.entry.parentContext))
            throw new Error('Parent Context is not defined');
        return this.entry.parentContext!.instance as P;
    }
    /**
     * Unloaded Flag
     *
     * The view model neither is loaded nor is loading.
     */
    get unloaded(): boolean {
        return this._model === this._nullmodel && this.runningOp === null;
    }
    clearError() {
        if( this._error !== null) {
            this._error = null;
            this._errorS.set(null);
            if (this.entry.parentContext && this.entry.parentContext.instance) {
                this.entry.parentContext.instance.clearError();
            }
        }
    }

    isNullModel(model: T): boolean {
        return this._nullmodel === model;
    }


    private _debounceStateChangedNotification(): void {
        if(!this.entry.active ) return
        const event = {
            type: ModelNotifications.stateChanged,
            source: this
        };


        if(this._stateChangedNotifWaiting) {
                this._stateChangedToNotify++;
        } else {
            this._stateChangedNotifWaiting = true;
            setTimeout( () =>{
                this._stateChangedNotifWaiting = false;
                if( this._stateChangedToNotify > 0) {
                    JoeLogger.info(`Runtime Context ${this.contextname} post state changed: ${this._stateChangedToNotify}#`);
                    this._stateChangedToNotify = 0;
                    this._onChanged.next(event);
                }

            }, 0);
            this._onChanged.next(event);
        }

    }

    private _debounceDataChangedNotification(): void {
        if(!this.entry.active ) return
        const event = EVENT_DataChanged(this);
        if(this._dataChangedNotifWaiting)  {
            this._dataChangedToNotify++;
        }else {
            this._dataChangedNotifWaiting = true;
            setTimeout( () =>{
                this._dataChangedNotifWaiting = false;
                if( this._dataChangedToNotify > 0) {
                    JoeLogger.info(`Runtime Context ${this.contextname} post data changed: ${this._dataChangedToNotify}#`);
                    this._dataChangedToNotify = 0;
                    this._onChanged.next(event);
                }

            }, 0);
            this._onChanged.next(event);
        }

    }


    notifyChanges(
        event: ElementEvent = {type: ModelNotifications.stateChanged, source: ''},
    ): void {
        switch (event.type) {
            case ModelNotifications.startOfOperation:
                this.clearError();
                this.setRunningOp(event.source as string);
                JoeLogger.info(`Runtime Context ${this.contextname} is starting ${event.source}`);
                break;
            case ModelNotifications.endOfOperation:
                JoeLogger.info(`Runtime Context ${this.contextname} is ending ${event.source}`);
                this.setRunningOp(null);
                break;

            case ElementNotifications.editing:
            case ElementNotifications.endEdit:
            case ModelNotifications.stateChanged:
                if(event.type === ElementNotifications.endEdit) {
                    this._editingS.set(false);
                    JoeLogger.info(` ${this.contextname} is readonly`);
                } else if (event.type === ElementNotifications.editing) {
                    this._editingS.set(true);
                    JoeLogger.info(`${this.contextname} is editing`);
                }
                break;

            case ModelNotifications.loaded:
                this._modelS.set(asMutable(this._model));
                this.setRunningOp(null);
                this._loadedS.set(this.loaded);
                JoeLogger.info(`${this.contextname} is loaded.`);
                break;

            case ModelNotifications.refresh:
                this._modelS.set(asMutable(this._model));
                JoeLogger.info(`${this.contextname} is refreshed.`);
                break;



        }
         switch (event.type) {
            case ElementNotifications.validation:
            case ElementNotifications.dataChanged:
                this._debounceDataChangedNotification();
                break;

            case ModelNotifications.custom:
                if( this.entry.active ) {
                    this._onChanged.next(event);
                }
                break;

            default:
                this._debounceStateChangedNotification();
                break;

        }

    }
    onError(): void {
        JoeLogger.log(`${this.contextname} onError()`);
    }
    onLoad(): void {
        JoeLogger.log(`${this.contextname} onLoad()`);
    }
    onRelease(): void {
        return;
    }
    release(): void {
        JoeLogger.groupedInfo('RELEASED', this.contextname);
        this.onRelease();
        this.entry.parentContext = undefined;
        this.entry.dependencies = undefined;
        this.entry.active = false;
        this.entry.instance = null;
        this._model = this._nullmodel;
        this._onChanged.unsubscribe();
    }
    setError(err: any | null, toParentIfAny: boolean = false) {
        this.setRunningOp(null);
        if (isBlank(err)) {
            this.clearError();
        }
        else {
            const error = RuntimeError.asError(err);
            if (toParentIfAny && this.entry.parentContext) {
                this.entry.parentContext.instance!.setError(error, toParentIfAny);
            }
            else {
                this._error = error!;
                this._errorS.set(this._error);
                JoeLogger.group(`ViewModel: "${this.contextname}" -> ERROR!`);
                JoeLogger.error(this._error);
                JoeLogger.endgroup();
                this.onError();
            }
        }
    }

    setModel(value: T): void {
        this._model = value;
        this.onLoad();
        this.notifyChanges({ type: ModelNotifications.loaded, source: this });
    }


    terminate(): void {
        if (this.entry) {
            this.entry.active = false;
        }
    }
    trace(logger: Logger): void {
        // console.group( 'ListView: ' + this.contextname + ' -> ' +  this.entry.query );
        logger.info('RuntimeModel : ' + this.contextname);
        if (this.entry) {
            logger.action('query', JSON.stringify(this.entry.query));
            if (this.entry.active) {
                logger.info('active');
            }
            else {
                logger.info('to terminate');
            }
        }
        else {
            logger.info('detached');
        }
    }
    turnAsReleasable() {
        if (this.entry.static == true || this.entry.current == true) {
            JoeLogger.log(`turnAsReleasable: ${this.entry.key} and ${JSON.stringify(this.entry.query)}`);
            this.entry.static = false;
            this.entry.current = false;
        }
    }

    whenLoaded(): Promise<this> {
        if (this.loaded) {
                return Promise.resolve(this);
        }
       const self = this;
       return new Promise( (resolve: (value: this | PromiseLike<this>) => void, reject: (reason?: any) => void) => {
            try {
               const sub = self.onChanged.subscribe({
                    next: (p) => {
                        if (p.type === ModelNotifications.stateChanged && self.loaded) {
                            if (self._error !== null) {
                                return reject(self._error);
                            }
                            else {
                                resolve(self);
                            }
                            if(sub)
                                sub.unsubscribe();
                            }

                    },
                    error: (err) => {
                        reject(err);
                        if(sub)
                            sub.unsubscribe();
                        }

                });
            }
            catch (err) {
                reject(err);
            }
        });
    }

    protected _resetSubscription() {
        this._loadingSub.unsubscribe();
        this._loadingSub = new Subscription();
    }

    protected abstract initNullModel(type: AnyDef): T;

}
export enum ModelNotificationsEnum {
    startOfOperation = 'startOfOperation',
    endOfOperation = 'endOfOperation',
    stateChanged = 'stateChanged',
    dataChanged = 'dataChanged',

}
