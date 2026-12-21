import { AfterViewInit, ChangeDetectorRef, Component, DestroyRef, Input, ViewChild, ViewContainerRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { take } from 'rxjs';

import { ApplicationService } from '../../services/application.service';
import { ModalService } from '../../services/modal.service';
import { SharedModule } from '../../shared.module';
import { ConfirmComponent } from '../../shared/confirm/confirm.component';
import { EditAppAiComponent } from '../app-create/edit-app-ai/edit-app-ai.component';
import { AppEditorSettingsComponent } from '../components/app-editor-settings.component';
import { AppEditorToolbarComponent } from '../components/app-editor-toolbar.component';
import { ApplicationItem } from '../models/application-item.interface';
import { VibeAppFrameComponent } from './vibe-app-frame.component';

const DEFAULT_PREVIEW_HEIGHT = 600;

@Component({
    selector: 'app-vibe-editor',
    imports: [SharedModule, AppEditorSettingsComponent, AppEditorToolbarComponent, VibeAppFrameComponent],
    providers: [ModalService],
    templateUrl: './vibe-app-editor.component.html',
})
export class VibeAppEditorComponent implements AfterViewInit {
    @Input() set item(value: ApplicationItem | undefined) {
        if (value) {
            this.data = {...value, name: value.name ?? '', vibeIframeHeight: value.vibeIframeHeight ?? DEFAULT_PREVIEW_HEIGHT};
            this.previewUrl = this.applicationService.getPreviewUrl(value);
        }
    }

    @ViewChild('modalSlot', {read: ViewContainerRef}) private modalSlot: ViewContainerRef;
    data: ApplicationItem = {
        ...ApplicationService.getDefault(),
        name: $localize`:@@VibeNewApp:New application`,
        appType: 'vibe_coding',
        vibeIframeHeight: DEFAULT_PREVIEW_HEIGHT,
    };
    files: {image: File | null} = {image: null};
    previewUrl?: string;
    saving = false;
    settingsOpen = false;
    message = '';
    messageType: 'success' | 'error' = 'error';

    constructor(
        private applicationService: ApplicationService,
        private modalService: ModalService,
        private route: ActivatedRoute,
        private router: Router,
        private destroyRef: DestroyRef,
        private cdr: ChangeDetectorRef,
    ) {}

    private get validPreviewHeight(): boolean {
        const height = this.data.vibeIframeHeight;
        return Number.isInteger(height) && height >= 200 && height <= 2400;
    }

    get previewHeight(): number {
        return this.validPreviewHeight ? this.data.vibeIframeHeight : DEFAULT_PREVIEW_HEIGHT;
    }

    ngAfterViewInit(): void {
        if (this.data.id && this.route.snapshot.queryParamMap.has('assistant')) {
            const queryParams = {...this.route.snapshot.queryParams};
            delete queryParams['assistant'];
            void this.router.navigate([], {relativeTo: this.route, queryParams, replaceUrl: true});
            this.openAssistant();
        }
    }

    saveData(): void {
        if (this.saving) {
            return;
        }
        const {id, shared, hidden, maintenance, adultsOnly, vibeIframeHeight} = this.data;
        const name = this.data.name.trim();
        if (!name) {
            this.showMessage($localize`Enter Application Name`);
            return;
        }
        if (!this.validPreviewHeight) {
            this.settingsOpen = true;
            this.message = '';
            return;
        }

        const formData = this.applicationService.creteFormData({
            name,
            language: this.data.language || this.applicationService.locale,
            appType: 'vibe_coding',
            shared: !!shared,
            hidden: !!hidden,
            maintenance: !!maintenance,
            adultsOnly: !!adultsOnly,
            vibeIframeHeight,
            vkAppId: this.data.vkAppId,
            vkSecretKey: this.data.vkSecretKey,
            vkServiceKey: this.data.vkServiceKey,
            vkToken: this.data.vkToken,
        }, this.files);
        this.saving = true;
        this.message = '';
        this.applicationService.updateItem(formData, id)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (saved) => {
                    this.item = saved;
                    this.files.image = null;
                    this.saving = false;
                    this.showMessage($localize`Saved successfully.`, 'success');
                    if (!id) {
                        void this.router.navigate(['/apps', 'edit', saved.id], {queryParams: {assistant: 1}, replaceUrl: true});
                    }
                },
                error: (err) => {
                    this.saving = false;
                    this.showMessage(err?.image?.[0] || $localize`:@@VibeSaveError:Could not save the application.`);
                },
            });
    }

    cloneApplication(): void {
        this.modalService.showDynamicComponent(this.modalSlot, ConfirmComponent, {
            message: $localize`Are you sure you want to clone this application?`,
            isActive: true,
        }).pipe(take(1), takeUntilDestroyed(this.destroyRef)).subscribe(reason => {
            if (reason === 'confirmed') {
                this.applicationService.cloneItem(this.data.uuid)
                    .pipe(takeUntilDestroyed(this.destroyRef))
                    .subscribe({
                        next: () => void this.router.navigate(['/apps', 'personal']),
                        error: error => this.showMessage(error?.detail || $localize`Error.`),
                    });
            }
        });
    }

    openAssistant(): void {
        if (!this.data.id) {
            return;
        }
        this.message = '';
        this.modalService.showDynamicComponent(this.modalSlot, EditAppAiComponent, {
            vibeAppId: this.data.id,
            vibeRevision: this.data.vibeRevision,
            initialPrompt: this.data.initialPrompt,
            selectedApiList: [...(this.data.vibeApis ?? [])],
        })
            .pipe(take(1), takeUntilDestroyed(this.destroyRef))
            .subscribe(reason => {
                if (reason === 'submit') {
                    if (!this.data.vibeRevision) {
                        this.data.initialPrompt = this.modalService.content.prompt.trim();
                    }
                    this.data.vibeRevision = this.modalService.content.vibeRevision;
                    this.data.vibeApis = this.modalService.content.selectedApiList;
                    this.showMessage($localize`:@@VibeAppSaved:Application saved.`, 'success');
                }
            });
    }

    private showMessage(message: string, type: 'success' | 'error' = 'error'): void {
        this.message = message;
        this.messageType = type;
        this.cdr.markForCheck();
    }
}
