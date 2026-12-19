import { HttpClient } from '@angular/common/http';
import { Inject, Injectable, LOCALE_ID } from '@angular/core';

import { catchError, map, Observable, of, startWith, Subject, switchMap, tap } from 'rxjs';

import { BASE_URL } from '../../../environments/environment';
import { DataService } from '../../services/data.service.abstract';
import { CustomTable, CustomTableListResponse } from '../models/custom-table.interface';

export interface TableLimits {
    tables_used: number;
    tables_limit: number | null;
    files: {
        used_bytes: number;
        limit_bytes: number;
        max_file_bytes: number;
    } | null;
}

export type TableRow = Record<string, any>;

export interface RecordPage {
    count: number;
    page: number;
    total_pages: number;
    results: TableRow[];
}

type CustomTableListApiResponse = CustomTable[] | {
    count?: number;
    results?: CustomTable[];
};

@Injectable()
export class UserDataService extends DataService<CustomTable> {

    private readonly limitsChanged = new Subject<void>();
    readonly limits$ = this.limitsChanged.pipe(
        startWith(undefined),
        switchMap(() => this.httpClient.get<TableLimits>(`${this.requestUrl}/limits`, this.httpOptions)
            .pipe(catchError(() => of(null))))
    );

    refreshLimits(): void {
        this.limitsChanged.next();
    }

    constructor(
        @Inject(LOCALE_ID) public locale: string,
        httpClient: HttpClient
    ) {
        super(httpClient);
        this.requestUrl = `${BASE_URL}${this.locale}/api/v1/custom_tables`;
    }

    override getList(page = 1, search?: string): Observable<CustomTableListResponse> {
        const params = this.createParams({page, page_size: 16, search});
        return this.httpClient.get<CustomTableListApiResponse>(this.requestUrl, Object.assign({}, this.httpOptions, {params}))
            .pipe(
                map((res) => {
                    if (Array.isArray(res)) {
                        return {
                            count: res.length,
                            results: res
                        };
                    }
                    return {
                        count: res.count || 0,
                        results: res.results || []
                    };
                }),
                catchError(this.handleError)
            );
    }

    records(tableId: number, page: number): Observable<RecordPage> {
        return this.httpClient.get<RecordPage>(`${this.requestUrl}/${tableId}/records`, {
            ...this.httpOptions, params: {page}
        }).pipe(catchError(this.handleError));
    }

    saveRecord(tableId: number, id: number, data: TableRow, files: Record<string, File>): Observable<TableRow> {
        const url = `${this.requestUrl}/${tableId}/records` + (id ? '/' + id : '');
        let body: FormData | {data: TableRow} = {data};
        if (Object.keys(files).length) {
            const form = new FormData();
            form.append('data', JSON.stringify(data));
            Object.entries(files).forEach(([name, file]) => form.append(name, file));
            body = form;
        }
        const options = body instanceof FormData ? this.httpOptionsFormData : this.httpOptions;
        return this.httpClient.request<TableRow>(id ? 'PATCH' : 'POST', url, {...options, body})
            .pipe(tap(() => this.refreshLimits()), catchError(this.handleError));
    }

    deleteRecord(tableId: number, id: number): Observable<void> {
        return this.httpClient.delete<void>(`${this.requestUrl}/${tableId}/records/${id}`, this.httpOptions)
            .pipe(tap(() => this.refreshLimits()), catchError(this.handleError));
    }

    createApiItem(tableId: number): Observable<unknown> {
        const url = `${this.requestUrl}/${tableId}/create_api_item`;
        return this.httpClient.post<unknown>(url, {}, this.httpOptions)
            .pipe(
                catchError(this.handleError)
            );
    }
}
