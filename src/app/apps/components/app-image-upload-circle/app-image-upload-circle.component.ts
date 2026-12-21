import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, forwardRef, inject, Input, OnDestroy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

import { ApplicationService } from '../../../services/application.service';
import { ApplicationItem } from '../../models/application-item.interface';

const RASTER_EXTENSIONS = '.png,.jpg,.jpeg,.webp';

@Component({
    selector: 'app-upload-image-circle',
    templateUrl: 'app-image-upload-circle.component.html',
    providers: [{
            provide: NG_VALUE_ACCESSOR,
            useExisting: forwardRef(() => ImageUploadCircleComponent),
            multi: true
        }],
    changeDetection: ChangeDetectionStrategy.OnPush,
    standalone: false
})
export class ImageUploadCircleComponent implements ControlValueAccessor, OnDestroy {

    @Input() imageUrl: string;
    @Input() application?: Pick<ApplicationItem, 'name' | 'initialPrompt'>;
    private readonly applicationService = inject(ApplicationService, {optional: true});
    private readonly destroyRef = inject(DestroyRef);
    actionsOpen = false;
    generating = false;
    generationError = '';
    previewUrl = '';
    cropPreview = false;

    get acceptedTypes(): string {
        return this.application ? RASTER_EXTENSIONS + ',.svg' : RASTER_EXTENSIONS;
    }

    constructor(
        private cdr: ChangeDetectorRef
    ) {}

    onChange(_: any) {}

    onTouched(_: any) {}

    writeValue(value: File | null) {
        if (this.previewUrl) {
            URL.revokeObjectURL(this.previewUrl);
        }
        const svg = value?.name.toLowerCase().endsWith('.svg');
        this.cropPreview = !!value && !svg;
        const preview = svg ? value.slice(0, value.size, 'image/svg+xml') : value;
        this.previewUrl = preview ? URL.createObjectURL(preview) : '';
        this.cdr.markForCheck();
    }

    ngOnDestroy(): void {
        if (this.previewUrl) {
            URL.revokeObjectURL(this.previewUrl);
        }
    }

    registerOnChange(fn: (_: any) => void) {
        this.onChange = fn;
    }

    registerOnTouched(fn: (_: any) => void) {
        this.onTouched = fn;
    }

    openPicker(input: HTMLInputElement, dialog: HTMLDialogElement): void {
        if (this.generating) {
            dialog.showModal();
        } else if (this.application) {
            this.actionsOpen = true;
        } else {
            input.click();
        }
    }

    generateLogo(dialog: HTMLDialogElement): void {
        this.actionsOpen = false;
        if (!this.application || !this.applicationService || this.generating) {
            return;
        }
        const name = this.application.name?.trim();
        this.generationError = name ? '' : $localize`Enter Application Name`;
        dialog.showModal();
        if (!name) {
            return;
        }
        this.generating = true;
        this.applicationService.generateAppLogo(name, this.application.initialPrompt?.trim() || undefined)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: ({result}) => {
                    this.generating = false;
                    this.selectFile(new File([result], 'logo.svg', {type: 'image/svg+xml'}));
                    dialog.close();
                },
                error: error => {
                    this.generating = false;
                    this.generationError = error?.detail === 'Daily usage limit exceeded.'
                        ? $localize`:@@LogoDailyLimit:You've reached the daily limit for app icons. Try again tomorrow.`
                        : $localize`:@@LogoGenerationError:Could not generate the app icon. Please try again.`;
                    if (!dialog.open) {
                        dialog.showModal();
                    }
                    this.cdr.markForCheck();
                }
            });
    }

    closeOnFocusOut(event: FocusEvent): void {
        if (!(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node)) {
            this.actionsOpen = false;
        }
    }

    selectFile(file?: File): void {
        const name = file?.name.toLowerCase();
        if (this.generating || !name || !this.acceptedTypes.split(',').some(ext => name.endsWith(ext))) {
            return;
        }
        this.actionsOpen = false;
        this.writeValue(file);
        this.onChange(file);
    }

    dropHandler(event: DragEvent): void {
        event.preventDefault();
        event.stopPropagation();
        this.selectFile(event.dataTransfer?.files[0]);
        (event.target as HTMLElement).classList.remove('border-green-500');
    }

    dragOverHandler(event: DragEvent): void {
        event.preventDefault();
    }

    dragEnter(event: DragEvent): void {
        (event.target as HTMLElement).classList.add('border-green-500');
    }

    dragLeave(event: DragEvent): void {
        (event.target as HTMLElement).classList.remove('border-green-500');
    }
}
