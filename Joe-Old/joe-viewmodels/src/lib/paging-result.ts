import { isBlank } from "joe-fx";

export type NameMapper = (s: string | null) => string | null;
export type PagingRequest = {
   limit: number,
   offset: number, 
   count: number,
   sort: string | null, 
   q: string | null, 
   direction : SortDirectionEnum
}

export type PagingResult =  {
    request: PagingRequest
    links: PagingLinks,
    max: number, 
    page: number
}

export class PageResult<T = unknown> implements PagingResult {
  public items: T[];
  public links: PagingLinks;
  public max: number;
  public page: number;
  public request: PagingRequest;

  constructor(
        request: PagingRequest = DEFAULT_PagingRequest,
        items?: T[], 
        linksHeader?: string[] | null, 
        contentRangeHeader?: string | null ) {
        const { max, count } = PageResult.parseContentRange(request.count, request.limit, contentRangeHeader);
        const links = PageResult.parseLinks(linksHeader ?? []);
        request.count = count;
        const page = Math.floor(request.offset / request.limit) + 1;
        this.request = {...request, count };
        this.items = items ?? [];
        this.links = links ?? {};
        this.max = max;
        this.page = page;
    }

  public get canFirst() {
        return this.page > 1;
    }

  public get canLast() {
        return this.page < this.max;
    }

  public get canNext() {
        return this.page < this.max;
    }

  public get canPrev() {
        return this.page > 1;
    }

  public static parseContentRange(count: number, limit: number, contentRange: string | null | undefined): { max: number, count: number } {
        const currentMax = Math.max(1, Math.floor(count / limit));
        const defaultHeader = `pages 1-${currentMax}/${count}`;
        const contentRangeRegex = /pages 1-(\d+)\/(\d+)/;
        let nextMax = currentMax;
        let nextCount = count;
        const match = (contentRange ?? defaultHeader).match(contentRangeRegex);
        if (match) {
            nextMax = parseInt(match[1]!);
            nextCount = parseInt(match[2]!);
        }
        return { max: nextMax, count: nextCount };
    }

  public static parseLinks(links: string[] | undefined): PagingLinks {
        let linkRegex = /<(\S+)>; rel=\"(\w+)"/;
        function linkReducer(acc: any = {}, link: string): PagingLinks {
            const match = link.match(linkRegex);
            if (match) {
                acc[match[2]!] = match[1];
            }
            return acc;
        }
        return (links ?? []).reduce(linkReducer, {}) as PagingLinks;
    }

  public asRequest(sortMapper: NameMapper = NO_NameMapper) {
        return {...this.request, sort: sortMapper(this.request.sort)};
    }

  public state(sortMapper: NameMapper = NO_NameMapper): PagingResult {
        return {    
            request: {...this.request, sort: sortMapper(this.request.sort)},
            links: this.links,
            max: this.max,
            page: this.page
        };
    }
}

export class PagingLinks {
  constructor(
        public first?: string,
        public last?: string,
        public next?: string,
        public prev?: string) {
    }
}

export enum SortDirectionEnum {
    asc = "asc",
    desc = "desc"
}

export const PAGING_LIMIT_DEFAULT = 20;
export const PAGING_COUNT_DEFAULT = 0;
export const PAGING_OFFSET_DEFAULT = 0;
export const NO_NameMapper: NameMapper = (s: string | null) => s;
export const DEFAULT_PagingRequest: PagingRequest ={
    limit: PAGING_LIMIT_DEFAULT, 
    offset: PAGING_OFFSET_DEFAULT, 
    count: PAGING_COUNT_DEFAULT, 
    direction: SortDirectionEnum.asc,
    sort: null,
    q: null
    
};
export const NULL_PagingResultState =  {
    request: {...DEFAULT_PagingRequest},
    links: {},
    max: 1, 
    page: 1
}
