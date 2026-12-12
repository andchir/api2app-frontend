import { NgClass, NgIf } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { ApplicationItem } from '../models/application-item.interface';

@Component({
    selector: 'app-editor-settings',
    imports: [FormsModule, NgClass, NgIf],
    templateUrl: './app-editor-settings.component.html',
})
export class AppEditorSettingsComponent {
    @Input({ required: true }) data: ApplicationItem;
    @Input() open = false;
    @Output() closed = new EventEmitter<void>();
    @Output() priceChange = new EventEmitter<number>();

    get vibeCoding(): boolean {
        return this.data.appType === 'vibe_coding';
    }
}
