import '@angular/localize/init';
import '../../../polyfills';
import {of} from 'rxjs';

import {ApplicationService} from '../../services/application.service';
import {ApplicationCreateComponent} from './app-create.component';

describe('No-code assistant drafts', () => {
    it('retains the first applied prompt across edits without sending it back to the assistant', () => {
        const modalService = {
            showDynamicComponent: jasmine.createSpy().and.returnValue(of('submit')),
            content: {prompt: 'Build', resultJsonString: '{"blocks":[],"initialPrompt":"model output"}'}
        };
        const editor: ApplicationCreateComponent = Object.assign(Object.create(ApplicationCreateComponent.prototype), {
            data: ApplicationService.getDefault(),
            apiUuidsList: {input: [], output: []},
            createAppOptions: jasmine.createSpy(),
            cdr: {detectChanges: jasmine.createSpy()},
            modalService
        });
        editor.editItemAI();
        expect(editor.data.initialPrompt).toBe('Build');
        modalService.content.prompt = 'Refine';
        editor.editItemAI();
        const options = modalService.showDynamicComponent.calls.mostRecent().args[2];
        expect(options.initialPrompt).toBe('Build');
        expect(options.appData.initialPrompt).toBeUndefined();
        expect(editor.data.initialPrompt).toBe('Build');

        editor.data = {...ApplicationService.getDefault(), id: 1};
        editor.editItemAI();
        expect(editor.data.initialPrompt).toBeUndefined();
    });
});
