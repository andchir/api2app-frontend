import '@angular/localize/init';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { NgxTippyModule } from 'ngx-tippy-wrapper';
import { AlertComponent } from '../../shared/alert/alert.component';
import { ConfirmComponent } from '../../shared/confirm/confirm.component';
import { of } from 'rxjs';
import { UserDataTableEditComponent } from './table-edit.component';
import { TableRecordsComponent } from './table-records.component';
import { TableBytesPipe, TableLimitsComponent } from '../limits.component';
import { UserDataService } from '../services/user-data.service';

describe('Custom tables', () => {
    const makeTable = () => ({
        ...UserDataTableEditComponent.getDefaultTable(),
        id: 1, title: 'Users',
        fields: ['login', 'password'].map((type, i) => ({
            ...UserDataTableEditComponent.getDefaultField(i),
            name: type, column_name: type, field_type: type, id: i + 1
        }))
    });

    it('shows table and file usage, including full and unlimited states', () => {
        const fixture = TestBed.createComponent(TableLimitsComponent);
        const page = fixture.nativeElement as HTMLElement;
        fixture.componentInstance.limits = {
            tables_used: 2, tables_limit: 2,
            files: {used_bytes: 256 * 1024 ** 2, limit_bytes: 1024 ** 3, max_file_bytes: 6 * 1024 ** 2}
        };
        fixture.detectChanges();
        expect(page.textContent).toContain('2 / 2');
        expect(page.textContent).toContain('Table limit reached');
        expect(page.textContent).toContain('256 MB / 1 GB');
        expect(page.textContent).toContain('768 MB');
        expect(page.textContent).toContain('6 MB');
        fixture.componentInstance.limits = {tables_used: 2, tables_limit: null, files: null};
        fixture.detectChanges();
        expect(page.textContent).toContain('Unlimited');
        expect(page.textContent).not.toContain('Table limit reached');
        expect(page.textContent).toContain('temporarily unavailable');
    });

    it('shows a dropdown and changes the type of both saved and new fields', async () => {
        const service = jasmine.createSpyObj<UserDataService>('service', ['getItem', 'records']);
        service.getItem.and.returnValue(of(makeTable()));
        service.records.and.returnValue(of({results: [], page: 1, total_pages: 1, count: 0}));
        await TestBed.configureTestingModule({
            imports: [CommonModule, FormsModule, TableLimitsComponent, TableBytesPipe, RouterModule.forRoot([]), NgxTippyModule],
            declarations: [UserDataTableEditComponent, TableRecordsComponent, AlertComponent, ConfirmComponent],
            providers: [
                {provide: UserDataService, useValue: service},
                {provide: ActivatedRoute, useValue: {snapshot: {paramMap: {get: () => '1'}}}}
            ]
        }).compileComponents();
        const fixture = TestBed.createComponent(UserDataTableEditComponent);
        fixture.detectChanges();
        const editor = fixture.componentInstance;
        editor.addField();
        fixture.detectChanges();
        await fixture.whenStable();
        const dropdowns = fixture.nativeElement.querySelectorAll('fieldset select') as NodeListOf<HTMLSelectElement>;
        for (const index of [0, 2]) {
            const select = dropdowns[index];
            expect(select.matches(':disabled')).toBeFalse();
            expect(select.options.length).toBe(11);
            expect(getComputedStyle(select).backgroundImage).not.toBe('none');
            select.value = 'integer';
            select.dispatchEvent(new Event('change'));
            fixture.detectChanges();
            expect(editor.data.fields[index].field_type).toBe('integer');
        }
    });

    it('saves stable ids, order and typed defaults in one patch', () => {
        const service = jasmine.createSpyObj<UserDataService>('service', ['getItem', 'patch', 'refreshLimits']);
        service.getItem.and.returnValue(of(makeTable()));
        service.patch.and.returnValue(of(makeTable()));
        const edit = new UserDataTableEditComponent(null, null, service);
        edit.getData();
        edit.moveField(1, -1);
        edit.addField();
        Object.assign(edit.data.fields[2], {name: 'Age', field_type: 'integer', default_value: '0'});
        edit.saveData();
        const payload = service.patch.calls.mostRecent().args[1];
        expect(payload.fields.map(f => f.id)).toEqual([2, 1, undefined]);
        expect(payload.fields.map(f => f.order_index)).toEqual([0, 1, 2]);
        expect(payload.fields[2].default_value).toBe(0);
    });

    it('requires confirmation and supports restoring a removed field', () => {
        const service = jasmine.createSpyObj<UserDataService>('service', ['getItem', 'patch', 'refreshLimits']);
        service.getItem.and.returnValue(of(makeTable()));
        service.patch.and.returnValue(of(makeTable()));
        const edit = new UserDataTableEditComponent(null, null, service);
        edit.getData();
        const field = edit.data.fields[0];
        edit.deleteField(field);
        edit.saveData();
        expect(service.patch).not.toHaveBeenCalled();
        edit.restoreField(field);
        expect(edit.dirty).toBeFalse();
        edit.deleteField(field);
        edit.saveData(true);
        expect(service.patch.calls.mostRecent().args[1].deleted_field_ids).toEqual([1]);
    });

    it('omits blank passwords when editing an existing account', () => {
        const service = jasmine.createSpyObj<UserDataService>('service', ['saveRecord', 'records']);
        service.saveRecord.and.returnValue(of({id: 5}));
        service.records.and.returnValue(of({results: [], page: 1, total_pages: 1, count: 0}));
        const records = new TableRecordsComponent(service);
        records.table = makeTable();
        records.ngOnInit();
        expect(records.columns.map(f => f.name)).toEqual(['login']);
        records.edit({id: 5, login: 'before'});
        records.draft['login'] = 'after';
        records.draft['password'] = '';
        records.save();
        expect(service.saveRecord).toHaveBeenCalledWith(1, 5, {login: 'after'}, {});
    });

    it('shows the chosen file, restores a cancelled replacement and removes an optional attachment', async () => {
        const service = jasmine.createSpyObj<UserDataService>('service', ['records', 'saveRecord']);
        service.records.and.returnValue(of({results: [], page: 1, total_pages: 1, count: 0}));
        service.saveRecord.and.returnValue(of({id: 5}));
        await TestBed.configureTestingModule({
            imports: [CommonModule, FormsModule, TableBytesPipe],
            declarations: [TableRecordsComponent, ConfirmComponent],
            providers: [{provide: UserDataService, useValue: service}]
        }).compileComponents();
        const fixture = TestBed.createComponent(TableRecordsComponent);
        const editor = fixture.componentInstance;
        editor.fileLimits = {used_bytes: 0, limit_bytes: 4096, max_file_bytes: 3072};
        editor.table = {...makeTable(), fields: [{
            ...UserDataTableEditComponent.getDefaultField(), name: 'Document', column_name: 'doc',
            field_type: 'file', required: false
        }]};
        fixture.detectChanges();
        editor.edit();
        fixture.detectChanges();
        const page = fixture.nativeElement as HTMLElement;
        const choose = () => {
            const input = page.querySelector<HTMLInputElement>('input[type=file]');
            const transfer = new DataTransfer();
            transfer.items.add(new File([new Uint8Array(2048)], 'invoice.pdf'));
            input.files = transfer.files;
            input.dispatchEvent(new Event('change'));
            fixture.detectChanges();
        };
        const clear = () => {
            page.querySelector<HTMLButtonElement>('button[aria-label="Remove File"]').click();
            fixture.detectChanges();
        };
        expect(page.textContent).toContain('Select File');
        expect(page.textContent).toContain('3 kB');
        expect(getComputedStyle(page.querySelector('input[type=file]')).opacity).toBe('0');
        choose();
        expect(page.textContent).toContain('invoice.pdf');
        expect(page.textContent).toContain('2 kB');
        clear();
        expect(page.textContent).toContain('Select File');
        choose();
        editor.save();
        expect(service.saveRecord.calls.mostRecent().args[3]['doc'].name).toBe('invoice.pdf');
        editor.edit({id: 5, doc: {name: 'old.pdf', size: 128}});
        fixture.detectChanges();
        choose();
        clear();
        expect(page.textContent).toContain('old.pdf');
        clear();
        editor.save();
        expect(service.saveRecord).toHaveBeenCalledWith(1, 5, {doc: null}, {});
    });

    it('renders password entry only in the form and keeps it masked', async () => {
        const service = jasmine.createSpyObj<UserDataService>('service', ['records']);
        service.records.and.returnValue(of({results: [{id: 1, login: 'test'}], page: 1, total_pages: 1, count: 1}));
        await TestBed.configureTestingModule({
            imports: [CommonModule, FormsModule, TableBytesPipe],
            declarations: [TableRecordsComponent, ConfirmComponent],
            providers: [{provide: UserDataService, useValue: service}]
        }).compileComponents();
        const fixture = TestBed.createComponent(TableRecordsComponent);
        fixture.componentInstance.table = makeTable();
        fixture.detectChanges();
        const page = fixture.nativeElement as HTMLElement;
        expect(page.querySelector('table').textContent).toContain('test');
        expect(page.querySelector('table').textContent).not.toContain('password');
        page.querySelector<HTMLButtonElement>('section button').click();
        fixture.detectChanges();
        expect(page.querySelector('input[type=password]')).toBeTruthy();
    });
});
