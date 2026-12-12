import {
    ChangeDetectionStrategy,
    ChangeDetectorRef,
    Component,
    ElementRef,
    HostListener,
    Input,
    OnDestroy,
    OnInit, QueryList, ViewChild, ViewChildren, ViewContainerRef
} from '@angular/core';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, Params, Router, UrlTree } from '@angular/router';
import { HttpResponse } from '@angular/common/http';
import { DomSanitizer } from '@angular/platform-browser';

import { firstValueFrom, Subject, Subscription, filter, finalize, map, race, take, takeUntil, iif } from 'rxjs';
import moment from 'moment';
moment.locale('ru');
import { SseErrorEvent } from 'ngx-sse-client';

import { ApplicationService } from '../../services/application.service';
import { AppErrors, ApplicationItem, ApplicationShareData } from '../models/application-item.interface';
import {AppBlock, AppBlockElement, AppBlockElementType} from '../models/app-block.interface';
import { ApiService } from '../../services/api.service';
import { ApiItem } from '../../apis/models/api-item.interface';
import { ModalService } from '../../services/modal.service';
import { TokenStorageService } from '../../services/token-storage.service';
import { RouterEventsService } from '../../services/router-events.service';
import { VkBridgeService } from '../../services/vk-bridge.service';
import { VkAppOptions } from '../models/vk-app-options.interface';
import { environment } from '../../../environments/environment';
import { ConfirmComponent } from '../../shared/confirm/confirm.component';
import { AppAdultValidationComponent } from '../components/app-adult-validation/app-adult-validation.component';
import { AuthService } from '../../services/auth.service';
import { ModalTopUpBalanceComponent } from '../modal-topup-balance/modal-topup-balance.component';
import { WebsocketService } from '../../services/websocket.service';
import { AppBlockElementComponent } from '../components/app-block-element/app-block-element.component';
import { MapFieldsByBlock } from '../models/element-options';
import { pauseActiveAudioPlayer } from '../components/elements/audio-player/active-audio-player';
import { AppPriceService } from './app-price.service';

const APP_NAME = environment.appName;
declare const vkBridge: any;

@Component({
    selector: 'app-item-shared',
    templateUrl: './app-shared.component.html',
    providers: [VkBridgeService, AppPriceService],
    changeDetection: ChangeDetectionStrategy.OnPush,
    standalone: false
})
export class ApplicationSharedComponent implements OnInit, OnDestroy {

    @ViewChild('dynamic', { read: ViewContainerRef }) protected viewRef: ViewContainerRef;
    @ViewChild('tabContent') private tabContent?: ElementRef<HTMLElement>;
    @ViewChildren(AppBlockElementComponent) protected blockElements: QueryList<AppBlockElementComponent>;

    @Input('itemUuid') itemUuid: string;
    @Input('showHeader') showHeader: boolean = true;
    @Input('needBackButton') needBackButton: boolean|null = null;
    backUrl?: UrlTree;
    @Input('noBorder') noBorder: boolean = false;
    errors: AppErrors = {};
    message: string = '';
    messageType: 'error'|'success' = 'error';
    isLoggedIn: boolean = false;
    isShared: boolean = true;
    isOwner: boolean = false;
    progressUpdating: boolean = false;
    loading: boolean = false;
    loadingShareLink: boolean = false;
    shareLinkModalActive: boolean = false;
    shareLinkData: ApplicationShareData|null = null;
    shareLinkError: string = '';
    shareLinkCopied: boolean = false;
    submitted: boolean = false;
    previewMode: boolean = true;
    maintenanceModalActive: boolean = false;
    vibeReady = false;
    windowScrolled: boolean = false;
    scrollButtonsHidden: boolean = false;
    private scrolledUpAfterButtonsHidden: boolean = false;
    private lastScrollPosition: number = 0;
    timerAutoStart: any;
    appsAutoStarted: string[] = [];
    appsAutoStartPending: string[] = [];
    userBalance: number = 0;
    userBalanceUpdating: boolean = false;

    readonly fieldsHiddenByDefault: AppBlockElementType[] = ['text', 'text-header', 'progress', 'input-select-image', 'image', 'video', 'audio'];
    readonly fieldsInputClearAlways: AppBlockElementType[] = ['input-file', 'image'];
    readonly fieldsBooleanOrNumber: AppBlockElementType[] = ['input-switch', 'input-number', 'input-slider', 'status', 'input-rating'];
    readonly fieldsMedia: AppBlockElementType[] = ['image', 'audio', 'video'];
    readonly fieldsUsePrefixSuffixOnInput: AppBlockElementType[] = ['text-header', 'text', 'image', 'audio', 'video', 'iframe'];

    apiItems: {input: ApiItem[], output: ApiItem[]} = {input: [], output: []};
    apiUuidsList: {input: string[], output: string[]} = {input: [], output: []};
    appElements: {
        input: {[uuid: string]: AppBlockElement[]},
        output: {[uuid: string]: AppBlockElement[]},
        buttons: {[uuid: string]:AppBlockElement[]}
    } = {input: {}, output: {}, buttons: {}};

    data: ApplicationItem = ApplicationService.getDefault();
    readonly pricePerUse$ = this.appPriceService.pricePerUse$;
    tabIndex: number = 0;
    destroyed$: Subject<void> = new Subject();
    private wsAppSubmitSubscription?: Subscription;
    private pageScrollLockState?: {x: number, y: number, overflow: string};
    private visibilityChangeHandler?: () => void;

    // VK mini-app data
    // https://dev.vk.com/ru/bridge/VKWebAppGetLaunchParams
    isVkApp: boolean = false;
    vkAppOptions: VkAppOptions = {};

    constructor(
        protected cdr: ChangeDetectorRef,
        protected titleService: Title,
        protected sanitizer: DomSanitizer,
        protected route: ActivatedRoute,
        protected router: Router,
        protected tokenStorageService: TokenStorageService,
        protected dataService: ApplicationService,
        protected apiService: ApiService,
        protected modalService: ModalService,
        protected routerEventsService: RouterEventsService,
        protected vkBridgeService: VkBridgeService,
        protected authService: AuthService,
        protected websocketService: WebsocketService,
        protected appPriceService: AppPriceService
    ) {}

    get pricePerUse(): number {
        return this.appPriceService.pricePerUse;
    }

    private get privatePreview(): boolean {
        return this.route.snapshot.data['privatePreview'] === true;
    }

    get appEditUrl(): string {
        const baseUrl = `${window.location.protocol}//${window.location.host}`;
        return environment.production && this.data.language
            ? `${baseUrl}/${this.data.language}/apps/edit/${this.data.id}`
            : `${baseUrl}/apps/edit/${this.data.id}`;
    }

    ngOnInit(): void {
        this.data.blocks = [];
        this.isShared = !this.privatePreview;
        this.isLoggedIn = !!this.tokenStorageService.getToken();
        this.authService.userSubject
            .pipe(takeUntil(this.destroyed$))
            .subscribe((user) => {
                const userId = user ? parseInt(user.url.split('/').pop()) : 0;
                this.isOwner = !!user && (this.privatePreview ? !!this.data.id : this.data.user_id === userId);
                this.isLoggedIn = !!user;
                this.cdr.markForCheck();
            });
        if (!this.itemUuid) {
            this.itemUuid = this.route.snapshot.paramMap.get(this.privatePreview ? 'id' : 'uuid');
        }
        this.backUrl = this.routerEventsService.getPreviousNavigationUrl();
        this.needBackButton ??= !!this.backUrl;
        if (this.itemUuid) {
            this.getData();
        }
        this.route.queryParams
            .pipe(takeUntil(this.destroyed$))
            .subscribe((params: Params) => {
                if (!params['tab']) {
                    return;
                }
                this.tabIndex = parseInt(params['tab']) - 1;
                this.checkExistenceTab();
                this.cdr.detectChanges();
            });
    }

    @HostListener('window:scroll', [])
    onWindowScroll() {
        const currentScroll = document.documentElement.scrollTop || document.body.scrollTop;
        this.windowScrolled = currentScroll > 100;

        if (this.scrollButtonsHidden) {
            if (currentScroll < this.lastScrollPosition) {
                this.scrolledUpAfterButtonsHidden = true;
            } else if (currentScroll > this.lastScrollPosition && this.scrolledUpAfterButtonsHidden) {
                this.scrollButtonsHidden = false;
                this.scrolledUpAfterButtonsHidden = false;
            }
        }

        this.lastScrollPosition = currentScroll;
    }

    scrollToTop() {
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    hideScrollButtons(): void {
        this.scrollButtonsHidden = true;
        this.scrolledUpAfterButtonsHidden = false;
        this.lastScrollPosition = document.documentElement.scrollTop || document.body.scrollTop;
    }

    getData(): void {
        this.errors[this.itemUuid] = {};
        this.loading = true;
        const request$ = this.privatePreview
            ? this.dataService.getItem(Number(this.itemUuid))
            : this.dataService.getItemByUuidShared(this.itemUuid);
        request$
            .pipe(takeUntil(this.destroyed$))
            .subscribe({
                next: (res) => {
                    this.data = res;
                    this.appPriceService.setBasePrice(this.data.pricePerUse);
                    this.data.blocks.forEach((block, blockIndex) => {
                        if (typeof block.options.showLoading === 'undefined') {
                            block.options.showLoading = true;
                        }
                    });
                    this.titleService.setTitle(`${this.data.name} - ${APP_NAME}`);
                    this.loading = false;
                    if (this.privatePreview && this.data.appType === 'vibe_coding') {
                        this.vibeReady = true;
                    } else if (this.data.maintenance) {
                        this.maintenanceModalToggle();
                    } else if (this.data.appType === 'vibe_coding') {
                        void this.initializeVibeView();
                    } else {
                        this.appInit();
                    }
                    this.subscriptionsElementsSync();
                    this.cdr.detectChanges();
                },
                error: (err) => {
                    this.data.name = $localize `Page not found`;
                    this.errors[this.itemUuid] = err;
                    this.loading = false;
                    this.cdr.markForCheck();
                }
            });
    }

    appInit(): void {
        if (typeof vkBridge !== 'undefined' && window['isVKApp']) {
            this.isVkApp = true;
            this.vkAppInit().then(() => this.createAppOptions());
        } else {
            this.createAppOptions();
        }
    }

    protected async initializeVibeView(): Promise<void> {
        if (typeof vkBridge !== 'undefined' && window['isVKApp']) {
            this.isVkApp = true;
            await this.vkAppInit();
        }
        if (!this.data.adultsOnly) {
            this.vibeReady = true;
            this.cdr.markForCheck();
            return;
        }
        ApplicationService.getUserData(this.data.uuid, 'ageRestricted').then(value => {
            if (value === false) {
                this.vibeReady = true;
                this.cdr.markForCheck();
            } else {
                this.adultAppRestrict();
            }
        }).catch(() => this.adultAppRestrict());
    }

    createAppOptions(): void {
        this.checkExistenceTab();
        const currentUser = this.tokenStorageService.getUser();
        const currentUserId = currentUser ? parseInt(currentUser.url.split('/').pop()) : 0;
        this.isOwner = this.privatePreview || this.data.user_id === currentUserId;

        if (this.data.adultsOnly) {
            ApplicationService.getUserData(this.data.uuid, 'ageRestricted')
                .then((value) => {
                    if (value === null || value) {
                        this.adultAppRestrict();
                    }
                });
        }

        if (!this.data) {
            return;
        }
        const queryParamsElements = [];
        const promises = [];
        this.data.blocks.forEach((block, blockIndex) => {
            if (typeof block.tabIndex === 'undefined') {
                block.tabIndex = 0;
            }
            block.elements.forEach((element) => {
                element.blockIndex = blockIndex;
                if (element.type === 'status' && window['isVKApp'] && element.statusCompletedTextForVK) {
                    element.statusCompletedText = element.statusCompletedTextForVK;
                }
                if (element.options?.inputApiUuid) {
                    const isButton = element.type === 'button';
                    const isMessages = element.type === 'messages';
                    if (isButton || isMessages) {
                        if (!this.appElements.buttons[element.options.inputApiUuid]) {
                            this.appElements.buttons[element.options.inputApiUuid] = [];
                        }
                        this.appElements.buttons[element.options.inputApiUuid].push(element);
                    }
                    if (!isButton) {
                        if (!this.appElements.input[element.options.inputApiUuid]) {
                            this.appElements.input[element.options.inputApiUuid] = [];
                        }
                        this.appElements.input[element.options.inputApiUuid].push(element);
                    }
                }
                this.getOutputMappings(element).forEach(({apiUuid}) => {
                    if (!this.appElements.output[apiUuid]) {
                        this.appElements.output[apiUuid] = [];
                    }
                    this.appElements.output[apiUuid].push(element);
                });
                if (element.options?.inputApiUuid && !this.apiUuidsList.input.includes(element.options.inputApiUuid)) {
                    this.apiUuidsList.input.push(element.options.inputApiUuid);
                }
                this.getOutputMappings(element).forEach(({apiUuid}) => {
                    if (!this.apiUuidsList.output.includes(apiUuid)) {
                        this.apiUuidsList.output.push(apiUuid);
                    }
                });
                if (element.type === 'input-select') {
                    element.value = element.value || null;
                }
                if (element.options.queryParameterName) {
                    queryParamsElements.push(element);
                }
                this.elementHiddenStateUpdate(element, block);
                promises.push(ApplicationService.applyUserDataValue(this.data.uuid, element));
                promises.push(ApplicationService.applyLocalStoredValue(this.data.uuid, element));
            });
        });

        // API auto start
        if (!this.data.maintenance) {
            Promise.all(promises).then(() => {
                this.getApiList('input').then((items) => {
                    this.apiItems['input'] = items;
                    this.updatePricePerUse();
                    this.cdr.markForCheck();
                });
                this.getApiList('output').then((items) => {
                    this.apiItems['output'] = items;
                    this.updatePricePerUse();
                    Object.keys(this.appElements.output).forEach((uuid) => {
                        const currentElement = this.appElements.output[uuid].length > 0
                            ? this.appElements.output[uuid][0]
                            : null;
                        if (!currentElement
                            || (!this.fieldsHiddenByDefault.includes(currentElement.type) && currentElement.hidden)) {
                            return;
                        }
                        const buttonElement = this.appElements.buttons[uuid]
                            && this.appElements.buttons[uuid].length > 0
                            // && !this.appElements.buttons[uuid][0].hidden
                                ? this.appElements.buttons[uuid][0]
                                : null;
                        const ignoreButton = buttonElement && buttonElement.allowAutoSubmit;
                        if (!buttonElement || ignoreButton) {
                            this.appAutoStart(uuid, 'output', currentElement);
                        }
                    });
                    this.cdr.detectChanges();
                });

                // Get values from query string
                queryParamsElements.forEach((element) => {
                    this.fillDataFromQueryString(element);
                });
            });
        }

        // Get user balance
        if (this.data.paymentEnabled) {
            this.updateUserBalance();
        }

        if (!this.visibilityChangeHandler) {
            this.visibilityChangeHandler = () => {
                if (document.hidden) {
                    pauseActiveAudioPlayer();
                }
            };
            document.addEventListener('visibilitychange', this.visibilityChangeHandler);
        }
    }

    checkExistenceTab(): void {
        if (!this.data || this.loading) {
            return;
        }
        if (!this.data.tabs) {
            this.data.tabs = [];
        }
        if (this.tabIndex > this.data.tabs.length - 1) {
            const tabBlocks = this.data.blocks.filter(block => {
                return block.tabIndex === this.tabIndex;
            });
            if (tabBlocks.length === 0) {
                this.switchTab(0);
                return;
            }
        }
    }

    fillDataFromQueryString(element: AppBlockElement): void {
        if (!element.options?.queryParameterName) {
            return;
        }
        const paramName = String(element.options.queryParameterName);
        let value = this.route.snapshot.queryParamMap.get(paramName);
        if (value === null) {
            value = this.getQueryParamFromLocationHash(paramName);
        }
        if (value === null) {
            return;
        }
        value = value.trim().slice(0, 2000);
        if (!value || (element.type === 'iframe' && !/^https?:\/\//i.test(value))) {
            return;
        }
        element.value = value;
        this.onElementValueChanged(element, true, false, 'browserQueryString');
    }

    private getQueryParamFromLocationHash(paramName: string): string | null {
        if (typeof window === 'undefined') {
            return null;
        }
        const hash = window.location.hash;
        if (!hash || hash.length < 2) {
            return null;
        }
        const withoutHash = hash.slice(1);
        const qIndex = withoutHash.indexOf('?');
        let queryPart: string;
        if (qIndex >= 0) {
            queryPart = withoutHash.slice(qIndex + 1);
        } else if (withoutHash.includes('=')) {
            queryPart = withoutHash;
        } else {
            return null;
        }
        if (!queryPart) {
            return null;
        }
        try {
            return new URLSearchParams(queryPart).get(paramName);
        } catch {
            return null;
        }
    }

    elementHiddenStateUpdate(element: AppBlockElement, block?: AppBlock): void {
        if ((!window['isVKApp'] && element.showOnlyInVK) && this.previewMode) {
            element.hidden = true;
            return;
        }
        if ((this.fieldsHiddenByDefault.includes(element.type) || element.hiddenByDefault)
            && (!element.value && (!['status'].includes(element.type) || element.value === null))
            && !element.hiddenByField
            && !element.valueObj
            && !element.valueArr
            && this.previewMode) {
                element.hidden = true;
                return;
        }
        let isHidden = false;
        if (element.hiddenByField && this.previewMode) {
            if (!block) {
                block = this.findBlock(element);
            }
            const hiddenByField = element.hiddenByField.includes('==')
                ? element.hiddenByField.split('==')
                : (element.hiddenByField.includes('!=') ? element.hiddenByField.split('!=') : [element.hiddenByField]);
            const isOpposite = element.hiddenByField.includes('!=');
            const targetElement = this.findBlockElementByName(hiddenByField[0]);
            if (targetElement) {
                const targetValue = !['input-switch'].includes(targetElement.type) || targetElement.enabled
                    ? targetElement.value
                    : '';
                if (hiddenByField.length > 1) {
                    if (['input-switch'].includes(targetElement.type) && !targetValue) {
                        isHidden = isOpposite ? targetElement.enabled : !targetElement.enabled;
                    } else {
                        isHidden = isOpposite
                            ? targetValue === hiddenByField[1]
                            : targetValue !== hiddenByField[1];
                    }
                } else if (['input-switch'].includes(targetElement.type)) {
                    isHidden = !targetElement.enabled;
                } else if (['image', 'video', 'audio'].includes(targetElement.type)) {
                    isHidden = !targetValue;
                }
            }
        }
        element.hidden = isHidden;
        // console.log('elementHiddenStateUpdate', element.type, element.value, element.hidden);
    }

    switchTab(tabIndex: number): void {
        if (this.tabIndex === tabIndex) {
            return;
        }
        const queryParams: Params = {
            tab: tabIndex + 1
        };
        void this.router.navigate(
            [],
            {
                relativeTo: this.route,
                queryParams,
                queryParamsHandling: 'merge',
                preserveFragment: true
            }
        ).then((navigated) => {
            if (navigated && window.matchMedia('(max-width: 767px)').matches) {
                requestAnimationFrame(() => {
                    this.tabContent?.nativeElement.scrollIntoView({
                        behavior: 'smooth',
                        block: 'start'
                    });
                });
            }
        });
    }

    appAutoStart(apiUuid: string, actionType: 'input'|'output' = 'output', currentElement: AppBlockElement): void {
        if (currentElement.hidden && !this.fieldsHiddenByDefault.includes(currentElement.type)) {
            return;
        }
        if (!this.appsAutoStarted.includes(apiUuid)) {
            this.appsAutoStarted.push(apiUuid);
        }
        this.appSubmit(this.data.uuid, apiUuid, actionType, currentElement, true);
    }

    getApiList(actionType: 'input'|'output' = 'output'): Promise<any> {
        const promises = [];
        this.apiUuidsList[actionType].forEach((uuid) => {
            const apiItem = (actionType === 'input' ? this.apiItems['output'] : this.apiItems['input'])
                .find((item) => {
                    return item.uuid === uuid;
                });
            if (apiItem) {
                promises.push(Promise.resolve(apiItem));
            } else if (!this.isShared && this.isLoggedIn) {
                promises.push(firstValueFrom(this.apiService.getItemByUuid(uuid)));
            } else {
                promises.push(firstValueFrom(this.apiService.getItemByUuidShared(uuid)));
            }
        });
        return Promise.all(promises);
    }

    appSubmit(appUuid: string, apiUuid: string, actionType: 'input' | 'output', currentElement: AppBlockElement,
              isAutoStart = false, confirmed: boolean = false, updateUserBalanceAfterResponse: boolean = true): void {
        if (!apiUuid || !this.previewMode) {
            return;
        }
        this.loading = true;
        this.submitted = true;
        this.cdr.detectChanges();
        const showMessages = !isAutoStart;

        if (this.apiItems[actionType].length === 0 && this.apiUuidsList[actionType].length > 0) {
            this.getApiList(actionType).then((items) => {
                this.apiItems[actionType] = items;
                this.appSubmit(appUuid, apiUuid, actionType, currentElement, isAutoStart, confirmed,
                    updateUserBalanceAfterResponse);
            });
            return;
        }

        const elements = this.findElements(apiUuid, 'input', currentElement, true);
        const blocks = this.findBlocksByElements(elements);

        /*
        const input_file = elements.find((elem) => {
            return ['input-file'].includes(elem.type) || (elem.type === 'image' && elem.useCropper);
        });
        if (this.isVkApp && input_file && this.vkAppOptions.userId && !this.vkAppOptions.userFileUploadUrl) {
            this.vkGetFileUploadUrl(() => {
                this.appSubmit(appUuid, apiUuid, 'input', currentElement, isAutoStart);
            });
            return;
        }*/

        if (!this.getIsValid(apiUuid, actionType, elements, showMessages, currentElement.blockIndex)) {
            // console.log('VALID - false', apiUuid, actionType, currentElement, elements, 'isAutoStart:', isAutoStart, 'showMessages:', showMessages);
            if (currentElement?.type === 'messages') {
                this.blockElements?.find(b => b.options?.name === currentElement.name)?.undoLastOutgoing();
            }
            const blockMessageValidation = blocks.length > 0 && typeof blocks[0].options.messageValidation === 'string'
                ? blocks[0].options.messageValidation
                : $localize `Please correct errors in filling out the form.`;
            if (this.appsAutoStarted.includes(apiUuid)) {
                this.removeAutoStart(apiUuid);
            } else if (showMessages) {
                this.message = blockMessageValidation;
                this.messageType = 'error';
            }
            this.cdr.detectChanges();
            return;
        }

        if (currentElement?.type === 'button' && currentElement.confirmationText && !confirmed) {
            const initialData = {
                message: currentElement.confirmationText,
                isActive: true
            };
            this.modalService.showDynamicComponent(this.viewRef, ConfirmComponent, initialData)
                .pipe(take(1))
                .subscribe({
                    next: (reason) => {
                        if (reason === 'confirmed') {
                            this.appSubmit(appUuid, apiUuid, actionType, currentElement, isAutoStart, true,
                                updateUserBalanceAfterResponse);
                        }
                    }
                });
            return;
        }

        const currentApi = this.apiItems[actionType].find((apiItem) => {
            return apiItem.uuid === apiUuid;
        });
        if (!currentApi) {
            this.loading = false;
            this.submitted = false;
            return;
        }
        if (currentElement?.type !== 'input-pagination') {
            this.clearPagination(apiUuid);
        }
        const apiItem = this.prepareApiItem(currentApi, 'input', elements, currentElement.blockIndex);

        // Keep the current result visible while polling an existing task.
        // Clearing it here hides progress and resets its task lifecycle before the response.
        if (currentElement.type !== 'progress') {
            const elementsOutput = this.findElements(apiUuid, 'output', currentElement);
            const blocksOutput = this.findBlocksByElements(elementsOutput);
            this.clearBlocksValues(blocksOutput);
        }

        const requestUrl = (apiItem.requestUrl || '').trim();
        if (this.isWebSocketRequestUrl(requestUrl)) {
            this.appSubmitWebSocketRequest(appUuid, apiUuid, apiItem, currentApi, currentElement, blocks, showMessages,
                isAutoStart, updateUserBalanceAfterResponse);
            return;
        }

        if (currentApi.useLocalStorage) {
            this.handleLocalStorageSubmit(currentApi, apiItem, currentElement, blocks, showMessages, isAutoStart,
                appUuid, apiUuid, updateUserBalanceAfterResponse);
            return;
        }

        if (!isAutoStart) {
            this.stateLoadingUpdate(blocks, true, false);
        }
        let chunkIndex = 0;
        const outputElements = this.findElements(apiUuid, 'output', currentElement);

        let isSseStream = false;
        let sseFinalized = false;

        const finalizeSseResponse = () => {
            if (sseFinalized) return;
            sseFinalized = true;
            outputElements.forEach((element) => {
                if (element.suffixText) {
                    element.value += element.suffixText;
                }
            });
            this.afterResponseCreated(blocks, updateUserBalanceAfterResponse);
            this.stateLoadingUpdate(blocks, false, showMessages && this.appsAutoStarted.length === 0);
        };

        this.apiService.apiRequest(appUuid, apiItem, false, this.vkAppOptions)
            .pipe(takeUntil(this.destroyed$))
            .subscribe({
                next: (res) => {
                    if (res instanceof MessageEvent) {
                        isSseStream = true;
                        if (res.type === 'error') {
                            const event = res as unknown as SseErrorEvent;
                            console.log(`ERROR: ${event.message}, STATUS: ${event.status}, STATUS TEXT: ${event.statusText}`);
                            this.message = this.localizeServerMessages(event.message);
                            this.messageType = 'error';
                            this.afterResponseCreated(blocks, updateUserBalanceAfterResponse);
                        } else {
                            const content = (res as MessageEvent).data;
                            if (content !== '[DONE]') {
                                if (chunkIndex === 0) {
                                    this.stateLoadingUpdate(blocks, false, false);
                                }
                                const dataObj = JSON.parse(content);
                                this.createAppChunkResponse(dataObj, outputElements, apiUuid, chunkIndex);
                                chunkIndex++;
                            } else {
                                finalizeSseResponse();
                            }
                        }
                    } else if(res instanceof HttpResponse) {
                        if (this.appsAutoStarted.includes(apiUuid)) {
                            this.afterAutoStarted(apiUuid);
                        }

                        this.loading = false;
                        this.submitted = false;

                        this.stateLoadingUpdate(blocks, false, showMessages && this.appsAutoStarted.length === 0 && !this.progressUpdating);
                        this.createAppResponse(currentApi, res, currentElement, isAutoStart, updateUserBalanceAfterResponse);

                        this.progressUpdating = false;
                    }
                },
                error: (err) => {
                    // console.log('ERROR', err?.error);
                    this.loading = false;
                    this.submitted = false;
                    this.progressUpdating = false;
                    if (err?.error instanceof Blob) {
                        this.createErrorMessage(currentApi, err.error);
                    } else {
                        const errorData = err?.error !== undefined ? err.error : err;
                        const errorMessage = this.getErrorMessageFromObject(errorData);
                        this.messageType = 'error';
                        this.message = this.localizeServerMessages(errorMessage || 'Error.');
                    }
                    this.onError(apiUuid);
                    this.stateLoadingUpdate(blocks, false, false);
                },
                complete: () => {
                    // Finalize SSE stream when the connection is closed by the server
                    if (isSseStream) {
                        finalizeSseResponse();
                    }
                }
            });
    }

    private isWebSocketRequestUrl(url: string): boolean {
        const u = url.toLowerCase();
        return u.startsWith('ws://') || u.startsWith('wss://');
    }

    // --- Local Storage API methods ---

    private handleLocalStorageSubmit(
        currentApi: ApiItem,
        apiItem: ApiItem,
        currentElement: AppBlockElement,
        blocks: AppBlock[],
        showMessages: boolean,
        isAutoStart: boolean,
        appUuid: string,
        apiUuid: string,
        updateUserBalanceAfterResponse: boolean = true
    ): void {
        const requestMethod = ApiService.getApiRequestMethod(apiItem);
        let responseData: any;

        if (['POST', 'PUT', 'PATCH'].includes(requestMethod)) {
            const postData = this.getLocalStoragePostData(apiItem);
            responseData = this.updateLocalStorageApiData(appUuid, postData, currentApi.responseBody);
        } else {
            responseData = this.getLocalStorageApiData(appUuid, currentApi.responseBody);
        }

        if (this.appsAutoStarted.includes(apiUuid)) {
            this.afterAutoStarted(apiUuid);
        }

        this.loading = false;
        this.submitted = false;

        if (responseData) {
            this.stateLoadingUpdate(blocks, false, showMessages && this.appsAutoStarted.length === 0);
            this.applyParsedApiResponseToApp(currentApi, responseData, currentElement, isAutoStart, updateUserBalanceAfterResponse);
        } else {
            this.stateLoadingUpdate(blocks, false, false);
        }
        this.cdr.detectChanges();
    }

    private getLocalStorageApiData(appUuid: string, responseBody: string): any {
        const key = `app_local_${appUuid}`;
        const stored = window.localStorage.getItem(key);
        if (stored) {
            try {
                return JSON.parse(stored);
            } catch (e) {
                return null;
            }
        }
        if (responseBody) {
            try {
                const data = JSON.parse(responseBody);
                this.setLocalStorageApiData(appUuid, data);
                return data;
            } catch (e) {
                return null;
            }
        }
        return null;
    }

    private setLocalStorageApiData(appUuid: string, data: any): void {
        const key = `app_local_${appUuid}`;
        try {
            window.localStorage.setItem(key, JSON.stringify(data));
        } catch (e) {
            console.log('Failed to save data to localStorage', e);
        }
    }

    private updateLocalStorageApiData(appUuid: string, updateData: any, responseBody: string): any {
        const existingData = this.getLocalStorageApiData(appUuid, responseBody);
        if (existingData && typeof existingData === 'object' && !Array.isArray(existingData)) {
            const mergedData = Object.assign({}, existingData, updateData);
            this.setLocalStorageApiData(appUuid, mergedData);
            return mergedData;
        }
        const data = updateData || existingData;
        this.setLocalStorageApiData(appUuid, data);
        return data;
    }

    private getLocalStoragePostData(apiItem: ApiItem): any {
        if (apiItem.bodyDataSource === 'raw') {
            if (apiItem.bodyContent) {
                try {
                    return JSON.parse(apiItem.bodyContent);
                } catch (e) {}
            }
            if (apiItem.bodyContentFlatten) {
                try {
                    return JSON.parse(apiItem.bodyContentFlatten);
                } catch (e) {}
            }
            return {};
        }
        const postData: any = {};
        if (apiItem.bodyFields) {
            apiItem.bodyFields.forEach(field => {
                if (field.hidden) return;
                let value: any = field.value;
                if (typeof value === 'string' && ApiService.isJson(value)) {
                    try { value = JSON.parse(value); } catch (e) {}
                }
                if (value !== undefined && value !== null && value !== '') {
                    postData[field.name] = value;
                }
            });
        }
        return postData;
    }

    private cancelAppSubmitWebSocketSubscription(): void {
        if (!this.wsAppSubmitSubscription) {
            return;
        }
        this.wsAppSubmitSubscription.unsubscribe();
        this.wsAppSubmitSubscription = undefined;
    }

    private appSubmitWebSocketRequest(
        appUuid: string,
        apiUuid: string,
        apiItem: ApiItem,
        currentApi: ApiItem,
        currentElement: AppBlockElement,
        blocks: AppBlock[],
        showMessages: boolean,
        isAutoStart: boolean = false,
        updateUserBalanceAfterResponse: boolean = true
    ): void {
        this.loading = false;
        this.submitted = false;
        const url = ApiService.getApiRequestUrl(apiItem, false, true);
        const method = (apiItem.requestMethod || 'GET').toUpperCase();

        if (!this.wsAppSubmitSubscription) {
            this.wsAppSubmitSubscription = new Subscription();
        }

        const sendMessage = () => {
            try {
                this.websocketService.sendText(url, this.apiService.getWebSocketPostBodyText(appUuid, apiItem));
                if (showMessages && blocks.length && blocks[0].options.messageSuccess) {
                    this.messageType = 'success';
                    this.message = blocks[0].options.messageSuccess;
                    this.cdr.detectChanges();
                }
            } catch (e) {
                onWsError(e instanceof Error ? e.message : String(e));
            }
        };

        if (this.websocketService.isConnected(url)) {
            if (method === 'POST') {
                sendMessage();
            }
            return;
        }

        let firstInbound = true;
        let errorSettled = false;

        const onWsError = (msg?: string): void => {
            if (errorSettled) {
                return;
            }
            errorSettled = true;
            this.messageType = 'error';
            this.message = msg ?? 'WebSocket error';
            this.onError(apiUuid);
            this.stateLoadingUpdate(blocks, false, false);
            this.websocketService.disconnect(url);
            this.cdr.detectChanges();
        };

        const applyInbound = (data: unknown): void => {
            if (this.appsAutoStarted.includes(apiUuid)) {
                this.afterAutoStarted(apiUuid);
            }
            if (firstInbound) {
                firstInbound = false;
            }
            /*else {
                this.messageType = 'success';
                this.message = $localize `New message received.`;
                this.cdr.detectChanges();
            }*/
            this.applyParsedApiResponseToApp(currentApi, data as any, currentElement, isAutoStart, updateUserBalanceAfterResponse);
            this.cdr.detectChanges();
        };

        const subscribeInboundStreams = (): void => {
            const messageSub = this.websocketService.message$
                .pipe(
                    filter((m) => m.url === url),
                    takeUntil(this.destroyed$)
                )
                .subscribe((m) => {
                    applyInbound(m.data);
                });

            const errorSub = this.websocketService.error$
                .pipe(
                    filter((e) => e.url === url),
                    takeUntil(this.destroyed$)
                )
                .subscribe(() => {
                    onWsError();
                });

            this.wsAppSubmitSubscription!.add(messageSub);
            this.wsAppSubmitSubscription!.add(errorSub);
        };

        if (method === 'POST') {
            const opened$ = this.websocketService.open$.pipe(
                filter((u) => u === url),
                take(1),
                takeUntil(this.destroyed$),
                map(() => 'open' as const)
            );
            const failed$ = this.websocketService.error$.pipe(
                filter((e) => e.url === url),
                take(1),
                takeUntil(this.destroyed$),
                map(() => 'error' as const)
            );

            const raceSub = race(opened$, failed$).subscribe({
                next: (outcome) => {
                    if (outcome === 'error') {
                        onWsError();
                        return;
                    }
                    subscribeInboundStreams();
                    sendMessage();
                }
            });
            this.wsAppSubmitSubscription!.add(raceSub);
        } else {
            subscribeInboundStreams();
        }
        this.websocketService.connect(url);
    }

    removeAutoStart(apiUuid: string): void {
        if (this.appsAutoStarted.includes(apiUuid)) {
            const index = this.appsAutoStarted.indexOf(apiUuid);
            if (index > -1) {
                this.appsAutoStarted.splice(index, 1);
            }
        }
    }

    afterAutoStarted(apiUuid: string): void {
        this.removeAutoStart(apiUuid);
        // clearTimeout(this.timerAutoStart);
        // this.timerAutoStart = setTimeout(() => {
        //     // Re-launch the application if the fields did not pass validation the last time.
        //     this.appsAutoStartPending.forEach((uuid) => {
        //         this.appAutoStart(uuid);
        //     });
        //     this.appsAutoStarted = [];
        // }, 500);
    }

    protected updatePricePerUse(): void {
        this.appPriceService.update(
            this.data,
            [...this.apiItems.input, ...this.apiItems.output],
            this.getAllElements()
        );
    }

    getAllElements(): AppBlockElement[] {
        if (!this.data?.blocks) {
            return [];
        }
        return this.data.blocks.reduce(
            (accumulator, currentBlock) => {
                accumulator.push(...currentBlock.elements);
                return accumulator;
            }, []
        );
    }

    getBlocksElements(blocks: AppBlock[]): AppBlockElement [] {
        return blocks.reduce(
            (accumulator, currentBlock) => {
                accumulator.push(...currentBlock.elements);
                return accumulator;
            }, []
        );
    }

    findBlock(element: AppBlockElement): AppBlock {
        return this.data.blocks.find((block) => {
            const elem = block.elements.find((el) => {
                return el === element;
            });
            return !!elem;
        });
    }

    findBlocksByElements(elements: AppBlockElement[]): AppBlock[] {
        const blockIndexArr = [];
        const blocks: AppBlock[] = [];
        elements.forEach((elem) => {
            if (!blockIndexArr.includes(elem.blockIndex)) {
                blockIndexArr.push(elem.blockIndex);
                blocks.push(this.data.blocks[elem.blockIndex]);
            }
        });
        return blocks;
    }

    findElementByName(block: AppBlock, elementName: string): AppBlockElement {
        return block.elements.find((element) => {
            return element.name === elementName;
        });
    }

    findCombinedFields(block: AppBlock, elementName: string): AppBlockElement[] {
        if (!elementName) {
            return null;
        }
        return block.elements.filter((element) => {
            return element.valueFrom === elementName;
        });
    }

    findBlockElementByName(elementName: string): AppBlockElement {
        if (!elementName) {
            return null;
        }
        let resultElement = null;
        for (const block of this.data.blocks) {
            if (resultElement) {
                break;
            }
            resultElement = block.elements.find((element) => {
                return element.name === elementName;
            });
        }
        return resultElement;
    }

    private getValueSourceElement(element: AppBlockElement): AppBlockElement {
        return element?.valueFrom
            ? this.findBlockElementByName(element.valueFrom)
            : element;
    }

    private getElementValueFromSource(element: AppBlockElement, storeValue: boolean = false): string|any[]|number|boolean|File|File[]|null {
        const sourceElement = this.getValueSourceElement(element);
        const value = ApplicationService.getElementValue(sourceElement);
        if (storeValue && sourceElement) {
            ApplicationService.localStoreValue(this.data.uuid, sourceElement);
        }
        return value;
    }

    private hasValueFromValue(element: AppBlockElement): boolean {
        const sourceElement = this.getValueSourceElement(element);
        return !!ApplicationService.getElementValue(sourceElement);
    }

    findButtonElement(targetApiUuid: string, blockIndex?: number): AppBlockElement {
        const buttons = this.appElements.buttons[targetApiUuid] || [];
        if (typeof blockIndex !== 'undefined') {
            return buttons.find((element: AppBlockElement) => {
                return element.blockIndex === blockIndex;
            });
        }
        return buttons.length > 0 ? buttons[0] : null;
    }

    findElements(targetApiUuid: string, actionType: 'input'|'output', currentElement: AppBlockElement, includeCurrent: boolean = false): AppBlockElement[] {
        const blockIndex = currentElement.blockIndex;
        const elements = this.appElements[actionType][targetApiUuid]
            ? this.appElements[actionType][targetApiUuid].filter((element: AppBlockElement) => {
                if (element.blockIndex === blockIndex) {
                    return true;
                }
                const currentButton = this.findButtonElement(targetApiUuid, element.blockIndex);
                return !currentButton;
            }) : [];
        if (includeCurrent && !elements.includes(currentElement)) {
            elements.push(currentElement);
        }
        return elements;
    }

    clearValidationErrors(): void {
        Object.keys(this.errors).forEach((apiUuid) => {
            this.errors[apiUuid] = {};
        });
    }

    getIsValid(targetApiUuid: string, actionType: 'input'|'output', elements: AppBlockElement[], createErrorMessages = true, blockIndex: number = -1): boolean {
        this.clearValidationErrors();
        let errors = {};
        let hiddenCount = 0;
        const mapFieldsByBlock: MapFieldsByBlock = new Map();
        const inputElements = elements.filter(item => {
            return !!item.options?.inputApiFieldType;
        });
        inputElements.forEach((element) => {
            if (!mapFieldsByBlock.get(element.blockIndex)) {
                mapFieldsByBlock.set(element.blockIndex, []);
            }
            const {apiUuid, fieldName, fieldType} = this.getElementOptions(element, 'input');
            const isRequired = this.dataService.isElementRequired(element);
            const fieldValue = ApplicationService.getElementValue(element);
            // console.log(element.name, fieldValue);
            if (element.hidden && !isRequired) {
                hiddenCount++;
            } else {
                mapFieldsByBlock.get(element.blockIndex).push({
                    elementName: element.name,
                    fieldName
                });
            }
            if (apiUuid !== targetApiUuid || !isRequired) {
                return;
            }
            if (!fieldValue || (Array.isArray(fieldValue) && fieldValue.length === 0)) {
                if (element.valueFrom && this.hasValueFromValue(element)) {
                    return;
                }
                errors[element.name] = this.dataService.createValidationErrorMessage(element);
            }
        });
        errors = this.filterFieldsErrors(errors, mapFieldsByBlock, blockIndex);
        if (createErrorMessages) {
            this.errors[targetApiUuid] = errors;
        }
        // console.log('getIsValid', inputElements, errors, 'total:', inputElements.length, 'hidden:', hiddenCount);
        if (hiddenCount && hiddenCount === inputElements.length && actionType === 'input') {
            return false;
        }
        return Object.keys(errors).length === 0;
    }

    /**
     * Removes duplicate validation errors coming from non-main blocks.
     *
     * When a form is submitted from a specific block (the "main" block, identified by `blockIndex`),
     * elements from other blocks bound to the same API may also be validated and produce errors.
     * If another block contains a field with the same `fieldName` as a field in the main block,
     * the error from that other block is considered a duplicate of the main block's field and
     * is removed, so the user only sees the error for the field in the main block.
     */
    filterFieldsErrors(errors: any, mapFieldsByBlock: MapFieldsByBlock, blockIndex: number): any {
        const mainFields = mapFieldsByBlock.get(blockIndex) || [];
        if (mainFields.length === 0) {
            return errors;
        }
        const mainFieldNames = new Set(mainFields.map(field => field.fieldName));
        const filtered = {...errors};
        mapFieldsByBlock.forEach((fields, currentBlockIndex) => {
            if (currentBlockIndex === blockIndex) {
                return;
            }
            fields.forEach((field) => {
                if (mainFieldNames.has(field.fieldName)) {
                    delete filtered[field.elementName];
                }
            });
        });
        return filtered;
    }

    stateLoadingUpdate(blocks: AppBlock[], loading: boolean, showMessage = true, clearBlock = false): void {
        blocks.forEach((block) => {
            if (!loading && showMessage && block.options?.messageSuccess) {
                this.message = block.options.messageSuccess;
                this.messageType = 'success';
            }
            if ((showMessage && block.options?.autoClear) || clearBlock) {
                this.clearElementsValues(block, true, clearBlock);
            }
            else if (!loading) {
                // Clean only the important elements
                block.elements.forEach((element) => {
                    if (this.fieldsInputClearAlways.includes(element.type)) {
                        this.clearElementValue(element, true, false);
                    }
                });
            }
            if (block.options?.showLoading && !this.progressUpdating) {
                block.loading = loading;
            }
        });
        this.cdr.detectChanges();
    }

    onError(apiUuid: string, updateHiddenValue = true): void {
        // console.log('onError', apiUuid);
        const currentApiUuid = apiUuid;
        const blocks = this.data.blocks.filter((item) => {
            const elements = item.elements.filter((el) => {
                return this.hasOutputApi(el, apiUuid);
            });
            return elements.length > 0;
        });
        blocks.forEach((block) => {
            block.elements.filter((el) => {
                return el.type === 'status';
            }).forEach((element) => {
                if (!this.hasOutputApi(element, currentApiUuid)) {
                    element.value = null;
                    if (updateHiddenValue) {
                        this.elementHiddenStateUpdate(element);
                    }
                    return;
                }
                element.value = element?.statusError;
                if (updateHiddenValue) {
                    this.elementHiddenStateUpdate(element);
                }
            });
        });
    }

    clearAllValues(): void {
        const initialData = {
            message: $localize `Are you sure you want to reset all values?`,
            isActive: true
        };
        this.modalService.showDynamicComponent(this.viewRef, ConfirmComponent, initialData)
            .pipe(take(1))
            .subscribe({
                next: (reason) => {
                    if (reason === 'confirmed') {
                        this.data.blocks.forEach((block) => {
                            this.clearElementsValues(block, true, true);
                        });
                        this.message = $localize `All values have been cleared successfully.`;
                        this.messageType = 'success';
                    }
                }
            });
    }

    clearBlocksValues(blocks: AppBlock[], clearBlock = false): void {
        blocks.forEach((block) => {
            if (block.options?.autoClear || clearBlock) {
                this.clearElementsValues(block);
            }
        });
        this.cdr.markForCheck();
    }

    clearElementsValues(block: AppBlock, updateHiddenValue = true, clearStored = false): void {
        block.elements.forEach((element) => {
            this.clearElementValue(element, updateHiddenValue, clearStored);
        });
    }

    clearElementValue(element: AppBlockElement, updateHiddenValue = true, clearStored = false): void {
        if (element.noClearValue) {
            return;
        }
        const inputApiUuid = element.options?.inputApiUuid;
        const outputApiUuid = element.options?.outputApiUuid;
        // if (!inputApiUuid && !outputApiUuid && !element.loadValueInto) {
        if (!outputApiUuid && !['input-file'].includes(element.type)) {
            if (updateHiddenValue) {
                this.elementHiddenStateUpdate(element);
            }
            return;
        }
        if (['input-file'].includes(element.type)) {
            element.value = [];
        } else if (!element['storeValue'] || clearStored) {
            element.value = null;
            element.valueArr = null;
            element.valueObj = null;
        }
        if (updateHiddenValue) {
            this.elementHiddenStateUpdate(element);
        }
        if (clearStored) {
            ApplicationService.localStoreValueClear(this.data.uuid, element);
        }
        this.updatePricePerUse();
    }

    prepareApiItem(inputApiItem: ApiItem, actionType: 'input'|'output' = 'input', currentElements: AppBlockElement[], blockIndex: number = -1): ApiItem {
        const apiItem = Object.assign({}, inputApiItem);

        const findElement = (key: string, actType: 'input'|'output' = 'input') => {
            const matchedElements = currentElements.filter((elem) => {
                const {apiUuid, fieldName, fieldType} = this.getElementOptions(elem, actType, apiItem.uuid);
                return apiUuid === apiItem.uuid
                    && fieldName === key
                    && fieldType === actType;
            });
            return matchedElements.find((elem) => elem.blockIndex === blockIndex && !elem.hidden) || matchedElements[0];
        };

        // Body data from form fields
        if (apiItem.requestContentType === 'json' && apiItem.bodyFields) {
            if (!apiItem.bodyFields) {
                apiItem.bodyFields = [];
            }
            const bodyFields = apiItem.bodyFields.map(field => {
                return {...field};
            });
            let isVKFileUploadingMode = false;
            bodyFields.forEach((bodyField) => {
                if (!bodyField.name) {
                    return;
                }
                let element;
                // JSON field value
                if (ApiService.isJson(bodyField.value)) {
                    const valueObj = JSON.parse(bodyField.value as string);
                    Object.keys(valueObj).forEach((key) => {
                        element = findElement(`${bodyField.name}.${key}`, 'input')
                        if (!element) {
                            return;
                        }
                        if (element.hidden) {
                            delete valueObj[key];
                            return;
                        }
                        if (element.type === 'input-switch') {
                            if (element.enabled) {
                                valueObj[key] = element.value || true;
                            }
                        } else {
                            valueObj[key] = this.getElementValueFromSource(element, true);
                        }
                    });
                    bodyField.value = JSON.stringify(valueObj);
                    return;
                // Normal field value
                } else {
                    element = findElement(bodyField.name, 'input');
                }
                if (!element) {
                    return;
                }

                if (element.hidden) {
                    bodyField.value = '';
                    bodyField.hidden = true;
                    return;
                }

                bodyField.value = this.getElementValueFromSource(element, true);
                if (['input-switch'].includes(element.type) && !bodyField.value) {
                    bodyField.value = '';
                    bodyField.hidden = true;
                    return;
                }

                if (bodyField.value instanceof File
                    || (Array.isArray(bodyField.value) && bodyField.value.some(value => value instanceof File))) {
                    bodyField.isFile = true;
                }

                /*if ((element.type === 'input-file' || element.value instanceof File) && this.isVkApp && this.vkAppOptions.userFileUploadUrl) {
                    isVKFileUploadingMode = true;
                }*/
                if (element.type === 'input-switch') {
                    if (bodyField.value) {
                        bodyField.hidden = !element?.enabled;
                    } else {
                        bodyField.value = element?.enabled;
                        bodyField.hidden = false;
                    }
                }
            });

            // Inject VK file upload URL
            /*if (isVKFileUploadingMode) {
                let dataField = bodyFields.find((field) => {
                    return field.name === 'opt_vk_data';
                });
                if (!dataField) {
                    dataField = {name: 'opt_vk_data', value: '', hidden: false};
                    bodyFields.push(dataField);
                }
                dataField.value = JSON.stringify({upload_url: this.vkAppOptions?.userFileUploadUrl || ''});
            }*/

            apiItem.bodyFields = bodyFields;
        }

        // Raw value
        const rawFields = this.apiService.getRawDataFields(apiItem);
        if (apiItem.bodyDataSource === 'raw' || rawFields.length > 0) {
            const element = findElement('value', actionType);
            if (element) {
                apiItem.bodyContent = ApplicationService.getElementValue(element) as string;
            } else if (apiItem.bodyContent) {
                const inputData = JSON.parse(apiItem.bodyContent);
                const outputData = this.dataService.flattenObj(inputData);
                const arrayValueKeys = [];

                Object.keys(outputData).forEach((key: string) => {
                    let element = findElement(key, actionType);
                    if (!element && /\.\d\./.test(key)) { // trying to find an element with an array type value
                        const tmp = key.replace(/\.\d+\..*$/, '');
                        if (arrayValueKeys.includes(tmp)) {
                            delete outputData[key];
                            return;
                        }
                        const elementTmp = findElement(tmp, actionType);
                        if (elementTmp && ['table'].includes(elementTmp.type)) {
                            arrayValueKeys.push(tmp);
                            element = elementTmp;
                            key = tmp;
                        }
                    }
                    if (!element) {
                        return;
                    }

                    if (element.hidden) {
                        delete outputData[key];
                        return;
                    }

                    const value = this.getElementValueFromSource(element, true);

                    const enabled = element.type !== 'input-switch' || element?.enabled;
                    if (value && !enabled) {
                        delete inputData[key];
                        return;
                    }
                    outputData[key] = ['input-switch'].includes(element.type) ? (value || enabled) : value;
                    if (typeof outputData[key] === 'string') {
                        outputData[key] = ApplicationService.createStringValue(element, outputData[key]);
                    }
                });
                apiItem.bodyContent = JSON.stringify(this.dataService.unFlattenObject(outputData));

            } else {
                const outputData = {};
                currentElements.forEach((elem) => {
                    const {apiUuid, fieldName, fieldType} = this.getElementOptions(elem, actionType, apiItem.uuid);
                    if (apiUuid !== apiItem.uuid || fieldType !== 'input') {
                        return;
                    }

                    if (elem.hidden) {
                        return;
                    }

                    const value = this.getElementValueFromSource(elem, true);

                    const enabled = elem.type !== 'input-switch' || elem?.enabled;
                    if ((value && !enabled) || (['button'].includes(elem.type) && !value)) {
                        return;
                    }
                    if (value && typeof value === 'string') {
                        outputData[fieldName] = ApplicationService.createStringValue(elem, value);
                    } else {
                        outputData[fieldName] = ['input-switch'].includes(elem.type) ? (value || enabled) : value;
                    }
                });
                apiItem.bodyContentFlatten = JSON.stringify(outputData);
            }
        }

        // Query params
        if (!apiItem.queryParams) {
            apiItem.queryParams = [];
        }
        const queryParams = apiItem.queryParams.map(field => {
            return {...field};
        });
        queryParams.forEach((param) => {
            const element = currentElements.find((element) => {
                const {apiUuid, fieldName, fieldType} = this.getElementOptions(element, actionType, apiItem.uuid);
                return apiUuid === apiItem.uuid
                    && fieldName === param.name
                    && fieldType === 'params';
            });
            if (!element) {
                return;
            }
            const value = this.getElementValueFromSource(element, true);
            param.value = value ? value as string : null;
            if (element.type === 'input-switch') {
                param.hidden = !element?.enabled;
            }
        });
        apiItem.queryParams = queryParams;

        // Headers
        if (!apiItem.headers) {
            apiItem.headers = [];
        }
        const headers = apiItem.headers.map(field => {
            return {...field};
        });
        headers.forEach((header) => {
            const element = currentElements.find((element) => {
                const {apiUuid, fieldName, fieldType} = this.getElementOptions(element, actionType, apiItem.uuid);
                return apiUuid === apiItem.uuid
                    && fieldName === header.name
                    && fieldType === 'headers';
            });
            if (!element) {
                return;
            }
            header.value = this.getElementValueFromSource(element) as string;
        });
        apiItem.headers = headers;

        // Api URL
        const elements = currentElements.filter((item) => {
            const {apiUuid, fieldName, fieldType} = this.getElementOptions(item, 'input');
            return apiUuid === apiItem.uuid && fieldType === 'url';
        });

        apiItem.urlPartIndex = '';
        apiItem.urlPartValue = '';
        const urlPartIndexes = new Set<string>();
        elements.forEach((el) => {
            const value = el.valueFrom ? this.getElementValueFromSource(el, true) : el.value;
            if (!el.valueFrom) {
                ApplicationService.localStoreValue(this.data.uuid, el);
            }

            if (value && el.options?.inputApiFieldName != null) {
                const urlPartIndex = String(el.options?.inputApiFieldName);
                if (urlPartIndexes.has(urlPartIndex)) {
                    return;
                }
                urlPartIndexes.add(urlPartIndex);

                apiItem.urlPartIndex += (apiItem.urlPartIndex ? ',' : '') + urlPartIndex;
                apiItem.urlPartValue += (apiItem.urlPartValue ? ',' : '') + String(value);
                ApplicationService.localStoreValue(this.data.uuid, el);
                this.apiRequestUrlUpdate(apiItem, Number(urlPartIndex), String(value));
            }
        });

        return apiItem;
    }

    apiRequestUrlUpdate(apiItem: ApiItem, urlPartIndex: number, urlPartValue: string): void {
        const requestUrl = apiItem.requestUrl;
        if (!requestUrl) {
            return;
        }
        let urlParts = [];
        const tmp = requestUrl.split('/');
        if (ApiService.isFullUrl(requestUrl)) {
            urlParts.push(`${tmp[0]}//${tmp[2]}`);
            tmp.splice(0, 3);
        }
        urlParts = [...urlParts, ...tmp];
        if (urlParts.length < urlPartIndex + 2) {
            return;
        }
        urlParts[urlPartIndex + 1] = urlPartValue;
        apiItem.requestUrl = urlParts.join('/');
    }

    getElementOptions(element: AppBlockElement, actionType: 'input'|'output' = 'output', targetApiUuid?: string): {apiUuid: string, fieldName: string|number, fieldType: string} {
        return actionType === 'input'
            ? {
                apiUuid: element.options?.inputApiUuid,
                fieldName: element.options?.inputApiFieldName,
                fieldType: element.options?.inputApiFieldType
            }
            : (this.getOutputMappings(element).find(mapping => mapping.apiUuid === targetApiUuid)
                || this.getOutputMappings(element)[0]
                || {apiUuid: null, fieldName: null, fieldType: null});
    }

    protected getOutputMappings(element: AppBlockElement): {apiUuid: string, fieldName: string|number, fieldType: string}[] {
        const apiUuids = this.splitOptionValue(element.options?.outputApiUuid);
        const fieldNames = this.splitOptionValue(element.options?.outputApiFieldName);
        const fieldTypes = this.splitOptionValue(element.options?.outputApiFieldType);
        return apiUuids.map((apiUuid, index) => ({
            apiUuid,
            fieldName: fieldTypes[index] === 'url' && /^\d+$/.test(fieldNames[index] || '')
                ? Number(fieldNames[index])
                : fieldNames[index],
            fieldType: fieldTypes[index]
        })).filter(mapping => !!mapping.apiUuid && mapping.fieldName !== undefined && !!mapping.fieldType);
    }

    private splitOptionValue(value: string | number): string[] {
        return value === null || value === undefined || value === '' ? [] : String(value).split(',');
    }

    private hasOutputApi(element: AppBlockElement, apiUuid: string): boolean {
        return this.getOutputMappings(element).some(mapping => mapping.apiUuid === apiUuid);
    }

    createAppResponse(apiItem: ApiItem, response: HttpResponse<any>, currentElement: AppBlockElement,
                      isAutoStart: boolean = false, updateUserBalanceAfterResponse: boolean = true): void {
        if (!response.body) {
            this.applyParsedApiResponseToApp(apiItem, {}, currentElement, isAutoStart, updateUserBalanceAfterResponse);
            return;
        }
        // Clear element value and hide
        if (['button'].includes(currentElement.type) && currentElement.hiddenByDefault) {
            currentElement.value = null;
            this.elementHiddenStateUpdate(currentElement);
        }

        // Angular HttpHeaders is case-insensitive, but the configured response
        // type can be stale (for example, when an API starts returning an image
        // from a POST request). Prefer the actual Blob MIME type when it is
        // available so that binary responses are converted to a data URL.
        const blobContentType = response.body instanceof Blob ? response.body.type : '';
        const headerContentType = response.headers.get('Content-Type') || '';
        const responseContentType = headerContentType || blobContentType || apiItem.responseContentType;

        this.apiService.getDataFromBlob(response.body, responseContentType)
            .then((data) => {
                this.applyParsedApiResponseToApp(apiItem, data, currentElement, isAutoStart, updateUserBalanceAfterResponse);
            })
            .catch((err) => {
                console.log(err);
            });
    }

    private applyParsedApiResponseToApp(apiItem: ApiItem, data: any, currentElement: AppBlockElement,
                                        isAutoStart: boolean = false, updateUserBalanceAfterResponse: boolean = true): void {
        const currentApiUuid = apiItem.uuid;
        const elements = this.appElements.output[currentApiUuid] || [];
        const blocks = this.findBlocksByElements(elements);
        if (!isAutoStart) {
            this.clearBlocksValues(blocks);
        }

        // Delete after delete request
        const isDeleteRequest = apiItem.requestMethod.toLowerCase() === 'delete';
        if (isDeleteRequest) {
            const blocksCurrent = this.findBlocksByElements([currentElement]);
            this.clearBlocksValues(blocksCurrent, true);
        }

        const valuesData = ApiService.getPropertiesRecursively(data, '', [], []);
        const valuesObj = ApiService.getPropertiesKeyValueObject(valuesData.outputKeys, valuesData.values);

        elements.forEach((element, index) => {
            if (['input-chart-line', 'input-chart-pie'].includes(element.type)) {
                this.chartElementValueApply(element, data, currentApiUuid);
            } else if (element.type === 'input-pagination') {
                this.paginationValueApply(element, valuesObj, data, currentApiUuid);
            } else {
                this.blockElementValueApply(element, valuesObj, data, isAutoStart, currentApiUuid);
            }
            this.elementHiddenStateUpdate(element);
        });
        this.updatePricePerUse();

        if (this.isVkApp && data?.result_data?.vk_file_to_save) {
            this.vkSaveFile(data.result_data.vk_file_to_save, elements);
        }
        if (this.isVkApp && currentElement.type === 'button' && this.data.advertising) {
            this.vkBridgeService.showAds(this.vkAppOptions);
        }

        // Autostart a linked element
        if (currentElement.linkedField && !['progress'].includes(currentElement.type)) {
            this.processLinkedElement(currentElement, true);
        }

        this.afterResponseCreated(blocks, updateUserBalanceAfterResponse);
    }

    createAppChunkResponse(data: any, elements: AppBlockElement[], apiUuid: string, chunkIndex: number = 0): void {
        const valuesData = ApiService.getPropertiesRecursively(data, '', [], []);
        const valuesObj = ApiService.getPropertiesKeyValueObject(valuesData.outputKeys, valuesData.values);

        elements.forEach((element, index) => {
            const fieldName = this.getElementOptions(element, 'output', apiUuid).fieldName;
            if (!fieldName) {
                return;
            }
            let value = fieldName === 'value' && !valuesObj[fieldName]
                ? data
                : (valuesObj[fieldName] || '');
            if (typeof value === 'object') {
                value = JSON.stringify(value, null, 4);
            }
            if (chunkIndex === 0) {
                element.value = element.prefixText || '';
            }
            element.value += value;
            element.hidden = !element.value && element.hiddenByDefault;
            this.cdr.detectChanges();
        });
    }

    afterResponseCreated(blocks: AppBlock[], updateUserBalanceAfterResponse: boolean = true): void {
        if (updateUserBalanceAfterResponse && this.data.paymentEnabled) {
            this.updateUserBalance();
        }
        this.cdr.detectChanges();
    }

    createErrorMessage(apiItem: ApiItem, blob: Blob): void {
        this.apiService.getDataFromBlob(blob)
            .then((data) => {
                let errorMessage = this.getErrorMessageFromObject(data) || $localize `Error.`;
                this.errors[apiItem.uuid] = {};
                if (typeof data === 'object' && !Array.isArray(data)) {
                    const errorsObj = {};
                    for (let key in data) {
                        errorsObj[key] = Array.isArray(data[key]) ? data[key].join(' ') : data[key];
                    }
                    this.errors[apiItem.uuid] = errorsObj;
                }
                const allElements = this.getAllElements();
                const elements = allElements.filter((element) => {
                    const options = this.getElementOptions(element, 'output', apiItem.uuid);
                    return options.apiUuid === apiItem.uuid && options.fieldType === 'output';
                });
                const valuesData = ApiService.getPropertiesRecursively(data, '', [], []);
                const valuesObj = ApiService.getPropertiesKeyValueObject(valuesData.outputKeys, valuesData.values);
                elements.forEach((element) => {
                    if (['input-textarea', 'text'].includes(element.type)) {
                        this.blockElementValueApply(element, valuesObj, data, false, apiItem.uuid);
                    }
                });
                this.message = this.localizeServerMessages(errorMessage);
                this.messageType = 'error';
                this.cdr.detectChanges();
            })
            .catch((err) => {
                console.log(err);
            });
    }

    private processLinkedElement(currentElement: AppBlockElement, updateUserBalanceAfterResponse: boolean = true): void {
        if (!currentElement.linkedField) {
            return;
        }
        const linkedField = this.findBlockElementByName(currentElement.linkedField);
        if (linkedField && linkedField.options.inputApiUuid) {
            this.appSubmit(this.data.uuid, linkedField.options.inputApiUuid, 'input', linkedField, true,
                false, updateUserBalanceAfterResponse);
        } else if (linkedField && this.getOutputMappings(linkedField).length > 0) {
            this.appSubmit(this.data.uuid, this.getOutputMappings(linkedField)[0].apiUuid, 'output', linkedField, true,
                false, updateUserBalanceAfterResponse);
        }
    }

    private getErrorMessageFromObject(error: any): string {
        if (!error) {
            return '';
        }

        if (typeof error === 'string') {
            try {
                return this.getErrorMessageFromObject(JSON.parse(error));
            } catch (e) {
                return error;
            }
        }

        if (Array.isArray(error)) {
            for (const item of error) {
                const message = this.getErrorMessageFromObject(item);
                if (message) {
                    return message;
                }
            }
            return '';
        }

        if (typeof error !== 'object') {
            return '';
        }

        for (const key of ['detail', 'message', 'msg', 'error']) {
            const message = this.getErrorMessageFromObject(error[key]);
            if (message) {
                return message;
            }
        }

        for (const key of Object.keys(error)) {
            const message = this.getErrorMessageFromObject(error[key]);
            if (message) {
                return message;
            }
        }

        return '';
    }

    localizeServerMessages(errorMessage: string): string {
        if (errorMessage === 'Error.') {
            errorMessage = $localize `Error.`;
        }
        if (errorMessage === 'Daily usage limit exceeded.') {
            errorMessage = $localize `Daily usage limit exceeded.`;
        }
        if (errorMessage === 'File not found.') {
            errorMessage = $localize `File not found.`;
        }
        if (errorMessage === 'Unable to determine file type.') {
            errorMessage = $localize `Unable to determine file type.`;
        }
        if (errorMessage === 'Unsupported image file type.') {
            errorMessage = $localize `Unsupported image file type.`;
        }
        if (errorMessage === 'Unsupported video file type.') {
            errorMessage = $localize `Unsupported video file type.`;
        }
        if (errorMessage === 'The file is too large.') {
            errorMessage = $localize `The file is too large.`;
        }
        if (errorMessage === 'Please upload image file.') {
            errorMessage = $localize `Please upload image file.`;
        }
        if (errorMessage === 'Processing error. Please try again later.') {
            errorMessage = $localize `Processing error. Please try again later.`;
        }
        if (errorMessage === 'Task not found.') {
            errorMessage = $localize `Task not found.`;
        }
        if (errorMessage === 'Sorry, access is for subscribers only.') {
            errorMessage = $localize `Sorry, access is for subscribers only.`;
        }
        if (errorMessage === 'The video is too long.') {
            errorMessage = $localize `The video is too long.`;
        }
        if (errorMessage === 'Video not found.') {
            errorMessage = $localize `Video not found.`;
        }
        if (errorMessage === 'No human face found in the photo.') {
            errorMessage = $localize `No human face found in the photo.`;
        }
        if (errorMessage === 'Insufficient funds.') {
            errorMessage = $localize `Insufficient funds.`;
        }
        return errorMessage;
    }

    chartElementValueApply(element: AppBlockElement, data: any, apiUuid?: string): void {
        const dataKey = this.getElementOptions(element, 'output', apiUuid).fieldName;
        if (!data) {
            return;
        }
        const outData = Array.isArray(data?.[dataKey])
            ? data[dataKey]
            : Array.isArray(data?.results)
                ? data.results
                : Array.isArray(data)
                    ? data
                    : [];
        if (!outData.length) {
            return;
        }

        if (element.type === 'input-chart-pie') {
            const fieldNameCategory = element.fieldNameCategory;
            const fieldNameValue = element.fieldNameValue;
            if (!fieldNameCategory || !fieldNameValue) {
                return;
            }
            const yAxisData = outData.map((item) => {
                return parseFloat(item[fieldNameValue]);
            });
            const xAxisData = outData.map((item) => item[fieldNameCategory] || '');
            element.valueObj = {xAxisData, yAxisData, data: outData};
            return;
        }

        const fieldNameAxisX = element.fieldNameAxisX;
        const fieldNameAxisY = element.fieldNameAxisY;
        if (!fieldNameAxisX || !fieldNameAxisY) {
            return;
        }
        const dateFormat = element?.format;
        const yAxisData = outData.map((item) => {
            return parseFloat(item[fieldNameAxisY]);
        });
        const xAxisData = outData.map((item) => {
            const value = item[fieldNameAxisX] || '';
            if (element.isXAxisDate && dateFormat && value) {
                const date = moment(String(value));
                return date.format(dateFormat);
            }
            return value;
        });
        element.valueObj = {xAxisData, yAxisData, data: outData};
    }

    paginationValueApply(element: AppBlockElement, data: any, rawData: any, apiUuid?: string): void {
        const dataKey = String(this.getElementOptions(element, 'output', apiUuid).fieldName || '');
        const endlessMode = dataKey.toLowerCase().includes('current') || dataKey.toLowerCase().includes('page');
        const value = parseInt(element.value as string);
        const currentPage = element.useAsOffset
            ? (value ? (value / element.perPage) + 1 : 1)
            : value;
        const totalItems = typeof data[dataKey] !== 'undefined'
            ? data[dataKey]
            : rawData.length; // endlessMode ? 9999 : (data[dataKey] || 0);
        element.valueObj = {
            id: element.name,
            totalItems,
            itemsPerPage: element.perPage,
            currentPage
        }
    }

    clearPagination(apiUuid: string): void {
        const allElements = this.getAllElements();
        const elements = allElements.filter((el) => {
            return el.type === 'input-pagination' && el.options?.inputApiUuid === apiUuid;
        });
        elements.forEach((elements) => {
            elements.value = elements.useAsOffset ? 0 : 1;
            if (elements.valueObj) {
                elements.valueObj.currentPage = 1;
            }
        });
    }

    private getBlockElementFieldValue(fieldName: string|number, valuesObj: any): any {
        const fieldNameString = String(fieldName);
        if (!fieldNameString.includes('{ANY}')) {
            return typeof valuesObj[fieldNameString] !== 'undefined' ? valuesObj[fieldNameString] : '';
        }

        const fieldNameParts = fieldNameString.split('.');
        const matchingKey = Object.keys(valuesObj).find((key) => {
            const keyParts = key.split('.');
            return keyParts.length === fieldNameParts.length
                && fieldNameParts.every((part, index) => part === '{ANY}' || part === keyParts[index]);
        });
        return matchingKey === undefined || typeof valuesObj[matchingKey] === 'undefined'
            ? ''
            : valuesObj[matchingKey];
    }

    blockElementValueApply(element: AppBlockElement, valuesObj: any, rawData: any, isAutoStart: boolean = false, apiUuid?: string): void {
        const fieldName = this.getElementOptions(element, 'output', apiUuid).fieldName;
        if (!fieldName) {
            return;
        }
        const fieldValue = this.getBlockElementFieldValue(fieldName, valuesObj);
        let value = fieldName === 'value' && !fieldValue ? rawData : fieldValue;

        // A binary API response has no properties to put into valuesObj. The
        // response is converted to a data URL in createAppResponse, so use the
        // complete response for media elements instead of requiring a `value`
        // property in the output mapping.
        if (this.fieldsMedia.includes(element.type)
            && typeof rawData === 'string'
            && rawData.startsWith('data:')
            && (!fieldValue || fieldName === 'value')) {
            value = rawData;
            if (typeof value === 'string') {
                element.value = ApplicationService.createStringValue(element, value, false, true, true);
                this.onElementValueChanged(element, isAutoStart, false, 'afterRequest');
                this.cdr.markForCheck();
                return;
            }
        }
        if (value === null || (typeof value === 'string' && !value)) {
            element.value = element.isBooleanValue ? false : '';
            this.cdr.markForCheck();
            return;
        }
        if (element.type === 'messages') {
            element.value = typeof value === 'string' ? value : JSON.stringify(value);
            this.cdr.markForCheck();
            return;
        }
        if (ApiService.isJson(value)) {
            value = JSON.parse(value);
        }
        if (Array.isArray(value)) {
            const isStringArray = value.every((item) => typeof item === 'string');
            let valueArr = isStringArray
                ? [...value]
                : this.dataService.flattenObjInArray(value, true);
            // if (!isStringArray && element.itemFieldName && !element.itemFieldName.match(/^https?:\/\//)) {
            //     // Filter array values
            //     valueArr = this.dataService.filterArrayValues(valueArr, element.itemFieldName);
            // }
            element.valueArr = valueArr;
            if (element.valueArr.length > 0 && element.selectDefaultFirst) {// !['image', 'audio'].includes(element.type)) {
                element.value = element?.itemFieldNameForValue
                    ? element.valueArr[0][element?.itemFieldNameForValue]
                    : element.valueArr[0];
            }
            if (isStringArray && ['input-text', 'input-textarea', 'input-hidden', 'text', 'text-header'].includes(element.type)) {
                const usePrefixSuffix = this.fieldsUsePrefixSuffixOnInput.includes(element.type);
                element.value = ApplicationService.createStringValue(element, value, false, true, usePrefixSuffix);
            }
        } else if (this.fieldsBooleanOrNumber.includes(element.type)) {
            element.value = element.type === 'input-rating' ? this.normalizeRatingValue(value) : value;
        } else if (['table'].includes(element.type) && typeof value === 'object') {
            element.valueArr = [value];
        } else {
            if (typeof value === 'boolean' && element.prefixText) {
                element.value = element.prefixText + (element.suffixText || '');
            } else if (typeof value === 'string') {
                const usePrefixSuffix = this.fieldsUsePrefixSuffixOnInput.includes(element.type);
                // element.value = ApplicationService.createInputStringValue(element, value, true, usePrefixSuffix);
                element.value = ApplicationService.createStringValue(element, value, false, true, usePrefixSuffix);
            } else {
                element.value = value;
            }
        }
        element.valueObj = value && typeof value === 'object' && !Array.isArray(value) ? value : null;
        ApplicationService.localStoreValue(this.data.uuid, element);
        if ((element.value || element.valueArr || element.valueObj) && !['button'].includes(element.type)) {
            this.onElementValueChanged(element, isAutoStart, false, 'afterRequest');
        }
        this.cdr.markForCheck();
    }

    onElementClick(element: AppBlockElement): void {
        if (!this.previewMode) {
            return;
        }
        switch (element.type) {
            case 'button':
                if (element.isClearForm) {
                    this.clearAllValues();
                } else if (element.options?.inputApiUuid) {
                    if (this.data.maintenance) {
                        this.maintenanceModalToggle();
                    } else {
                        this.appSubmit(this.data.uuid, element.options.inputApiUuid, 'input', element);
                    }
                // } else if (fieldValue && (String(fieldValue).match(/https?:\/\//) || String(fieldValue).startsWith('data:'))) {
                } else {
                    let sourceElement = element;
                    if (element.valueFrom) {
                        sourceElement = this.getValueSourceElement(element);
                    }
                    let fieldValue = ApplicationService.getElementValue(sourceElement);
                    if (element.isDownloadMode) {
                        if (typeof fieldValue === 'string') {
                            fieldValue = ApplicationService.createStringValue(sourceElement, fieldValue);
                            this.downloadFile(element, fieldValue);
                            return;
                        } else if (fieldValue instanceof File) {
                            this.downloadFile(element, '', fieldValue);
                            return;
                        }
                    }
                    window.open(String(fieldValue), '_blank').focus();
                }
                break;
            case 'user-subscription':
                if (this.isVkApp) {
                    this.message = '';
                    if (element.value) {
                        this.message = $localize `You are already subscribed.`;
                        this.messageType = 'success';
                    } else if (element.subscriptionId) {
                        this.vkBridgeService.showSubscriptionBox(element.subscriptionId)
                            .then((data: any) => {
                                if (data?.success) {
                                    this.vkAppOptions.userSubscriptions.push(element.subscriptionId);
                                    element.value = true;
                                    this.message = $localize `The purchase was successful.`;
                                    this.messageType = 'success';
                                    this.cdr.detectChanges();
                                }
                            });
                    }
                }
                break;
        }
    }

    downloadFile(element: AppBlockElement, fileUrl: string = '', file: File = null): void {
        const block = this.findBlock(element);
        if (block) {
            block.loading = true;
            this.cdr.detectChanges();
        }
        ApplicationService.downloadFile(file || fileUrl, file?.name || '')
            .finally(() => {
                if (block) {
                    block.loading = false;
                    this.cdr.detectChanges();
                }
            });
    }

    onElementValueChanged(element: AppBlockElement, isAutoStart = false, updateUserBalanceAfterResponse: boolean = false,
                          source: 'loadValueInto'|'valueFrom'|'afterRequest'|'browserQueryString'|'default' = 'default'): void {
        // console.log('onElementValueChanged', element, 'isAutoStart:', isAutoStart, 'source:', source);
        this.updatePricePerUse();
        if (!this.previewMode
            || this.data.maintenance
            // || (!element.value && !['input-switch', 'input-select'].includes(element.type))
            || (Array.isArray(element.value) && element.value.length === 0)) {
                return;
            }

        const useLoadValueInto = element.loadValueInto && source === 'default';
        const block = this.findBlock(element);

        if (useLoadValueInto && element.value) {
            const allElements = this.getAllElements();
            const targetFieldNames = element.loadValueInto.split(',')
                .map((fieldName) => fieldName.trim())
                .filter((fieldName) => !!fieldName);
            const targetElements = targetFieldNames
                .map((fieldName) => {
                    return allElements.find((elem) => {
                        return elem.name === fieldName;
                    });
                })
                .filter((elem) => !!elem);
            targetElements.forEach((targetElement) => {
                this.loadValueToElement(targetElement, element.value);
                // if (['input-hidden'].includes(targetElement.type)) {
                    this.onElementValueChanged(targetElement, isAutoStart, updateUserBalanceAfterResponse, 'loadValueInto');
                // }
            });
            return;
        }

        // Update value for combined field
        const combinedFields = this.findCombinedFields(block, element.name);
        if (combinedFields.length > 0) {
            combinedFields.forEach(combinedField => {
                if (combinedField.hidden) {
                    combinedField.value = `fromField-${element.name}`;
                    this.elementHiddenStateUpdate(combinedField);
                }
                if (['input-hidden'].includes(combinedField.type)) {
                    this.onElementValueChanged(combinedField, isAutoStart, updateUserBalanceAfterResponse, 'valueFrom');
                } else if (['iframe'].includes(combinedField.type) && source === 'browserQueryString') {
                    this.blockElements
                        ?.find(blockElement => blockElement.options === combinedField)
                        ?.triggerIframeRefresh();
                }
            });
        }

        // Hidden by field switch
        if (['input-switch', 'input-select', 'input-radio', 'input-hidden', 'input-text', 'image'].includes(element.type)) {
            const enabled = element.enabled;
            if (block) {
                this.clearValidationErrors();
                this.data.blocks.forEach(block => {
                    block.elements.forEach((elem) => {
                        this.elementHiddenStateUpdate(elem, block);
                    });
                });
            }
        }

        const inputApiUuid = element.options?.inputApiUuid;
        if (inputApiUuid) {
            const buttonElement = this.findButtonElement(inputApiUuid);
            if (inputApiUuid && this.errors[inputApiUuid]) {
                delete this.errors[inputApiUuid][element.name];
            }
            if ((buttonElement && !buttonElement.allowAutoSubmit && buttonElement !== element)
                && !['input-pagination'].includes(element.type)) {
                return;
            }
            if (buttonElement) {
                buttonElement.allowAutoSubmit = false;
            }
            this.removeAutoStart(inputApiUuid);
            this.appSubmit(this.data.uuid, inputApiUuid, 'input', element, isAutoStart, true, updateUserBalanceAfterResponse);
        }
    }

    onShareAppLink(element: AppBlockElement): void {
        if (this.loadingShareLink) {
            return;
        }
        const queryParamName = element.options.queryParameterName;
        const queryParamValue = String(element.value ?? '');
        if (!queryParamName || !queryParamValue) {
            return;
        }
        const appUuid = this.data.uuid;
        const isVkApp = this.isVkApp;

        this.shareLinkModalActive = true;
        this.shareLinkData = null;
        this.shareLinkError = '';
        this.shareLinkCopied = false;
        this.loadingShareLink = true;
        this.disablePageScroll();
        this.cdr.markForCheck();

        this.dataService.createShareAppData({appUuid, queryParamName, queryParamValue, isVkApp})
            .pipe(
                takeUntil(this.destroyed$)
            )
            .subscribe({
                next: (res) => {
                    this.shareLinkData = res;
                    this.loadingShareLink = false;
                    this.cdr.markForCheck();
                },
                error: (err) => {
                    this.shareLinkError = err?.detail || err?.message || $localize `Failed to create the share link.`;
                    this.loadingShareLink = false;
                    this.cdr.markForCheck();
                }
            });
    }

    closeShareLinkModal(): void {
        this.shareLinkModalActive = false;
        this.restorePageScroll();
        this.cdr.markForCheck();
    }

    copyShareLink(): void {
        const link = this.shareLinkData?.link;
        if (!link) {
            return;
        }

        const copyPromise = this.isVkApp && typeof vkBridge !== 'undefined'
            ? vkBridge.send('VKWebAppCopyText', {text: link}).then((data): void => {
                if (!data?.result) {
                    throw new Error('VK clipboard request failed.');
                }
            })
            : navigator.clipboard?.writeText(link) || Promise.reject();

        copyPromise
            .then(() => {
                this.shareLinkCopied = true;
                this.cdr.markForCheck();
            })
            .catch(() => {
                this.shareLinkError = $localize `Sorry, copying to clipboard is not allowed.`;
                this.cdr.markForCheck();
            });
    }

    loadValueToElement(targetElement: AppBlockElement, newValue: any): void {
        if (['image'].includes(targetElement.type) && typeof newValue !== 'string') {
            if (Array.isArray(newValue) && newValue[0] instanceof File) {
                newValue = newValue[0];
            }
            if (newValue instanceof File) {
                if (!newValue.type.includes('image/') && !newValue.type.includes('djvu')) {
                    return;
                }
                targetElement.valueObj = URL.createObjectURL(newValue);
            } else {
                targetElement.valueObj = newValue;
            }
            targetElement.value = newValue;
            this.elementHiddenStateUpdate(targetElement);
            this.cdr.markForCheck();
            return;
        }
        targetElement.value = newValue;
        this.elementHiddenStateUpdate(targetElement);
        this.cdr.markForCheck();
    }

    onItemSelected(element: AppBlockElement, index: number): void {
        if (!this.previewMode) {
            return;
        }
        const apiUuid = element.options?.inputApiUuid;
        if (!apiUuid) {
            return;
        }
        // console.log('onItemSelected', element);
        this.appSubmit(this.data.uuid, apiUuid, 'input', element);
    }

    onProgressUpdate(currentElement: AppBlockElement): void {
        this.progressUpdating = true;
        const apiUuid = this.getOutputMappings(currentElement)[0]?.apiUuid;
        if (!apiUuid) {
            return;
        }
        this.appSubmit(this.data.uuid, apiUuid, 'input', currentElement, false, false, false);
    }

    onProgressCompleted(currentElement: AppBlockElement): void {
        this.progressUpdating = false;
        const apiUuid = this.getOutputMappings(currentElement)[0]?.apiUuid;
        if (!apiUuid) {
            return;
        }
        const elements = this.findElements(apiUuid, 'input', currentElement, true);
        const storeElements = elements.filter((elem) => {
            return elem.storeValue;
        });
        storeElements.forEach((elem) => {
            if (['input-hidden'].includes(elem.type)) {
                elem.value = null;
                elem.valueObj = null;
                elem.valueArr = null;
                ApplicationService.localStoreValue(this.data.uuid, elem);
            }
        });
        if (currentElement.linkedField) {
            this.processLinkedElement(currentElement, true);
        }
        this.cdr.markForCheck();
    }

    onRefreshIframeContent(iframeEl: HTMLIFrameElement, element: AppBlockElement, block: AppBlock): void {
        if (!iframeEl) {
            return;
        }

        let htmlContent = '';
        if (element.valueFrom) {
            const sourceElement = this.getValueSourceElement(element);
            htmlContent = ApplicationService.createStringValue(
                sourceElement,
                String(ApplicationService.getElementValue(sourceElement) ?? '')
            );

            if (/^https?:\/\/\S+$/i.test(htmlContent)) {
                iframeEl.removeAttribute('srcdoc');
                iframeEl.src = htmlContent;
                return;
            }

            if (!htmlContent.includes('<body')) {
                this.message = $localize `Incorrect HTML code.`;
                this.messageType = 'error';
                this.cdr.detectChanges();
                return;
            }
        } else {
            htmlContent = element['htmlContent'] || '';
        }

        htmlContent = this.dataService.trimSubstring(htmlContent, '```html', '```');
        htmlContent = ApplicationService.processStringTags(htmlContent, this.data.blocks);

        try {
            iframeEl.srcdoc = htmlContent;
        } catch (error) {
            console.log(error);
        }
    }

    maintenanceModalToggle(): void {
        this.maintenanceModalActive = !this.maintenanceModalActive;
        this.data.blocks.forEach((block, blockIndex) => {
            block.elements.forEach((element) => {
                this.elementHiddenStateUpdate(element, block);
            });
        });
        this.cdr.detectChanges();
    }

    onMessage(msg: string[]) {
        this.message = this.localizeServerMessages(msg[0]);
        this.messageType = msg[1] as 'error'|'success';
    }

    subscriptionsElementsSync(): void {
        if (!this.vkAppOptions?.userSubscriptions
            || this.vkAppOptions.userSubscriptions.length === 0
            || this.data.blocks.length === 0) {
            return;
        }
        this.data.blocks.forEach((block) => {
            block.elements.forEach((element) => {
                if (element.type !== 'user-subscription') {
                    return;
                }
                if (this.vkAppOptions.userSubscriptions.includes(element.subscriptionId)) {
                    element.value = true;
                }
            });
        });
        this.cdr.markForCheck();
    }

    vkAppInit(): Promise<void> {
        this.vkBridgeService.onHideEventInit();
        return this.vkBridgeService.getOptions()
            .then((options) => {
                this.vkAppOptions = options;
                if (this.data.advertising && (!this.vkAppOptions?.userSubscriptions
                    || !this.vkBridgeService.hasAnyString(this.vkAppOptions.userSubscriptions, ['remove_ad', 'premium_20', 'premium_30']))) {
                    this.vkBridgeService.showBannerAd();
                }
                this.subscriptionsElementsSync();
                this.updateUserBalance();
            })
            .catch(() => {
                this.vkAppOptions = {};
            });
    }

    adultAppRestrict(): void {
        const initialData = {
            appUuid: this.data.uuid
        };
        this.disablePageScroll();
        this.modalService.showDynamicComponent(this.viewRef, AppAdultValidationComponent, initialData)
            .pipe(take(1))
            .subscribe({
                next: (reason) => {
                    this.restorePageScroll();
                    if (reason === 'confirmed') {
                        if (this.data.appType === 'vibe_coding') {
                            this.vibeReady = true;
                            this.cdr.markForCheck();
                        }
                        this.applyUserDataValues();
                    }
                    // console.log(reason);
                }
            });
    }

    applyUserDataValues(): void {
        const promises = [];
        this.data.blocks.forEach((block) => {
            block.elements.forEach((element) => {
                promises.push(ApplicationService.applyUserDataValue(this.data.uuid, element));
            });
        });
        Promise.all(promises).then(() => this.cdr.markForCheck());
    }

    vkGetFileUploadUrl(callbackFunc?: () => void): void {
        this.message = '';
        this.vkBridgeService.getFileUploadUrl(this.vkAppOptions)
            .then((userFileUploadUrl: string) => {
                if (typeof callbackFunc === 'function') {
                    callbackFunc();
                }
            })
            .catch((error) => {
                console.log(error);
                this.message = $localize `Unable to obtain permission to upload file.`;
                this.messageType = 'error';
                this.cdr.detectChanges();
            });
    }

    vkSaveFile(fileDataString: string, outputElements: AppBlockElement[]): void {
        this.vkBridgeService.saveFile(this.data.name, this.data.language, this.vkAppOptions, fileDataString)
            .then((docUrl: string) => {
                this.message = $localize `The result has been successfully saved to your files.`;
                this.messageType = 'success';

                // Pass the URL as the value of the download button
                // if (docUrl) {
                //     const buttonElement = outputElements.find((elem) => {
                //         return elem.type === 'button';
                //     });
                //     if (buttonElement) {
                //         buttonElement.value = docUrl;
                //         this.elementHiddenStateUpdate(buttonElement);
                //     }
                //     this.cdr.detectChanges();
                // }
            });
    }

    startPayment(): void {
        if (!this.isLoggedIn && !this.isVkApp) {
            this.authService.navigateAuthPage('login');
            return;
        }
        const initialData = {
            appUuid: this.data.uuid,
            isVkApp: this.isVkApp,
            vkAppOptions: this.vkAppOptions
        };
        const modalClosed$ = this.modalService.showDynamicComponent(
            this.viewRef,
            ModalTopUpBalanceComponent,
            initialData
        );
        this.disablePageScroll();
        modalClosed$
            .pipe(
                take(1),
                takeUntil(this.destroyed$),
                finalize(() => this.restorePageScroll())
            )
            .subscribe({
                next: (reason) => {
                    // console.log(reason);
                    if (reason === 'confirmed') {

                    } else if (reason === 'promo_code_success') {
                        this.updateUserBalance();
                        this.message = $localize `Congratulations! Promo code accepted.`;
                        this.messageType = 'success';
                    } else if (reason === 'vk_pay_success') {
                        this.updateUserBalance();
                        this.message = $localize `Payment successful. Your balance will be updated shortly.`;
                        this.messageType = 'success';
                    }
                }
            });
    }

    private disablePageScroll(): void {
        if (this.pageScrollLockState) {
            return;
        }
        this.pageScrollLockState = {
            x: window.scrollX,
            y: window.scrollY,
            overflow: document.documentElement.style.overflow
        };
        document.documentElement.style.overflow = 'hidden';
    }

    private restorePageScroll(): void {
        const state = this.pageScrollLockState;
        if (!state) {
            return;
        }
        document.documentElement.style.overflow = state.overflow;
        this.pageScrollLockState = undefined;
        window.scrollTo(state.x, state.y);
    }

    updateUserBalance(): void {
        if (!this.isLoggedIn && !this.vkAppOptions?.appLaunchParamsJson) {
            return;
        }
        if (!this.data.paymentEnabled || this.userBalanceUpdating) {
            return;
        }
        this.userBalanceUpdating = true;
        this.cdr.markForCheck();
        iif (() => this.isVkApp,
            this.dataService.userBalanceVkApp(this.data.uuid, this.vkAppOptions),
            this.dataService.userBalance(this.data.uuid))
            .pipe(
                takeUntil(this.destroyed$),
                finalize(() => {
                    this.userBalanceUpdating = false;
                    this.cdr.markForCheck();
                })
            )
            .subscribe({
                next: (res) => {
                    this.userBalance = res?.balance || 0;
                    this.cdr.markForCheck();
                },
                error: (err) => {
                    // console.log(err);
                }
            });
    }

    private normalizeRatingValue(value: string | number | null): number {
        const numericValue = Number(value);
        if (!Number.isFinite(numericValue)) {
            return 0;
        }
        return Math.min(5, Math.max(0, Math.round(numericValue)));
    }

    ngOnDestroy(): void {
        if (this.visibilityChangeHandler) {
            document.removeEventListener('visibilitychange', this.visibilityChangeHandler);
        }
        this.cancelAppSubmitWebSocketSubscription();
        this.websocketService.disconnect();
        this.restorePageScroll();
        this.destroyed$.next();
        this.destroyed$.complete();
    }
}
