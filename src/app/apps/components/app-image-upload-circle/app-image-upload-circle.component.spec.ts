import '@angular/localize/init';
import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';

import { ApplicationService } from '../../../services/application.service';
import { ImageUploadCircleComponent } from './app-image-upload-circle.component';

describe('ImageUploadCircleComponent', () => {
    function setup(forApp: boolean) {
        const result = new Subject<{result: string}>();
        const generateAppLogo = jasmine.createSpy().and.returnValue(result);
        TestBed.configureTestingModule({
            declarations: [ImageUploadCircleComponent],
            providers: [{provide: ApplicationService, useValue: {generateAppLogo}}]
        });
        const fixture = TestBed.createComponent(ImageUploadCircleComponent);
        if (forApp) {
            fixture.componentRef.setInput('application', {name: 'Atlas'});
        }
        const changed = jasmine.createSpy('changed');
        fixture.componentInstance.registerOnChange(changed);
        fixture.detectChanges();
        const element: HTMLElement = fixture.nativeElement;
        const input = element.querySelector('input');
        const transfer = new DataTransfer();
        const file = new File(['<svg xmlns="http://www.w3.org/2000/svg" width="600" height="200"/>'], 'Logo.SVG');
        transfer.items.add(file);
        const openActions = () => {
            const picker = element.querySelector('div');
            picker.dispatchEvent(new MouseEvent('mouseenter'));
            fixture.detectChanges();
            return Array.from(picker.querySelectorAll('button'));
        };
        return {fixture, element, input, transfer, file, changed, openActions, generateAppLogo, result};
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
        const {element, input, transfer, changed, openActions} = setup(false);
        expect(input.accept).not.toContain('.svg');
        expect(openActions().length).toBe(1);
        element.querySelector('div').dispatchEvent(new DragEvent('drop', {dataTransfer: transfer}));
        expect(changed).not.toHaveBeenCalled();
    });

    it('offers upload and generation on hover and keeps the file picker working', () => {
        const {input, openActions, generateAppLogo} = setup(true);
        const picker = spyOn(input, 'click');
        const [, upload, generate] = openActions();
        expect(upload.textContent).toContain('Upload image');
        expect(generate.textContent).toContain('Generate image');
        upload.click();
        expect(picker).toHaveBeenCalledTimes(1);
        expect(generateAppLogo).not.toHaveBeenCalled();
    });

    it('shows a modal spinner until the generated SVG becomes the selected file', async () => {
        const {fixture, element, changed, generateAppLogo, result, openActions} = setup(true);
        fixture.componentRef.setInput('application', {name: ' Atlas ', initialPrompt: 'Plan a trip'});
        openActions()[2].click();
        fixture.detectChanges();
        const dialog = element.querySelector('dialog');
        expect(dialog.open).toBeTrue();
        expect(dialog.querySelector('.animate-spin')).not.toBeNull();
        expect(dialog.textContent).toContain('Generating your app icon');
        dialog.querySelector('button').click();
        expect(dialog.open).toBeFalse();
        element.querySelector('button').click();
        expect(dialog.open).toBeTrue();
        expect(generateAppLogo).toHaveBeenCalledOnceWith('Atlas', 'Plan a trip');
        expect(changed).not.toHaveBeenCalled();
        const svg = '<svg xmlns="http://www.w3.org/2000/svg"><circle r="4"/></svg>';
        result.next({result: svg});
        fixture.detectChanges();
        expect(dialog.open).toBeFalse();
        expect(changed).toHaveBeenCalledTimes(1);
        const file: File = changed.calls.mostRecent().args[0];
        expect(file.name).toBe('logo.svg');
        expect(file.type).toBe('image/svg+xml');
        expect(await file.text()).toBe(svg);
        expect(element.querySelector('img').src).toMatch(/^blob:/);
    });

    it('uses the name alone and preserves the existing icon when the quota is exhausted', () => {
        const {fixture, element, generateAppLogo, changed, result} = setup(true);
        fixture.componentRef.setInput('imageUrl', 'assets/img/api2app-logo.svg');
        element.querySelector('button').click();
        fixture.detectChanges();
        element.querySelector('div').querySelectorAll('button')[2].click();
        expect(generateAppLogo).toHaveBeenCalledOnceWith('Atlas', undefined);
        result.error({detail: 'Daily usage limit exceeded.'});
        fixture.detectChanges();
        expect(element.querySelector('dialog').textContent).toContain('daily limit');
        expect(element.querySelector('img').src).toContain('api2app-logo.svg');
        expect(changed).not.toHaveBeenCalled();
    });
});
