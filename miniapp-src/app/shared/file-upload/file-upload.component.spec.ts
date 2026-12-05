import { FileUploadComponent } from './file-upload.component';

describe('FileUploadComponent value changes', () => {
    let component: FileUploadComponent;
    let onChange: jasmine.Spy;

    beforeEach(() => {
        component = new FileUploadComponent();
        onChange = jasmine.createSpy('onChange');
        component.registerOnChange(onChange);
    });

    it('does not emit a change when the initial value is written', () => {
        component.writeValue([]);

        expect(component.value).toEqual([]);
        expect(onChange).not.toHaveBeenCalled();
    });

    it('emits a change after a file is selected', () => {
        const file = new File(['content'], 'document.txt', {type: 'text/plain'});
        const event = {target: {files: [file]}} as unknown as Event;

        component.onFileChange(event);

        expect(component.value).toEqual([file]);
        expect(onChange).toHaveBeenCalledOnceWith([file]);
    });

    it('emits changes after files are dropped and deleted', () => {
        const file = new File(['content'], 'document.txt', {type: 'text/plain'});
        const event = {
            preventDefault: () => {},
            stopPropagation: () => {},
            target: document.createElement('div'),
            dataTransfer: {items: []}
        } as unknown as DragEvent;
        spyOn(component, 'dragLeave');
        spyOn(component, 'getTransferredFiles').and.returnValue([file]);

        component.dropHandler(event);

        expect(onChange).toHaveBeenCalledOnceWith([file]);

        component.deleteFile(0);

        expect(component.value).toEqual([]);
        expect(onChange).toHaveBeenCalledTimes(2);
        expect(onChange).toHaveBeenCalledWith([]);
    });
});
