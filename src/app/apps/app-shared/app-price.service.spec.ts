import '@angular/localize/init';

import { ApiItem } from '../../apis/models/api-item.interface';
import { AppBlockElement } from '../models/app-block.interface';
import { ApplicationItem } from '../models/application-item.interface';
import { AppPriceService } from './app-price.service';

describe('AppPriceService', () => {
    let service: AppPriceService;
    let application: ApplicationItem;
    let mainApi: ApiItem;
    let elements: AppBlockElement[];

    beforeEach(() => {
        service = new AppPriceService();
        application = {pricePerUse: 10} as ApplicationItem;
        mainApi = {
            uuid: 'main-api',
            pricePerUse: 10,
            pricePerUseParams: [{name: 'quality', value: 'high', multiplier: 2}]
        } as ApiItem;
        elements = [{
            type: 'input-text',
            value: 'high',
            options: {
                inputApiUuid: 'main-api',
                inputApiFieldName: 'quality',
                inputApiFieldType: 'input'
            }
        }];
    });

    it('uses the application price until the main API is available', () => {
        service.update(application, [], elements);

        expect(service.pricePerUse).toBe(10);
    });

    it('multiplies the base price when the parameter value matches', () => {
        service.update(application, [mainApi], elements);

        expect(service.pricePerUse).toBe(20);
    });

    it('rounds the calculated price up to a whole number', () => {
        mainApi.pricePerUseParams = [{name: 'quality', value: 'high', multiplier: 1.01}];

        service.update(application, [mainApi], elements);

        expect(service.pricePerUse).toBe(11);
    });

    it('keeps the base price when the parameter value does not match', () => {
        elements[0].value = 'normal';

        service.update(application, [mainApi], elements);

        expect(service.pricePerUse).toBe(10);
    });

    it('applies every matching multiplier', () => {
        mainApi.pricePerUseParams.push({name: 'quality', value: 'high', multiplier: 1.5});

        service.update(application, [mainApi], elements);

        expect(service.pricePerUse).toBe(30);
    });

    it('selects the API whose base price matches the application price', () => {
        const anotherApi = {
            ...mainApi,
            uuid: 'another-api',
            pricePerUse: 5,
            pricePerUseParams: [{name: 'quality', value: 'high', multiplier: 3}]
        } as ApiItem;

        service.update(application, [anotherApi, mainApi], elements);

        expect(service.pricePerUse).toBe(20);
    });

    it('updates subscribers with the recalculated price', () => {
        const prices: number[] = [];
        service.pricePerUse$.subscribe(price => prices.push(price));

        service.update(application, [mainApi], elements);
        elements[0].value = 'normal';
        service.update(application, [mainApi], elements);

        expect(prices).toEqual([0, 20, 10]);
    });
});
