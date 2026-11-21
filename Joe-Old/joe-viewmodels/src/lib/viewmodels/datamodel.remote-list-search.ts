import { Tobject, clone, isBlank } from 'joe-fx';
import { Observable, Subject, debounceTime, map, of } from 'rxjs';
import { isPromise } from '../helpers';
import { BaseModel } from './base.model';
import { NO_NameMapper, NameMapper, PageResult, PagingRequest, SortDirectionEnum, PagingResult, NULL_PagingResultState, DEFAULT_PagingRequest } from '../paging-result';
import { EventEmitter } from '@angular/core';
import { ISearchService, RuntimeEntry } from '../types';

export class SearchableRemoteListDataModel<T> extends BaseModel<T[]> {
    private _paging: PagingResult = NULL_PagingResultState;
    private _queryEvents: Subject<PagingRequest> = new Subject<PagingRequest>();
    private _query: string | null = null;
    
    protected _searchService: ISearchService<T>;

    public minQueryLength: number = 1;
    // searchChanged: Subject<string> = new EventEmitter();
    public sortFromStorageMapper: NameMapper = NO_NameMapper;
    public sortToStorageMapper: NameMapper = NO_NameMapper;

    constructor(entry: RuntimeEntry, type: Tobject<T>, searchService: ISearchService<T>, ...args: any[]) {
        super(entry, type, args);
        this._searchService = searchService;
        this._setSearch();
    }

    public get paging(): PagingResult {
        return this._paging;
    }

    public get query(): string | null {
        return this._query;
    }

    public initNullModel(type: Tobject<T>) {
        return [];
    }

    public loadFirstPageOp() {
        this.setRunningOp('Loading...');
        this._queryEvents.next(clone(DEFAULT_PagingRequest));
    }

    public onSearchTextChanged(event: KeyboardEvent | null) {
        const q = event ===null 
            ? null
            : ((event.target as HTMLInputElement).value || '').trim().toLowerCase();
        if( q !== this._query) {
            this._query = q;
            this.pushQuery(q, 0, this._paging.request.sort, this._paging.request.direction);

        }
    }

    public pushSearch(q: string | null) {
        const paging = this.paging;
        this.pushQuery(q, 0, this.paging.request.sort, this.paging.request.direction);
    }

    public pushQuery(q: string | null, offset: number , sort: string | null, direction: SortDirectionEnum) {
        if ((q ?? '').length < this.minQueryLength) {
                this._paging = NULL_PagingResultState;
                this.setModel(this._nullmodel);
                this.setRunningOp(null);
        }
        else {
            const request: PagingRequest  = {
                count: offset === 0 ? 0 : this._paging.request.count,
                limit: this._paging.request.limit,
                offset,
                sort: this.sortToStorageMapper(sort),
                direction,
                q
            };
            this._queryEvents.next(request);
        }
    }

    public resetQueryToNull() {
        this.pushQuery(null, 0, this._paging.request.sort, this._paging.request.direction);
    }

    protected loadAsyncRequest(data$: Promise<PageResult<T>> | Observable<PageResult<T>>, objType?: Tobject<T>, forceLocalError = false): Promise<T[]> {
        const self = this;
        if (!this._runningOp) {
            this.setRunningOp('Loading...');
        }
        if (isPromise(data$)) {
            return data$
                .then((json) => {
                self.setPagingModel(json);
                return self._model;
            })
                .catch((err) => {
                self.setError(err, forceLocalError);
                return Promise.reject(err);
            });
        }
        return new Promise((resolve, reject) => {
            // this._resetSubscription();
            data$.subscribe({
                next: (json) => {
                    self.setPagingModel(json);
                    return self._model;
                },
                error: (err) => {
                    self.setError(err, forceLocalError);
                    reject(err);
                }
            });
        });
    }

    protected setPagingModel(pageResult: PageResult<T>) {
        this._paging = pageResult.state(this.sortFromStorageMapper);
        this.setModel(pageResult.items);
    }

    protected _doSearch(request: PagingRequest) {
        const query$ =this._searchService.searchPageAsync(request);
        this.loadAsyncRequest(query$);
    }

    private _setSearch(reset = false) {
        if (reset) {
            this._queryEvents = new Subject<PagingRequest>();
            this._resetSubscription();
        }
        this._loadingSub.add(this._queryEvents
            .pipe(
                debounceTime(150)
                )
            .subscribe({
                next: this._doSearch.bind(this)
            }));
    }
}
