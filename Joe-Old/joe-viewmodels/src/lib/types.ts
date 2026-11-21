import {Signal} from '@angular/core';
import {JsonObj, AnyDef, Logger, ElementEvent, Mutable} from 'joe-fx';
import {Observable, Subject} from 'rxjs';
import {PagingRequest, PageResult} from './paging-result';

// ────────────────────────────────────────────────────────────────────────────────

export enum CommandNotification {
    StateChanged = 'STATE-CHANGED',
    DataChanged = 'DATA-CHANGED',
    CommandDelete = 'DELETED'
}

/**
 * Constant that identify default navigation outlet
 */
export const DEFAULT_OUTLET = 'default-outlet';

/**
 * Constant that specify 'no outlet'
 */
export const NO_OUTLET = 'no-outlet';

/**
 * Interface implemented by classes that need to release references for GC
 */
export interface IReleasable {
    release(): void;
}

export interface INotifier {
    notify(message: string, action: string): void;
    notifyFunc(): (message: string, action: string) => void;
}

/**
 * Base interface that
 */
export type Entry = {
    key: string;
    query: JsonObj;
}

export type DocEntry = Entry & {
    doc: JsonObj | JsonObj[];
}

/**
 * RuntimeEntry defines all the property required by a  {@link IRuntimeContext | Runtime Context} for itsLifecycle Management 
 */
export interface RuntimeEntry extends Entry {
    instance: IRuntimeContext | null;
    validity: Date;
    outlet?: string;
    current?: boolean;
    active?: boolean;
    static?: boolean;
    dependencies?: RuntimeEntry[];
    parentContext?: RuntimeEntry;
}

/**
 * A Runtime Context is a `Business Object ` whose lifetime is managed by the  {@Link viewmodel.manager#ViewModelManager | ViewModel Manager}. 
 */
export interface IRuntimeContext extends IReleasable {
    contextname: string;
    entry: RuntimeEntry;
    error: Error | null;
    errorS: Signal<Error | null>;
    loaded: boolean;
    loadedS: Signal<boolean>;
    editingS: Signal<boolean>;
    running: boolean;
    runningS: Signal<boolean>;
    type: AnyDef;
    terminate(): void;
    setError(error: any, toParentIfAny?: boolean): void;
    clearError(): void;
}


export interface IViewModel extends IRuntimeContext {
    onChanged: Subject<ElementEvent>;
    trace(logger: Logger): void;
}

export interface IDataContext<T> extends IViewModel {
    onChanged: Subject<ElementEvent>;
    trace(logger: Logger): void;
    model: T;
    modelS: Signal<Mutable<T>>;
    whenLoaded(): Promise<this>;
}


export type ViemModelConstructor<T extends IRuntimeContext> = new (entry: RuntimeEntry, ...args: any[]) => T;

export interface ISearchService<T = unknown> {
    searchPageAsync(paging: PagingRequest, ...args: any[]): Observable<PageResult<T>>;
}
