import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';

import { NgxTippyModule } from 'ngx-tippy-wrapper';

import { authInterceptorProviders } from '../helpers/auth.interceptor';
import { SharedModule } from '../shared.module';
import { UserDataRoutingModule } from './user-data-routing.module';
import { TableLimitsComponent, TableBytesPipe } from './limits.component';
import { UserDataListComponent } from './list/list.component';
import { UserDataService } from './services/user-data.service';
import { UserDataTableEditComponent } from './table-edit/table-edit.component';
import { TableRecordsComponent } from './table-edit/table-records.component';

@NgModule({
    declarations: [
        UserDataListComponent,
        TableRecordsComponent,
        UserDataTableEditComponent
    ],
    imports: [
        CommonModule,
        TableLimitsComponent,
        TableBytesPipe,
        UserDataRoutingModule,
        SharedModule,
        NgxTippyModule
    ],
    exports: [
    ],
    providers: [authInterceptorProviders, UserDataService]
})
export class UserDataModule {
}
