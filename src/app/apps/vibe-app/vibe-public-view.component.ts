import { HttpClient } from '@angular/common/http';
import { Component, DestroyRef, inject, input, LOCALE_ID, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';

import { BASE_URL } from '../../../environments/environment';
import { ApiService } from '../../services/api.service';
import { ApplicationService } from '../../services/application.service';
import { ApplicationItem } from '../models/application-item.interface';

@Component({
    selector: 'app-vibe-public-view',
    template: `
        <div class="grid h-dvh place-items-center px-6 text-center text-sm text-slate-500">
            @if (!app().vibeRevision) {
                <p i18n="@@VibeEmptyPreview">Ask the AI assistant to build your application.</p>
            } @else if (failed()) {
                <p role="alert" i18n="@@VibePreviewError">Could not load the application.</p>
            } @else {
                <p role="status" i18n="@@VibeLoadingPreview">Loading preview…</p>
            }
        </div>
    `,
})
export class VibePublicViewComponent implements OnInit {
    readonly app = input.required<ApplicationItem>();
    readonly identifier = input.required<string>();
    readonly vkLaunchParams = input<string>();
    readonly failed = signal(false);
    private readonly http = inject(HttpClient);
    private readonly applicationService = inject(ApplicationService);
    private readonly route = inject(ActivatedRoute);
    private readonly destroyRef = inject(DestroyRef);
    private readonly locale = inject(LOCALE_ID);

    ngOnInit(): void {
        const app = this.app();
        if (!app.vibeRevision) return;
        const backend = new URL(BASE_URL || '/', document.baseURI);
        const embedded = this.route.snapshot.data['embedded'] === true;
        const identifier = app.slug || (embedded ? this.identifier() : app.uuid);
        const path = `${this.locale}/apps/${embedded ? 'embed' : 'shared'}/${encodeURIComponent(identifier)}`;
        const url = new URL(path, backend);
        url.search = window.location.search;
        url.hash = window.location.hash;
        if (!app.adultsOnly && !app.vkAppId) {
            this.openDirect(url);
            return;
        }
        const launchUrl = new URL(`${this.locale}/api/v1/applications/${app.id}/vibe_launch`, backend);
        let sessionId: string | undefined;
        try {
            sessionId = ApiService.getUserSessionId(app.uuid);
        } catch {
            // Embedded browsers may disable local storage.
        }
        this.http.post<{grant: string | null}>(launchUrl.href, {
            sessionId, vkLaunchParams: this.vkLaunchParams(), adultConfirmed: !!app.adultsOnly,
        }, this.applicationService.httpOptions).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
            next: ({grant}) => {
                if (grant) {
                    this.openWithGrant(url, grant);
                } else {
                    this.openDirect(url);
                }
            },
            error: () => this.failed.set(true),
        });
    }

    private openDirect(url: URL): void {
        if (url.href === window.location.href) {
            window.location.reload();
        } else {
            window.location.replace(url.href);
        }
    }

    private openWithGrant(url: URL, grant: string): void {
        // Form navigation works without third-party cookies and keeps the grant out of copied links.
        const form = document.createElement('form');
        form.method = 'post';
        form.action = url.href;
        const field = document.createElement('input');
        field.type = 'hidden';
        field.name = 'grant';
        field.value = grant;
        form.append(field);
        document.body.append(form);
        form.submit();
        form.remove();
    }
}
