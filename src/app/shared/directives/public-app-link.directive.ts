import { Location } from '@angular/common';
import { computed, Directive, inject, input, LOCALE_ID } from '@angular/core';
import { Router } from '@angular/router';

import { BASE_URL } from '../../../environments/environment';
import { ApplicationItem } from '../../apps/models/application-item.interface';

@Directive({
    selector: 'a[appPublicLink]',
    host: {'[attr.href]': 'href()', '(click)': 'onClick($event)'},
})
export class PublicAppLinkDirective {
    readonly appPublicLink = input.required<ApplicationItem>();
    private readonly router = inject(Router);
    private readonly location = inject(Location);
    private readonly locale = inject(LOCALE_ID);
    private readonly path = computed(() => {
        const app = this.appPublicLink();
        return '/apps/shared/' + encodeURIComponent(app.slug || app.uuid);
    });
    readonly href = computed(() => this.appPublicLink().appType === 'vibe_coding'
        ? new URL(this.locale + this.path(), new URL(BASE_URL || '/', document.baseURI)).href
        : this.location.prepareExternalUrl(this.path()));

    onClick(event: MouseEvent): void {
        if (this.appPublicLink().appType === 'vibe_coding' || event.button !== 0 ||
            event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        void this.router.navigateByUrl(this.path());
    }
}
