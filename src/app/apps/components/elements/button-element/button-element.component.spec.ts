import '@angular/localize/init';

import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ApiItem } from '../../../../apis/models/api-item.interface';
import { AppBlockElement } from '../../../models/app-block.interface';
import { ApplicationItem } from '../../../models/application-item.interface';
import { AppPriceService } from '../../../app-shared/app-price.service';
import { ButtonElementComponent } from './button-element.component';

describe('ButtonElementComponent', () => {
    let fixture: ComponentFixture<ButtonElementComponent>;
    let component: ButtonElementComponent;
    let appPriceService: AppPriceService;

    beforeEach(() => {
        TestBed.configureTestingModule({
            imports: [ButtonElementComponent],
            providers: [AppPriceService]
        });
        fixture = TestBed.createComponent(ButtonElementComponent);
        component = fixture.componentInstance;
        appPriceService = TestBed.inject(AppPriceService);
        component.options = {text: 'Run for {APP_PRICE} rub.'};
    });

    afterEach(() => fixture.destroy());

    it('replaces the placeholder and updates the text when a price parameter changes', () => {
        const application = {pricePerUse: 10} as ApplicationItem;
        const apiItem = {
            uuid: 'main-api',
            pricePerUse: 10,
            pricePerUseParams: [{name: 'quality', value: 'high', multiplier: 2}]
        } as ApiItem;
        const elements = [{
            type: 'input-text',
            value: 'high',
            options: {
                inputApiUuid: 'main-api',
                inputApiFieldName: 'quality',
                inputApiFieldType: 'input'
            }
        }] as AppBlockElement[];
        appPriceService.update(application, [apiItem], elements);
        fixture.detectChanges();

        expect(fixture.nativeElement.textContent.trim()).toBe('Run for 20 rub.');

        elements[0].value = 'normal';
        appPriceService.update(application, [apiItem], elements);
        fixture.detectChanges();

        expect(fixture.nativeElement.textContent.trim()).toBe('Run for 10 rub.');
        expect(component.options.text).toBe('Run for {APP_PRICE} rub.');
    });

    it('leaves button text without the placeholder unchanged', () => {
        component.options.text = 'Run';
        appPriceService.setBasePrice(10);
        fixture.detectChanges();

        expect(fixture.nativeElement.textContent.trim()).toBe('Run');
    });

    it('emits a click on the parent element', () => {
        const click = jasmine.createSpy('click');
        component.elementClick.subscribe(click);
        fixture.detectChanges();

        (fixture.nativeElement.querySelector('button') as HTMLButtonElement).click();

        expect(click).toHaveBeenCalledTimes(1);
    });
});
