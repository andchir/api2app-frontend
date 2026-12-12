import { NgIf } from '@angular/common';
import { ChangeDetectorRef, Component, Input, OnChanges, OnDestroy, SimpleChanges } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { Subscription } from 'rxjs';

import { ApplicationService } from '../../services/application.service';
import { ElementIframeComponent } from '../components/elements/element-iframe/element-iframe.component';

@Component({
    selector: 'app-vibe-frame',
    imports: [NgIf, ElementIframeComponent],
    host: { class: 'relative block w-full' },
    template: `
        <app-element-iframe [isolatedDocument]="document" [iframeTitle]="name" [height]="height"
                            [useResizer]="editor" [useRefreshButton]="editor" [border]="editor"
                            (refreshContent)="reload()"></app-element-iframe>
        <div *ngIf="!document" class="pointer-events-none absolute inset-x-0 top-0 grid place-items-center px-6 text-center text-sm text-slate-500"
             [style.height]="placeholderHeight">
            <p *ngIf="loading" role="status" i18n="@@VibeLoadingPreview">Loading preview…</p>
            <p *ngIf="!loading && !failed" i18n="@@VibeEmptyPreview">Ask the AI assistant to build your application.</p>
        </div>
        <p *ngIf="failed" role="alert" class="absolute inset-x-4 bottom-4 rounded-lg bg-red-50 px-4 py-3 text-center text-sm text-red-800"
           i18n="@@VibePreviewError">Could not load the application.</p>
    `
})
export class VibeAppFrameComponent implements OnChanges, OnDestroy {
    @Input() itemId?: number;
    @Input() name = '';
    @Input() revision?: string | null;
    @Input() editor = false;
    @Input() height: number | string = '100dvh';
    document: SafeHtml | null = null;
    loading = false;
    failed = false;
    private request?: Subscription;

    constructor(
        private applicationService: ApplicationService,
        private sanitizer: DomSanitizer,
        private cdr: ChangeDetectorRef,
    ) {}

    get placeholderHeight(): string {
        return typeof this.height === 'number' ? `${this.height}px` : this.height;
    }

    ngOnChanges(changes: SimpleChanges): void {
        if (changes['itemId']) {
            this.document = null;
        }
        if (changes['itemId'] || changes['revision']) {
            this.reload();
        }
    }

    reload(): void {
        this.request?.unsubscribe();
        this.failed = false;
        this.loading = !!this.itemId;
        if (!this.itemId) {
            return;
        }
        this.request = this.applicationService.getVibePreview(this.itemId).subscribe({
            next: ({html}) => {
                // Generated markup is used exclusively as srcdoc of the opaque-origin sandbox above.
                this.document = html === null ? null : this.sanitizer.bypassSecurityTrustHtml(html);
                this.loading = false;
                this.cdr.markForCheck();
            },
            error: () => {
                this.loading = false;
                this.failed = true;
                this.cdr.markForCheck();
            },
        });
    }

    ngOnDestroy(): void {
        this.request?.unsubscribe();
    }
}
