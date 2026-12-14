import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';

import { NgApexchartsModule } from 'ng-apexcharts';
import { DragulaModule } from 'ng2-dragula';
import {NgxTippyModule} from 'ngx-tippy-wrapper';

import { authInterceptorProviders } from '../helpers/auth.interceptor';
import { SharedModule } from '../shared.module';
import { AppsRoutingModule } from './apps-routing.module';
import { ListAppsComponent } from './list/list.component';
import { ApplicationsListSharedComponent } from './list/shared/shared.component';
import { ApplicationsListPersonalComponent } from './list/personal/personal.component';
import { ApplicationCreateComponent } from './app-create/app-create.component';
import { AppBlockElementComponent } from './components/app-block-element/app-block-element.component';
import { ApplicationSharedComponent } from './app-shared/app-shared.component';
import { ApplicationEmbeddedComponent } from './app-shared/app-embedded.component';
import { AutoScrollOnValueDirective } from '../shared/directives/auto-scroll-on-value.directive';
import { AppActionComponent } from './components/app-action/app-action.component';

import { ApplicationService } from '../services/application.service';
import { ApiService } from '../services/api.service';
import { ModalService } from '../services/modal.service';
import { ElementInputTextComponent } from './components/elements/element-input-text/element-input-text.component';
import { ApplicationImportComponent } from './app-import/app-import.component';
import { RenameComponent } from '../shared/rename/rename.component';
import { TableElementComponent } from './components/elements/table-element/table-element.component';
import { SelectImageComponent } from './components/elements/select-image/select-image.component';
import { ProgressElementComponent } from './components/elements/progress-element/progress-element.component';
import { ElementImageComponent } from './components/elements/element-image/element-image.component';
import { ImageComparisonComponent } from './components/elements/image-comparison/image-comparison.component';
import { ElementIframeComponent } from './components/elements/element-iframe/element-iframe.component';
import { AudioPlayerComponent } from './components/elements/audio-player/audio-player.component';
import { MessagesElementComponent } from './components/elements/messages-element/messages-element.component';
import { InputDateElementComponent } from './components/elements/input-date-element/input-date-element.component';
import { RatingElementComponent } from './components/elements/rating-element/rating-element.component';
import { InputSliderElementComponent } from './components/elements/input-slider-element/input-slider-element.component';
import { InputTagsElementComponent } from './components/elements/input-tags-element/input-tags-element.component';
import { ButtonElementComponent } from './components/elements/button-element/button-element.component';
import { VibePublicViewComponent } from './vibe-app/vibe-public-view.component';
import { VibeAppEditorComponent } from './vibe-app/vibe-app-editor.component';
import { VibeAppFrameComponent } from './vibe-app/vibe-app-frame.component';
import { AppEditorToolbarComponent } from './components/app-editor-toolbar.component';
import { AppEditorSettingsComponent } from './components/app-editor-settings.component';
import { AppViewBackComponent } from './components/app-view-back.component';

@NgModule({
    declarations: [
        ListAppsComponent,
        ApplicationsListSharedComponent,
        ApplicationsListPersonalComponent,
        ApplicationCreateComponent,
        ApplicationSharedComponent,
        ApplicationEmbeddedComponent,
        AutoScrollOnValueDirective,
        AppBlockElementComponent,
        AppActionComponent,
        ApplicationImportComponent,

        ElementInputTextComponent,
        RenameComponent
    ],
    imports: [
        CommonModule,
        AppsRoutingModule,
        SharedModule,
        NgApexchartsModule,
        TableElementComponent,
        SelectImageComponent,
        ProgressElementComponent,
        ElementImageComponent,
        DragulaModule.forRoot(),
        ImageComparisonComponent,
        ElementIframeComponent,
        AudioPlayerComponent,
        MessagesElementComponent,
        InputDateElementComponent,
        RatingElementComponent,
        InputSliderElementComponent,
        InputTagsElementComponent,
        ButtonElementComponent,
        VibeAppEditorComponent,
        VibeAppFrameComponent,
        VibePublicViewComponent,
        AppEditorToolbarComponent,
        AppEditorSettingsComponent,
        AppViewBackComponent,
        NgxTippyModule
    ],
    exports: [
        ApplicationSharedComponent
    ],
    providers: [authInterceptorProviders, ApplicationService, ApiService, ModalService]
})
export class AppsModule {
}
