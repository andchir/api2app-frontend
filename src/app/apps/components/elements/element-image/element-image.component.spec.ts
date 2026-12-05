import { ChangeDetectorRef, SimpleChange } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';

import { ImageCroppedEvent } from 'ngx-image-cropper';

import { VkBridgeService } from '../../../../services/vk-bridge.service';
import { ElementImageComponent } from './element-image.component';

describe('ElementImageComponent value changes', () => {
    let component: ElementImageComponent;
    let onChange: jasmine.Spy;
    let valueChange: jasmine.Spy;

    beforeEach(() => {
        const sanitizer = {
            bypassSecurityTrustUrl: (value: string) => value
        } as unknown as DomSanitizer;
        const cdr = {detectChanges: () => {}} as ChangeDetectorRef;
        component = new ElementImageComponent(sanitizer, cdr, {} as VkBridgeService);
        onChange = jasmine.createSpy('onChange');
        valueChange = jasmine.createSpy('valueChange');
        component.registerOnChange(onChange);
        component.valueChange.subscribe(valueChange);
    });

    it('does not emit changes when an external value is written', () => {
        component.writeValue('assets/img/image.png');

        expect(component.value).toBe('assets/img/image.png');
        expect(onChange).not.toHaveBeenCalled();
        expect(valueChange).not.toHaveBeenCalled();
    });

    it('emits only when the input image changes after initialization', () => {
        component.mediaOriginalUrl = 'assets/img/first-image.png';
        component.ngOnChanges({
            mediaOriginalUrl: new SimpleChange(undefined, component.mediaOriginalUrl, true)
        });

        expect(valueChange).not.toHaveBeenCalled();

        component.ngOnChanges({
            mediaOriginalUrl: new SimpleChange(component.mediaOriginalUrl, component.mediaOriginalUrl, false)
        });

        expect(valueChange).not.toHaveBeenCalled();

        const previousUrl = component.mediaOriginalUrl;
        component.mediaOriginalUrl = 'assets/img/second-image.png';
        component.ngOnChanges({
            mediaOriginalUrl: new SimpleChange(previousUrl, component.mediaOriginalUrl, false)
        });

        expect(valueChange).toHaveBeenCalledOnceWith('assets/img/second-image.png');
        expect(onChange).not.toHaveBeenCalled();
    });

    it('skips the initial automatic crop and emits the next cropped value', () => {
        component.imageCropped(createCropEvent());

        expect(onChange).not.toHaveBeenCalled();
        expect(valueChange).not.toHaveBeenCalled();

        component.imageCropped(createCropEvent());

        expect(onChange).toHaveBeenCalledOnceWith(component.value);
        expect(valueChange).toHaveBeenCalledOnceWith(component.value);
        expect(component.value instanceof File).toBeTrue();
    });

    it('skips the first crop again after the source image changes', () => {
        component.imageCropped(createCropEvent());
        component.imageCropped(createCropEvent());
        component.mediaOriginalUrl = 'assets/img/another-image.png';
        component.imageCropped(createCropEvent());

        expect(onChange).toHaveBeenCalledTimes(1);
        expect(valueChange).toHaveBeenCalledTimes(1);
    });
});

function createCropEvent(): ImageCroppedEvent {
    return {
        blob: new Blob(['image'], {type: 'image/png'}),
        objectUrl: 'blob:cropped-image',
        width: 100,
        height: 100
    } as ImageCroppedEvent;
}
