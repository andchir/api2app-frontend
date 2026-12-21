import { TestBed } from '@angular/core/testing';

import { ImageUploadCircleComponent } from './app-image-upload-circle.component';

describe('ImageUploadCircleComponent', () => {
    function setup(allowSvg: boolean) {
        TestBed.configureTestingModule({declarations: [ImageUploadCircleComponent]});
        const fixture = TestBed.createComponent(ImageUploadCircleComponent);
        fixture.componentRef.setInput('allowSvg', allowSvg);
        const changed = jasmine.createSpy('changed');
        fixture.componentInstance.registerOnChange(changed);
        fixture.detectChanges();
        const element: HTMLElement = fixture.nativeElement;
        const input = element.querySelector('input');
        const transfer = new DataTransfer();
        const file = new File(['<svg xmlns="http://www.w3.org/2000/svg" width="600" height="200"/>'], 'Logo.SVG');
        transfer.items.add(file);
        return {fixture, element, input, transfer, file, changed};
    }

    it('previews an SVG without cropping even when the picker omits the MIME type', async () => {
        const {fixture, element, input, transfer, file, changed} = setup(true);
        expect(input.accept).toContain('.svg');
        input.files = transfer.files;
        input.dispatchEvent(new Event('change'));
        fixture.detectChanges();
        expect(changed).toHaveBeenCalledOnceWith(file);
        const image = element.querySelector('img');
        const preview = image.src;
        expect(preview).toMatch(/^blob:/);
        await image.decode();
        expect(image.naturalWidth).toBe(600);
        expect(image.naturalHeight).toBe(200);
        expect(image.classList.contains('object-cover')).toBeFalse();
        const revoke = spyOn(URL, 'revokeObjectURL').and.callThrough();
        fixture.componentRef.setInput('imageUrl', 'assets/img/api2app-logo.svg');
        fixture.componentInstance.writeValue(null);
        fixture.detectChanges();
        await image.decode();
        expect(image.src).toContain('assets/img/api2app-logo.svg');
        expect(revoke).toHaveBeenCalledWith(preview);
        expect(changed).toHaveBeenCalledTimes(1);
    });

    it('accepts a dropped SVG for an application', () => {
        const {element, transfer, changed, file} = setup(true);
        element.querySelector('div').dispatchEvent(new DragEvent('drop', {dataTransfer: transfer}));
        expect(changed).toHaveBeenCalledOnceWith(file);
    });

    it('keeps the profile picker and drop target limited to raster images', () => {
        const {element, input, transfer, changed} = setup(false);
        expect(input.accept).not.toContain('.svg');
        element.querySelector('div').dispatchEvent(new DragEvent('drop', {dataTransfer: transfer}));
        expect(changed).not.toHaveBeenCalled();
    });
});
