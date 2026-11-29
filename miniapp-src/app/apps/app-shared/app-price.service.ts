import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';

import { ApiItem } from '../../apis/models/api-item.interface';
import { PricePerUseParam } from '../../apis/models/price-per-use-param.interface';
import { ApplicationService } from '../../services/application.service';
import { AppBlockElement } from '../models/app-block.interface';
import { ApplicationItem } from '../models/application-item.interface';

@Injectable()
export class AppPriceService {
    private readonly pricePerUseSubject = new BehaviorSubject<number>(0);
    readonly pricePerUse$: Observable<number> = this.pricePerUseSubject.asObservable();

    get pricePerUse(): number {
        return this.pricePerUseSubject.value;
    }

    setBasePrice(pricePerUse: number = 0): void {
        this.pricePerUseSubject.next(this.normalizePrice(pricePerUse));
    }

    update(application: ApplicationItem, apiItems: ApiItem[], elements: AppBlockElement[]): void {
        const basePrice = this.normalizePrice(application.pricePerUse);
        const mainApi = apiItems.find(apiItem => this.normalizePrice(apiItem.pricePerUse) === basePrice);
        if (!mainApi) {
            this.setBasePrice(basePrice);
            return;
        }

        const pricePerUse = (mainApi.pricePerUseParams || []).reduce((price, param) => {
            const multiplier = Number(param.multiplier);
            return this.paramMatches(param, mainApi, elements) && Number.isFinite(multiplier)
                ? price * multiplier
                : price;
        }, basePrice);
        this.pricePerUseSubject.next(this.normalizePrice(pricePerUse));
    }

    private paramMatches(param: PricePerUseParam, apiItem: ApiItem, elements: AppBlockElement[]): boolean {
        if (!param.name) {
            return false;
        }
        const element = elements.find(item => item.options?.inputApiUuid === apiItem.uuid
            && item.options?.inputApiFieldType === 'input'
            && String(item.options?.inputApiFieldName) === param.name);
        if (!element) {
            return false;
        }
        const sourceElement = element.valueFrom
            ? elements.find(item => item.name === element.valueFrom) || element
            : element;
        const value = ApplicationService.getElementValue(sourceElement);
        return String(value ?? '').trim() === String(param.value ?? '').trim();
    }

    private normalizePrice(price: number): number {
        const numericPrice = Number(price);
        return Number.isFinite(numericPrice) ? Number(numericPrice.toFixed(12)) : 0;
    }
}
