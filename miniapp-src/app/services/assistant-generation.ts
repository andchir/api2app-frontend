import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { EMPTY, Observable, expand, filter, retry, switchMap, throwError, timer } from 'rxjs';

export type PendingJob = {
    jobId: number;
    pollAfterSeconds: number;
} & (
    {status: 'queued'; queuePosition: number; queueSize: number} | {status: 'running'}
);

type GenerationResult = {result: string} | {vibeRevision: string};

export function requestGeneration<T extends GenerationResult>(
    http: HttpClient, baseUrl: string, endpoint: string, body: object, options: {headers: HttpHeaders},
    onPending?: (job: PendingJob) => void
): Observable<T> {
    return http.post<PendingJob>(`${baseUrl}/${endpoint}`, body, options).pipe(
        expand((response: PendingJob | T): Observable<PendingJob | T> => {
            if (!('jobId' in response)) {
                return EMPTY;
            }
            onPending?.(response);
            const delay = response.pollAfterSeconds * 1000;
            return timer(delay).pipe(
                switchMap(() => http.get<PendingJob | T>(`${baseUrl}/jobs/${response.jobId}`, options)),
                retry({
                    count: 3,
                    delay: (error: HttpErrorResponse) => error.status === 0 ? timer(delay) : throwError(() => error)
                })
            );
        }),
        filter((response): response is T => !('jobId' in response))
    );
}
