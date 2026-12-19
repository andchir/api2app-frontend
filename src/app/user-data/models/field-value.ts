import { CustomTableField } from './custom-table-field.interface';

export function inputType(type: string): string {
    switch (type) {
        case 'integer':
        case 'float': return 'number';
        case 'datetime': return 'datetime-local';
        case 'date':
        case 'password': return type;
        default: return 'text';
    }
}

export function parseValue(field: CustomTableField, value: any): any {
    if (value === '' || value == null) {
        return null;
    }
    if (field.field_type === 'json') {
        try {
            return JSON.parse(value);
        } catch {
            throw new Error(field.name + ' — ' + $localize`:@@UserDataInvalidJson:Invalid JSON`);
        }
    }
    if (['integer', 'float'].includes(field.field_type)) {
        const number = Number(value);
        if (!Number.isFinite(number) || (field.field_type === 'integer' && !Number.isSafeInteger(number))) {
            throw new Error(field.name + ' — ' + $localize`:@@UserDataInvalidNumber:Invalid number`);
        }
        return number;
    }
    return value;
}
