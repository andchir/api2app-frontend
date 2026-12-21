import { ChangeDetectionStrategy, ChangeDetectorRef, Component, forwardRef, Input, OnDestroy } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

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
    @Input() allowSvg = false;
    previewUrl = '';
    cropPreview = false;

    get acceptedTypes(): string {
        return this.allowSvg ? RASTER_EXTENSIONS + ',.svg' : RASTER_EXTENSIONS;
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

    selectFile(file?: File): void {
        const name = file?.name.toLowerCase();
        if (!name || !this.acceptedTypes.split(',').some(ext => name.endsWith(ext))) {
            return;
        }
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
