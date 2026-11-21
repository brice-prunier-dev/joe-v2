import { Tobject, isBlank } from 'joe-fx';
import { Subject, map } from 'rxjs';
import { ListDataModel } from './datamodel.list';
import { EventEmitter } from '@angular/core';
import { DEFAULT_PagingRequest, PageResult } from '../paging-result';
import { ISearchService, RuntimeEntry } from '../types';

export abstract class SearchableLocalListDataModel<T> extends ListDataModel<T> {
    protected _query: string | null = null;
    protected _spareModel: T[] = this._nullmodel;
    protected _searchService: ISearchService<T>;
    minQueryLength: number = 0;
    searchChanged: Subject<string> = new EventEmitter();
    constructor(entry: RuntimeEntry, type: Tobject, searchService: ISearchService<T>, ...args: any[]) {
        super(entry, type, args);
        this._searchService = searchService;
        this._spareModel = this._nullmodel;
        this.loadOp();
    }
    get query(): string | null {
        return this._query;
    }
    doQuery(newQuery: string | null) {
        if (newQuery !== this._query) {
            if ((newQuery ?? '').length < this.minQueryLength){
                this._query = null;
                this.setModel([]);
                this.setRunningOp(null);
            }
            else {
                this._query = newQuery;
                this.loadModel(this._spareModel.filter((item) => this.matches(newQuery, item)));
            }
        }
    }
    override setModel(model: T[]): void {
        if (this._spareModel === this._nullmodel) {
            this._spareModel = model;
        }
        super.setModel(model);
    }
    loadOp(): void {
        this._model = this._nullmodel;
        this.loadAsyncRequest(
            this._searchService
                .searchPageAsync(DEFAULT_PagingRequest)
                .pipe(map((result) => result.items))
        );
    }
    onSearchTextChanged(event: KeyboardEvent) {
        const newQuery = ((event.target as HTMLInputElement).value || '').trim().toLowerCase();
        this.doQuery(newQuery);
    }
    resetQueryToNull() {
        this.doQuery(null);
    }

    abstract matches(query: string | null, item: T): boolean;
}
