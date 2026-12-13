import { HttpClient, HttpHeaders, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { fakeAsync, TestBed, tick } from '@angular/core/testing';

import { PendingJob, requestGeneration } from './assistant-generation';

describe('assistant generation polling', () => {
    const base = '/en/api/v1/ai_assistant';
    let http: HttpTestingController;
    const start = (onPending?: (job: PendingJob) => void) => requestGeneration<{result: string}>(
        TestBed.inject(HttpClient), base, 'edit_by_ai', {}, {headers: new HttpHeaders()}, onPending
    );

    beforeEach(() => {
        TestBed.configureTestingModule({providers: [provideHttpClient(), provideHttpClientTesting()]});
        http = TestBed.inject(HttpTestingController);
    });
    afterEach(() => http.verify());

    it('submits once and waits for each status response before polling again', fakeAsync(() => {
        const result = jasmine.createSpy();
        const progress = jasmine.createSpy();
        start(progress).subscribe(result);
        const pending = {status: 'queued', jobId: 7, queuePosition: 2, queueSize: 3, pollAfterSeconds: 10};
        http.expectOne({method: 'POST', url: base + '/edit_by_ai'}).flush(pending);
        expect(progress).toHaveBeenCalledOnceWith(pending);
        tick(9999);
        http.expectNone(base + '/jobs/7');
        tick(1);
        const poll = http.expectOne({method: 'GET', url: base + '/jobs/7'});
        tick(12000);
        http.expectNone(base + '/jobs/7');
        const running = {jobId: 7, status: 'running', pollAfterSeconds: 10};
        poll.flush(running);
        expect(progress.calls.mostRecent().args).toEqual([running]);
        tick(10000);
        expect(result).not.toHaveBeenCalled();
        http.expectOne(base + '/jobs/7').flush({result: 'done'});
        expect(result).toHaveBeenCalledOnceWith({result: 'done'});
        tick(6000);
    }));

    it('stops polling when the editor unsubscribes', fakeAsync(() => {
        const subscription = start().subscribe();
        http.expectOne(base + '/edit_by_ai').flush({jobId: 5, status: 'queued', pollAfterSeconds: 1});
        subscription.unsubscribe();
        tick(1000);
        expect(http.match(base + '/jobs/5').length).toBe(0);
    }));
});
