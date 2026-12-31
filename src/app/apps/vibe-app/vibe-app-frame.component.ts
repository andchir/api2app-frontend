import { NgIf } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectorRef, Component, HostListener, Input, OnChanges, OnDestroy, SimpleChanges, viewChild } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { finalize, Subscription } from 'rxjs';

import { ApiService } from '../../services/api.service';
import { ApplicationService, VibeApiOptions } from '../../services/application.service';
import { ElementIframeComponent } from '../components/elements/element-iframe/element-iframe.component';

@Component({
    selector: 'app-vibe-frame',
    imports: [NgIf, ElementIframeComponent],
    host: { class: 'relative block w-full' },
    template: `
        <app-element-iframe [isolatedUrl]="documentUrl" [iframeTitle]="name" [height]="height"
                            [useResizer]="editor" [useRefreshButton]="editor" [border]="editor"
                            (refreshContent)="reload()"></app-element-iframe>
        <div *ngIf="!documentUrl" class="pointer-events-none absolute inset-x-0 top-0 grid place-items-center px-6 text-center text-sm text-slate-500"
             [style.height]="placeholderHeight">
            @if (loading) {
                <p role="status" i18n="@@VibeLoadingPreview">Loading preview…</p>
            } @else if (editor && !itemId) {
                <p class="max-w-md" i18n="@@VibeUnsavedPreview">Choose a name for your application and click “Save”. The AI assistant will open automatically.</p>
            } @else if (!failed) {
                <p i18n="@@VibeEmptyPreview">Ask the AI assistant to build your application.</p>
            }
        </div>
        <p *ngIf="failed" role="alert" class="absolute inset-x-4 bottom-4 rounded-lg bg-red-50 px-4 py-3 text-center text-sm text-red-800"
           i18n="@@VibePreviewError">Could not load the application.</p>
    `
})
export class VibeAppFrameComponent implements OnChanges, OnDestroy {
    @Input() itemId?: number;
    @Input() appUuid?: string;
    @Input() name = '';
    @Input() revision?: string | null;
    @Input() vkLaunchParams?: string;
    @Input() editor = false;
    @Input() height: number | string = '100dvh';
    documentUrl: SafeResourceUrl | null = null;
    loading = false;
    failed = false;
    private readonly iframe = viewChild(ElementIframeComponent);
    private request?: Subscription;
    private apiRequests = new Subscription();
    private bridgeToken?: string;
    private documentOrigin?: string;

    constructor(
        private applicationService: ApplicationService,
        private sanitizer: DomSanitizer,
        private cdr: ChangeDetectorRef,
    ) {}

    get placeholderHeight(): string {
        return typeof this.height === 'number' ? `${this.height}px` : this.height;
    }

    ngOnChanges(changes: SimpleChanges): void {
        if (changes['itemId'] || changes['revision']) {
            this.reload();
        }
    }

    reload(): void {
        this.request?.unsubscribe();
        this.apiRequests.unsubscribe();
        this.apiRequests = new Subscription();
        this.bridgeToken = undefined;
        this.documentOrigin = undefined;
        this.documentUrl = null;
        this.failed = false;
        this.loading = !!this.itemId;
        if (!this.itemId) {
            return;
        }
        const itemId = this.itemId;
        this.request = this.applicationService.getVibePreview(itemId).subscribe({
            next: ({bridgeToken}) => {
                if (bridgeToken) {
                    const url = new URL(this.applicationService.getVibeDocumentUrl(itemId, bridgeToken), document.baseURI);
                    this.bridgeToken = bridgeToken;
                    this.documentOrigin = url.origin;
                    this.documentUrl = this.sanitizer.bypassSecurityTrustResourceUrl(url.href);
                }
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

    @HostListener('window:message', ['$event'])
    onApiRequest(event: MessageEvent): void {
        if (!this.itemId || !this.bridgeToken || event.origin !== this.documentOrigin
            || event.source !== this.iframe()?.iframeEl()?.nativeElement.contentWindow) {
            return;
        }
        const {data, ports: [port]} = event;
        if (!port || data?.type !== 'api2app:call-api' || data.token !== this.bridgeToken) {
            return;
        }
        if (typeof data.uuid !== 'string' || !/^[\da-f-]{36}$/i.test(data.uuid)) {
            port.postMessage({status: 400});
            port.close();
            return;
        }
        const options: VibeApiOptions = data.options && typeof data.options === 'object' ? data.options : {};
        const session: {sessionId?: string; dateSessionId?: string; vkLaunchParams?: string} = {
            vkLaunchParams: this.vkLaunchParams || undefined,
        };
        try {
            if (this.appUuid) {
                session.sessionId = ApiService.getUserSessionId(this.appUuid);
                session.dateSessionId = ApiService.getUserSessionId(this.appUuid, true);
            }
        } catch {
            // Some embedded browsers disable local storage.
        }
        this.apiRequests.add(this.applicationService.callVibeApi(this.itemId, data.uuid, options, session).pipe(
            finalize(() => port.close()),
        ).subscribe({
            next: response => port.postMessage({
                status: response.status, contentType: response.headers.get('Content-Type'), body: response.body,
            }),
            error: (error: unknown) => port.postMessage(error instanceof HttpErrorResponse ? {
                status: error.status, contentType: error.headers.get('Content-Type'), body: error.error,
            } : {status: 0}),
        }));
    }

    ngOnDestroy(): void {
        this.request?.unsubscribe();
        this.apiRequests.unsubscribe();
    }
}
