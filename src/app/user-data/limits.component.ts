import { Component, Input, LOCALE_ID, Pipe, PipeTransform, inject } from '@angular/core';
import { TableLimits } from './services/user-data.service';

@Pipe({name: 'tableBytes', standalone: true})
export class TableBytesPipe implements PipeTransform {
    private readonly locale = inject(LOCALE_ID);

    transform(bytes: number): string {
        const units = ['byte', 'kilobyte', 'megabyte', 'gigabyte', 'terabyte'];
        let index = 0;
        while (bytes >= 1024 && index < units.length - 1) {
            bytes /= 1024;
            index++;
        }
        return new Intl.NumberFormat(this.locale, {
            style: 'unit', unit: units[index], maximumFractionDigits: 2
        }).format(bytes);
    }
}

@Component({
    selector: 'app-table-limits',
    standalone: true,
    imports: [TableBytesPipe],
    template: `
        <section class="grid gap-4 mb-5 rounded-xl border border-gray-200 bg-white p-4 text-sm sm:grid-cols-3"
                 aria-label="Custom table limits" i18n-aria-label="@@UserDataLimits">
            <div>
                <div class="flex flex-wrap justify-between gap-1">
                    <span class="text-gray-600" i18n="@@UserDataTableUsage">Tables used</span>
                    <strong class="tabular-nums">{{ limits.tables_used }} / {{ limits.tables_limit ?? '∞' }}</strong>
                </div>
                @if (limits.tables_limit) {
                    <progress class="w-full h-1.5 rounded-full overflow-hidden accent-indigo-600"
                              [class.accent-amber-600]="limits.tables_used >= limits.tables_limit"
                              [max]="limits.tables_limit" [value]="limits.tables_used" aria-hidden="true"></progress>
                    @if (limits.tables_used >= limits.tables_limit) {
                        <div class="text-xs text-amber-800" i18n="@@UserDataTableLimitReached">Table limit reached</div>
                    }
                } @else {
                    <div class="text-xs text-gray-500" i18n="@@UserDataUnlimited">Unlimited</div>
                }
            </div>
            @if (limits.files; as files) {
                <div>
                    <div class="flex flex-wrap justify-between gap-1">
                        <span class="text-gray-600" i18n="@@UserDataStorage">File storage</span>
                        <strong class="tabular-nums">{{ files.used_bytes | tableBytes }} / {{ files.limit_bytes | tableBytes }}</strong>
                    </div>
                    <progress class="w-full h-1.5 rounded-full overflow-hidden accent-indigo-600"
                              [class.accent-amber-600]="files.used_bytes >= files.limit_bytes"
                              [max]="files.limit_bytes || 1" [value]="files.used_bytes" aria-hidden="true"></progress>
                    <div class="text-xs text-gray-600">
                        <span i18n="@@UserDataAvailable">Available</span> · {{ remaining | tableBytes }}
                    </div>
                </div>
                <div class="flex flex-wrap justify-between items-start gap-1">
                    <span class="text-gray-600" i18n="@@UserDataFileLimit">Maximum file size</span>
                    <strong>{{ files.max_file_bytes | tableBytes }}</strong>
                </div>
            } @else {
                <div class="sm:col-span-2 text-gray-500" i18n="@@UserDataStorageUnavailable">File storage details are temporarily unavailable.</div>
            }
        </section>
    `
})
export class TableLimitsComponent {
    @Input({required: true}) limits: TableLimits;

    get remaining(): number {
        const files = this.limits.files;
        return Math.max(0, files.limit_bytes - files.used_bytes);
    }
}
