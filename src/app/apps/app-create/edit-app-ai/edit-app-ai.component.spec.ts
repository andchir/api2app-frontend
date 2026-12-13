import '@angular/localize/init';
import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { Subject } from 'rxjs';

import { ApiService } from '../../../services/api.service';
import { ApplicationService } from '../../../services/application.service';
import { EditAppAiComponent } from './edit-app-ai.component';

describe('EditAppAiComponent', () => {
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
