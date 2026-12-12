import { NgIf } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgxTippyModule } from 'ngx-tippy-wrapper';

@Component({
    selector: 'app-editor-toolbar',
    imports: [NgIf, RouterLink, NgxTippyModule],
    templateUrl: './app-editor-toolbar.component.html',
})
export class AppEditorToolbarComponent {
    @Input() saved = false;
    @Input() saving = false;
    @Input() requiresSavedApp = false;
    @Input() previewUrl?: string;
    @Output() settings = new EventEmitter<void>();
    @Output() clone = new EventEmitter<void>();
    @Output() assistant = new EventEmitter<void>();
    @Output() save = new EventEmitter<void>();
}
