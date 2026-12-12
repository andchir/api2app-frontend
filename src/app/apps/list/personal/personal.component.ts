import { Component, Inject, LOCALE_ID, OnDestroy, OnInit, ViewChild, ViewContainerRef } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

import { take } from 'rxjs/operators';
import { takeUntil } from 'rxjs';

import { AuthService } from '../../../services/auth.service';
import { ApplicationItem } from '../../models/application-item.interface';
import { ListAbstractComponent } from '../../../list.component.abstract';
import { ApplicationService } from '../../../services/application.service';
import { ModalService } from '../../../services/modal.service';
import { ApplicationImportComponent } from '../../app-import/app-import.component';

@Component({
    selector: 'app-apps-list-personal',
    templateUrl: './personal.component.html',
    styleUrls: [],
    standalone: false
})
export class ApplicationsListPersonalComponent extends ListAbstractComponent<ApplicationItem> implements OnInit, OnDestroy {

    slugError = '';

    @ViewChild('dynamic', { read: ViewContainerRef })
    private viewRef: ViewContainerRef;

    constructor(
        @Inject(LOCALE_ID) locale: string,
        route: ActivatedRoute,
        router: Router,
        authService: AuthService,
        protected override dataService: ApplicationService,
        private modalService: ModalService
    ) {
        super(locale, route, router, authService, dataService);
    }

    getData(): void {
        this.loading = true;
        this.dataService.getList(this.currentPage, this.searchWord)
            .pipe(takeUntil(this.destroyed$))
            .subscribe({
                next: (res) => {
                    this.items = res.results;
                    this.totalRecords = res.count;
                    this.onDataLoaded();
                },
                error: (err) => {
                    console.log(err);
                    this.loading = false;
                }
            });
    }

    viewItem(item: ApplicationItem): void {
        this.router.navigate(['/apps/edit/', item.id]);
    }

    viewSharedUrl(item: ApplicationItem): void {
        this.selectItem(item);
        this.isShareActive = true;
    }

    downloadItem(item: ApplicationItem): void {
        this.message = '';
        this.messageType = 'error';
        this.loading = true;
        this.dataService.downloadItem(item.uuid)
            .pipe(takeUntil(this.destroyed$))
            .subscribe({
                next: (archive) => {
                    this.loading = false;
                    void ApplicationService.downloadFile(archive, `${item.uuid}.zip`);
                },
                error: () => {
                    this.loading = false;
                    this.message = item.appType === 'vibe_coding' && !item.vibeRevision
                        ? $localize`:@@VibeDownloadEmpty:Generate the application with the AI assistant before downloading its files.`
                        : $localize`:@@ApplicationDownloadError:Could not download the application.`;
                }
            });
    }

    showImportApiModal():void {
        const initialData = {};
        this.modalService.showDynamicComponent(this.viewRef, ApplicationImportComponent, initialData)
            .pipe(take(1))
            .pipe(take(1))
            .subscribe({
                next: (reason) => {
                    if (reason === 'submit') {
                        this.getData();
                    }
                },
                error: (err) => {

                }
            });
    }

    itemSlugSave(slugValue: string): void {
        if (!this.selectedItem || this.loading) {
            return;
        }
        this.loading = true;
        this.slugError = '';
        const itemId = this.selectedItem.id;
        this.dataService.saveSlug(itemId, slugValue.trim() || null)
            .pipe(takeUntil(this.destroyed$))
            .subscribe({
                next: ({slug}) => {
                    const item = this.items.find(item => item.id === itemId);
                    if (item) {
                        item.slug = slug;
                    }
                    if (this.selectedItem?.id === itemId) {
                        this.selectedItem.slug = slug;
                    }
                    this.loading = false;
                },
                error: (err) => {
                    this.loading = false;
                    if (this.selectedItem?.id === itemId) {
                        this.slugError = Array.isArray(err?.slug)
                            ? err.slug.join(' ')
                            : err?.detail || $localize `Failed to save the application name.`;
                    }
                }
            });
    }
}
