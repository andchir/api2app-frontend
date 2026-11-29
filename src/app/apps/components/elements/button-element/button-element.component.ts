import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';

import { AppPriceService } from '../../../app-shared/app-price.service';

@Component({
    selector: 'app-button-element',
    templateUrl: './button-element.component.html',
    imports: [CommonModule]
})
export class ButtonElementComponent {
    @Input() options: any;
    @Input() editorMode = false;
    @Output() elementClick = new EventEmitter<void>();

    constructor(protected appPriceService: AppPriceService) {}

    getText(pricePerUse: number | null): string {
        const text = String(this.options?.text ?? '');
        return text.replace(/\{APP_PRICE\}/g, String(pricePerUse ?? 0));
    }
}
