import '@angular/localize/init';
import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { Subject } from 'rxjs';

import { ApiService } from '../../../services/api.service';
import { ApplicationService } from '../../../services/application.service';
import { EditAppAiComponent } from './edit-app-ai.component';

describe('EditAppAiComponent', () => {
    it('sends the selected preview only for a new Vibe project', fakeAsync(() => {
        const editVibeApp = jasmine.createSpy().and.returnValue(new Subject());
        TestBed.configureTestingModule({
            imports: [EditAppAiComponent],
            providers: [
                {provide: ApiService, useValue: {}},
                {provide: ApplicationService, useValue: {editVibeApp}}
            ]
        });
        const fixture = TestBed.createComponent(EditAppAiComponent);
        const editor = fixture.componentInstance;
        editor.vibeAppId = 1;
        editor.prompt = 'Forecast';
        fixture.detectChanges();
        const buttons = fixture.nativeElement.querySelectorAll('fieldset button');
        expect(buttons.length).toBe(6);
        expect(buttons[0].getAttribute('aria-pressed')).toBe('true');
        expect(buttons[1].textContent).toContain('Modern');
        expect(buttons[1].querySelector('img').src).toContain('/modern.svg');
        buttons[1].click();
        fixture.detectChanges();
        expect(buttons[1].getAttribute('aria-pressed')).toBe('true');
        expect(buttons[0].getAttribute('aria-pressed')).toBe('false');
        expect(fixture.nativeElement.querySelector('details')).toBeNull();
        editor.submit();
        expect(editVibeApp).toHaveBeenCalledWith(1, 'Forecast', [], jasmine.any(Function), 'modern');
        fixture.destroy();
    }));

    for (const vibeAppId of [1, null]) {
        it(`keeps the original prompt collapsed when editing a ${vibeAppId ? 'Vibe' : 'no-code'} app`, fakeAsync(() => {
            const editVibeApp = jasmine.createSpy().and.returnValue(new Subject());
            TestBed.configureTestingModule({
                imports: [EditAppAiComponent],
                providers: [
                    {provide: ApiService, useValue: {}},
                    {provide: ApplicationService, useValue: {editVibeApp}}
                ]
            });
            const fixture = TestBed.createComponent(EditAppAiComponent);
            const editor = fixture.componentInstance;
            editor.vibeAppId = vibeAppId;
            editor.vibeRevision = vibeAppId ? 'revision' : null;
            editor.initialPrompt = 'Forecast\n<b>Tomorrow</b>';
            fixture.detectChanges();
            tick();
            expect(fixture.nativeElement.querySelector('fieldset')).toBeNull();
            const details = fixture.nativeElement.querySelector('details');
            expect(details.open).toBeFalse();
            details.querySelector('summary').click();
            expect(details.open).toBeTrue();
            expect(details.textContent).toContain(editor.initialPrompt);
            expect(fixture.nativeElement.querySelector('textarea').value).toBe('');
            if (vibeAppId) {
                editor.prompt = 'Update';
                editor.submit();
                expect(editVibeApp).toHaveBeenCalledWith(1, 'Update', [], jasmine.any(Function), undefined);
            }
            fixture.destroy();
        }));
    }

    it('shows the current position while waiting and switches to generation when the job starts', fakeAsync(() => {
        const response = new Subject<{vibeRevision: string}>();
        const editVibeApp = jasmine.createSpy().and.returnValue(response);
        TestBed.configureTestingModule({
            imports: [EditAppAiComponent],
            providers: [
                {provide: ApiService, useValue: {}},
                {provide: ApplicationService, useValue: {editVibeApp}}
            ]
        });
        const fixture = TestBed.createComponent(EditAppAiComponent);
        const editor = fixture.componentInstance;
        editor.vibeAppId = 1;
        editor.prompt = 'Build';
        fixture.detectChanges();
        editor.submit();
        const showProgress = editVibeApp.calls.mostRecent().args[3];
        const waiting = {jobId: 5, status: 'queued', queuePosition: 2, queueSize: 3, pollAfterSeconds: 10};
        const status = () => fixture.nativeElement.querySelector('[aria-live="polite"]');
        showProgress(waiting);
        expect(status().textContent).toContain('2 of 3');
        expect(fixture.nativeElement.querySelector('app-ai-assistant-animation')).toBeNull();
        showProgress({...waiting, queuePosition: 1, queueSize: 2});
        expect(status().textContent).toContain('1 of 2');
        showProgress({jobId: 5, status: 'running', pollAfterSeconds: 10});
        const runningNotice = status();
        expect(runningNotice.textContent).toContain('Generating your application');
        response.next({vibeRevision: 'revision'});
        expect(fixture.nativeElement.contains(runningNotice)).toBeFalse();
        fixture.destroy();
    }));

    it('restarts the assistant animation when a failed request is retried', fakeAsync(() => {
        const firstRequest = new Subject<{vibeRevision: string}>();
        const retry = new Subject<{vibeRevision: string}>();
        const editVibeApp = jasmine.createSpy().and.returnValues(firstRequest, retry);
        TestBed.configureTestingModule({
            imports: [EditAppAiComponent],
            providers: [
                {provide: ApiService, useValue: {}},
                {provide: ApplicationService, useValue: {editVibeApp}}
            ]
        });
        const fixture = TestBed.createComponent(EditAppAiComponent);
        const editor = fixture.componentInstance;
        editor.vibeAppId = 1;
        editor.prompt = 'Update the app';
        fixture.detectChanges();

        editor.submit();
        tick(3100);
        firstRequest.error({detail: 'Request failed'});
        expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('Request failed');

        editor.submit();
        tick(0);
        const assistant: HTMLElement = fixture.nativeElement.querySelector('app-ai-assistant-animation');
        expect(assistant.querySelector('img').getAttribute('src')).toBe('assets/img/robot-1.png');
        expect(assistant.querySelector('.phrase-enter')).toBeTruthy();
        tick(3001);
        expect(assistant.querySelector('img').getAttribute('src')).toBe('assets/img/robot-2.png');

        fixture.destroy();
    }));
});
