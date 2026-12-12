import { NgIf } from '@angular/common';
import { Component, Input } from '@angular/core';
import { RouterLink, UrlTree } from '@angular/router';

@Component({
    selector: 'app-view-back',
    imports: [NgIf, RouterLink],
    template: `
        <div class="fixed top-2 left-2 lg:top-4 lg:left-4 z-20" *ngIf="url">
            <button type="button"
                    class="text-gray-900 bg-white border border-gray-300 focus:outline-none hover:bg-gray-100 focus:ring-4 focus:ring-gray-100 font-medium rounded-lg px-2 py-1 lg:px-4 lg:py-2 text-2xl"
                    title="Back"
                    i18n-title
                    [routerLink]="url">
                <i class="bi bi-chevron-left" aria-hidden="true"></i>
            </button>
        </div>
    `,
})
export class AppViewBackComponent {
    @Input() url?: UrlTree;
}
