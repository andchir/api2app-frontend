import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core';

import { CustomTable } from '../models/custom-table.interface';
import { CustomTableField } from '../models/custom-table-field.interface';
import { inputType, parseValue } from '../models/field-value';
import { RecordPage, TableRow, UserDataService } from '../services/user-data.service';

@Component({
    selector: 'app-table-records',
    templateUrl: './table-records.component.html',
    styleUrls: ['./fields.css'],
    standalone: false
})
export class TableRecordsComponent implements OnInit {
    @Input() table: CustomTable;
    @Output() editing = new EventEmitter<boolean>();
    readonly inputType = inputType;
    columns: CustomTableField[];
    page: RecordPage;
    original: TableRow;
    draft: TableRow;
    files: Record<string, File>;
    deleteId: number;
    confirming = false;
    busy = false;
    error = '';

    constructor(private service: UserDataService) {}

    ngOnInit(): void {
        this.columns = this.table.fields.filter(field => field.field_type !== 'password');
        this.load(1);
    }

    load(page: number): void {
        this.busy = true;
        this.error = '';
        this.service.records(this.table.id, page).subscribe({
            next: response => {
                this.page = response;
                this.busy = false;
            },
            error: err => this.failed(err)
        });
    }

    edit(row?: TableRow): void {
        this.error = '';
        this.original = row;
        this.draft = {};
        this.files = {};
        for (const field of this.table.fields) {
            const key = field.column_name;
            if (['file', 'password'].includes(field.field_type)) {
                continue;
            }
            const value = row ? row[key] : field.default_value;
            this.draft[key] = field.field_type === 'boolean' && value != null ? !!value : value;
        }
        this.editing.emit(true);
    }

    cancel(): void {
        this.draft = null;
        this.files = {};
        this.error = '';
        this.editing.emit(false);
    }

    selectFile(key: string, input: HTMLInputElement): void {
        const file = input.files?.[0];
        if (file) {
            this.files[key] = file;
            delete this.draft[key];
            input.value = '';
        }
    }

    removeFile(key: string): void {
        if (this.files[key]) {
            // Cancelling a replacement keeps the saved attachment.
            delete this.files[key];
        } else {
            this.draft[key] = null;
        }
    }

    fileSize(bytes: number): string {
        if (bytes < 1024) {
            return bytes + ' B';
        }
        return bytes < 1024 ** 2
            ? (bytes / 1024).toFixed(1) + ' KB'
            : (bytes / 1024 ** 2).toFixed(1) + ' MB';
    }

    save(): void {
        const data = {};
        try {
            for (const field of this.table.fields) {
                const key = field.column_name;
                const value = this.draft[key];
                if (field.field_type === 'file') {
                    if (value === null && !this.files[key]) {
                        data[key] = null;
                    }
                    continue;
                }
                if (field.field_type === 'password' && !value && (this.original || !field.required)) {
                    continue;
                }
                if (this.original && value === this.original[key]) {
                    continue;
                }
                data[key] = parseValue(field, value);
            }
        } catch (error) {
            this.error = error.message;
            return;
        }
        this.busy = true;
        this.service.saveRecord(this.table.id, this.original?.['id'], data, this.files).subscribe({
            next: () => {
                this.cancel();
                this.load(this.original ? this.page.page : 1);
            },
            error: err => this.failed(err)
        });
    }

    remove(): void {
        this.busy = true;
        this.service.deleteRecord(this.table.id, this.deleteId).subscribe({
            next: () => this.load(this.page.page),
            error: err => this.failed(err)
        });
    }

    private failed(err: any): void {
        this.error = err?.detail || $localize `Error.`;
        this.busy = false;
    }
}
