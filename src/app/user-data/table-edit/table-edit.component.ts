import { Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

import { Subject, takeUntil } from 'rxjs';

import { inputType, parseValue } from '../models/field-value';
import { CustomTable } from '../models/custom-table.interface';
import { CustomTableField } from '../models/custom-table-field.interface';
import { UserDataService } from '../services/user-data.service';

@Component({
    selector: 'app-user-data-table-edit',
    templateUrl: './table-edit.component.html',
    styleUrls: ['./fields.css'],
    standalone: false
})
export class UserDataTableEditComponent implements OnInit, OnDestroy {

    readonly limits$ = this.userDataService.limits$;
    itemId = 0;
    data: CustomTable = UserDataTableEditComponent.getDefaultTable();
    fieldTypes = [
        {name: 'string', title: $localize`:@@UserDataFieldTypeString:String`},
        {name: 'text', title: $localize`:@@UserDataFieldTypeText:Text`},
        {name: 'integer', title: $localize`:@@UserDataFieldTypeInteger:Integer`},
        {name: 'float', title: $localize`:@@UserDataFieldTypeFloat:Float`},
        {name: 'boolean', title: $localize`:@@UserDataFieldTypeBoolean:Boolean`},
        {name: 'date', title: $localize`:@@UserDataFieldTypeDate:Date`},
        {name: 'datetime', title: $localize`:@@UserDataFieldTypeDateTime:DateTime`},
        {name: 'json', title: $localize`:@@UserDataFieldTypeJson:JSON`},
        {name: 'login', title: $localize`:@@UserDataLogin:Login`},
        {name: 'password', title: $localize`:@@UserDataPassword:Password`},
        {name: 'file', title: $localize`:@@UserDataFieldTypeFile:File`}
    ];
    errors: {[name: string]: string[]} = {};
    message = '';
    messageType: 'error'|'success' = 'error';
    loading = false;
    submitted = false;
    createApiLoading = false;
    accessKeyVisible = false;
    hiddenAccessKey = '************************';
    showAccessKeyLabel = $localize`:@@UserDataShowAccessKey:Show access key`;
    hideAccessKeyLabel = $localize`:@@UserDataHideAccessKey:Hide access key`;
    readonly inputType = inputType;
    deleted: CustomTableField[] = [];
    private saved = '';
    editingRecord = false;
    isDeleteFieldAction = false;
    isCreateApiAction = false;
    destroyed$: Subject<void> = new Subject();

    constructor(
        private route: ActivatedRoute,
        private router: Router,
        private userDataService: UserDataService
    ) {}

    static getDefaultTable(): CustomTable {
        return {
            id: 0,
            date_created: '',
            date_updated: '',
            title: '',
            name: '',
            description: '',
            fields: []
        };
    }

    static getDefaultField(orderIndex = 0): CustomTableField {
        return {
            name: '',
            column_name: '',
            field_type: 'string',
            required: true,
            default_value: null,
            max_length: 255,
            order_index: orderIndex
        };
    }

    ngOnInit(): void {
        this.itemId = Number(this.route.snapshot.paramMap.get('id'));
        if (this.itemId) {
            this.getData();
        } else {
            this.addField();
        }
    }

    get isNewItem(): boolean {
        return !this.data.id;
    }

    getData(): void {
        this.loading = true;
        this.userDataService.getItem(this.itemId)
            .pipe(takeUntil(this.destroyed$))
            .subscribe({
                next: (res) => {
                    this.loadTable(res);
                    this.loading = false;
                },
                error: (err) => {
                    this.errors = this.normalizeErrors(err);
                    this.message = this.getErrorMessage(this.errors);
                    this.messageType = 'error';
                    this.loading = false;
                }
            });
    }

    addField(): void {
        this.data.fields = this.data.fields || [];
        this.data.fields.push(UserDataTableEditComponent.getDefaultField(this.data.fields.length));
    }

    private loadTable(table: CustomTable): void {
        this.data = table;
        this.data.fields ||= [];
        for (const field of this.data.fields) {
            if (field.field_type === 'json' && field.default_value != null) {
                field.default_value = JSON.stringify(field.default_value);
            }
        }
        this.deleted = [];
        this.saved = JSON.stringify(this.data);
    }

    get dirty(): boolean {
        return this.saved !== JSON.stringify(this.data);
    }

    hasType(type: string): boolean {
        return this.data.fields.some(field => field.field_type === type);
    }

    addCredentials(): void {
        if (this.data.fields.length === 1 && !this.data.fields[0].id &&
            !this.data.fields[0].name && !this.data.fields[0].column_name) {
            this.data.fields = [];
        }
        for (const type of ['login', 'password']) {
            if (!this.hasType(type)) {
                this.data.fields.push({
                    ...UserDataTableEditComponent.getDefaultField(this.data.fields.length),
                    name: this.fieldTypes.find(t => t.name === type).title,
                    column_name: type,
                    field_type: type,
                    required: this.isNewItem || type === 'login'
                });
            }
        }
    }

    changeType(field: CustomTableField, type: string): void {
        field.field_type = type;
        field.default_value = null;
        if (type === 'login') {
            field.required = true;
        }
    }

    moveField(index: number, step: number): void {
        const fields = this.data.fields;
        fields.splice(index + step, 0, ...fields.splice(index, 1));
        this.reorderFields();
    }

    deleteField(field: CustomTableField): void {
        if (field.id) {
            this.deleted.push(field);
        }
        this.data.fields = this.data.fields.filter(item => item !== field);
        this.reorderFields();
    }

    restoreField(field: CustomTableField): void {
        this.deleted = this.deleted.filter(item => item !== field);
        this.data.fields.splice(field.order_index, 0, field);
        this.reorderFields();
    }

    createApiItem(): void {
        if (!this.data.id || this.createApiLoading) {
            return;
        }
        this.isCreateApiAction = true;
    }

    createApiItemConfirmed(): void {
        if (!this.data.id || this.createApiLoading) {
            return;
        }
        this.isCreateApiAction = false;
        this.message = '';
        this.errors = {};
        this.createApiLoading = true;
        this.userDataService.createApiItem(this.data.id)
            .pipe(takeUntil(this.destroyed$))
            .subscribe({
                next: () => {
                    this.message = $localize`:@@UserDataApiCreated:API configurations created successfully.`;
                    this.messageType = 'success';
                    this.createApiLoading = false;
                },
                error: (err) => {
                    this.errors = this.normalizeErrors(err);
                    this.message = this.getErrorMessage(this.errors);
                    this.messageType = 'error';
                    this.createApiLoading = false;
                }
            });
    }

    saveData(confirmed = false): void {
        if (this.loading || this.editingRecord) {
            return;
        }
        if (this.deleted.length && !confirmed) {
            this.isDeleteFieldAction = true;
            return;
        }
        if (!this.data.title?.trim()) {
            this.errors = {title: [$localize`:@@UserDataTitleRequired:Title is required.`]};
            this.message = $localize `Please correct the errors.`;
            this.messageType = 'error';
            return;
        }

        this.message = '';
        this.errors = {};
        const isNewItem = this.isNewItem;
        let payload: Partial<CustomTable>;
        try {
            payload = this.createPayload();
        } catch (error) {
            this.message = error.message;
            this.messageType = 'error';
            return;
        }
        this.loading = true;
        this.submitted = true;
        const request$ = isNewItem
            ? this.userDataService.postItem(payload as CustomTable)
            : this.userDataService.patch(this.data.id, {
                ...payload, deleted_field_ids: this.deleted.map(field => field.id)
            });

        request$
            .pipe(takeUntil(this.destroyed$))
            .subscribe({
                next: (res) => {
                    this.loadTable(res);
                    this.itemId = res.id;
                    this.loading = false;
                    this.submitted = false;
                    this.message = $localize `Saved successfully.`;
                    this.messageType = 'success';
                    if (isNewItem) {
                        this.router.navigate(['user-data', 'edit', String(res.id)]);
                    } else {
                        this.userDataService.refreshLimits();
                    }
                },
                error: (err) => {
                    this.errors = this.normalizeErrors(err);
                    this.message = this.getErrorMessage(this.errors);
                    this.messageType = 'error';
                    this.loading = false;
                    this.submitted = false;
                }
            });
    }

    createPayload(): Partial<CustomTable> {
        const fields = (this.data.fields || [])
            .filter(field => field.id || field.name.trim() || field.column_name.trim())
            .map((field, index) => this.cleanField(field, index));
        return {
            title: this.data.title.trim(),
            name: this.data.name?.trim() || '',
            description: this.data.description || '',
            fields
        };
    }

    cleanField(field: CustomTableField, index: number = field.order_index): CustomTableField {
        if (!field.name.trim()) {
            throw new Error((index + 1) + ' — ' + $localize`:@@UserDataNameRequired:Field name is required.`);
        }
        const cleanField = Object.assign({}, field, {
            name: field.name.trim(),
            column_name: field.column_name.trim(),
            default_value: parseValue(field, field.default_value),
            order_index: index
        });
        if (!['string', 'login'].includes(cleanField.field_type)) {
            cleanField.max_length = null;
        }
        delete cleanField.table;
        return cleanField;
    }

    reorderFields(): void {
        (this.data.fields || []).forEach((field, index) => {
            field.order_index = index;
        });
    }

    deleteErrorMessages(name: string): void {
        if (this.errors[name]) {
            delete this.errors[name];
        }
    }

    private normalizeErrors(err: any): {[name: string]: string[]} {
        if (!err || typeof err !== 'object') {
            return {detail: [String(err || 'Error')]};
        }
        const errors: {[name: string]: string[]} = {};
        Object.keys(err).forEach((key) => {
            errors[key] = (Array.isArray(err[key]) ? err[key] : [err[key]]).flatMap((value, i) =>
                typeof value === 'object' && value
                    ? Object.entries(value).map(([label, text]) => (i + 1) + '. ' + label + ' — ' + text)
                    : [String(value)]
            );
        });
        return errors;
    }

    private getErrorMessage(errors: {[name: string]: string[]}): string {
        return Object.values(errors).flat().join(' ') || $localize `Please correct the errors.`;
    }

    ngOnDestroy(): void {
        this.destroyed$.next();
        this.destroyed$.complete();
    }
}
