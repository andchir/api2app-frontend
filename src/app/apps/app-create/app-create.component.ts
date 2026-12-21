import {
    ChangeDetectionStrategy,
    ChangeDetectorRef,
    Component, Inject, LOCALE_ID,
    OnDestroy,
    OnInit
} from '@angular/core';
import { DomSanitizer, Title } from '@angular/platform-browser';
import {ActivatedRoute, Params, Router} from '@angular/router';

import { Subscription, takeUntil } from 'rxjs';
import { take } from 'rxjs/operators';
import { DragulaService } from 'ng2-dragula';

import { ApplicationService } from '../../services/application.service';
import { AppBlock, AppBlockElement, AppBlockElementType } from '../models/app-block.interface';
import { AppActionComponent } from '../components/app-action/app-action.component';
import { ModalService } from '../../services/modal.service';
import { ApplicationSharedComponent } from '../app-shared/app-shared.component';
import { ApiService } from '../../services/api.service';
import { RouterEventsService } from '../../services/router-events.service';
import { TokenStorageService } from '../../services/token-storage.service';
import { ElementOptions } from '../models/element-options';
import { RenameComponent } from '../../shared/rename/rename.component';
import { environment } from '../../../environments/environment';
import { ConfirmComponent } from '../../shared/confirm/confirm.component';
import { VkBridgeService } from '../../services/vk-bridge.service';
import { AuthService } from '../../services/auth.service';
import { WebsocketService } from '../../services/websocket.service';
import { EditAppAiComponent } from './edit-app-ai/edit-app-ai.component';
import { ApplicationItem } from '../models/application-item.interface';
import { AppPriceService } from '../app-shared/app-price.service';

const APP_NAME = environment.appName;

@Component({
    selector: 'app-application-create',
    templateUrl: './app-create.component.html',
    styleUrls: ['./app-create.component.css'],
    providers: [VkBridgeService, AppPriceService],
    changeDetection: ChangeDetectionStrategy.OnPush,
    standalone: false
})
export class ApplicationCreateComponent extends ApplicationSharedComponent implements OnInit, OnDestroy {

    override isShared = false;
    override previewMode = false;
    errorsObj: {[name: string]: string[]} = {};
    isOptionsActive = false;
    isSettingsActive = false;
    saving = false;
    itemId: number = 0;
    previewUrl?: string;
    selectedElement: AppBlockElement;
    selectedBlock: AppBlock;
    files: {[key: string]: File} = {image: null};
    selectedElementIndex: number;
    selectedBlockIndex: number;
    isNotified: boolean = false;
    selectedItemOptionsFields: AppBlockElement[] = [];
    copiedElements: AppBlockElement[] = [];
    selectedElementsList: string[] = [];

    subs = new Subscription();

    private dragSourceBlockIndex = -1;
    private dragSourceElementIndex = -1;

    newElementType: string = null;
    inputTypes: {name: AppBlockElementType, title: string, icon: string}[] = [
        {name: 'text-header', title: $localize `Text Header`, icon: 'bi-type-h1'},
        {name: 'text', title: $localize `Text`, icon: 'bi-fonts'},
        {name: 'button', title: $localize `Button`, icon: 'bi-app'},
        {name: 'input-text', title: $localize `Text Field`, icon: 'bi-input-cursor-text'},
        {name: 'input-hidden', title: $localize `Hidden Text Field`, icon: 'bi-input-cursor'},
        {name: 'input-textarea', title: $localize `Text Area`, icon: 'bi-textarea-resize'},
        {name: 'input-number', title: $localize `Number Field`, icon: 'bi-1-square'},
        {name: 'input-rating', title: $localize `Rating`, icon: 'bi-star'},
        {name: 'input-slider', title: $localize `Range Slider`, icon: 'bi-sliders'},
        {name: 'input-switch', title: $localize `Switch`, icon: 'bi-toggle-off'},
        {name: 'input-select', title: $localize `Select`, icon: 'bi-menu-button'},
        {name: 'input-tags', title: $localize `Tags`, icon: 'bi-tag'},
        {name: 'input-radio', title: $localize `Radio Buttons`, icon: 'bi-ui-radios'},
        {name: 'input-color', title: $localize `Color Picker`, icon: 'bi-palette'},
        {name: 'input-date', title: $localize `Calendar`, icon: 'bi-calendar3'},
        {name: 'input-file', title: $localize `Upload File`, icon: 'bi-upload'},
        {name: 'image', title: $localize `Image`, icon: 'bi-image'},
        {name: 'audio', title: $localize `Audio`, icon: 'bi-music-note-beamed'},
        {name: 'video', title: $localize `Video`, icon: 'bi-play-btn'},
        {name: 'image-comparison', title: $localize `Image comparison`, icon: 'bi-vr'},
        {name: 'input-chart-line', title: $localize `Line Chart`, icon: 'bi-graph-up'},
        {name: 'input-chart-pie', title: $localize `Pie Chart`, icon: 'bi-pie-chart'},
        {name: 'input-pagination', title: $localize `Pagination`, icon: 'bi-segmented-nav'},
        {name: 'status', title: $localize `Status Indicator`, icon: 'bi-check-circle'},
        {name: 'progress', title: $localize `Progress Indicator`, icon: 'bi-percent'},
        {name: 'table', title: $localize `Table`, icon: 'bi-table'},
        {name: 'input-select-image', title: $localize `Select image`, icon: 'bi-ui-checks-grid'},
        {name: 'user-subscription', title: $localize `User subscription`, icon: 'bi-cart-check'},
        // {name: 'user-payment', title: $localize `User payment`, icon: 'bi-wallet2'},
        {name: 'iframe', title: 'Iframe', icon: 'bi-window-dock'},
        {name: 'messages', title: $localize `Messages`, icon: 'bi-chat-dots'}
        // {name: 'crop-image', title: $localize `Crop image`, icon: 'bi-crop'}
    ];

    constructor(
        @Inject(LOCALE_ID) public locale: string,
        titleService: Title,
        cdr: ChangeDetectorRef,
        sanitizer: DomSanitizer,
        route: ActivatedRoute,
        router: Router,
        tokenStorageService: TokenStorageService,
        dataService: ApplicationService,
        apiService: ApiService,
        modalService: ModalService,
        routerEventsService: RouterEventsService,
        vkBridgeService: VkBridgeService,
        authService: AuthService,
        websocketService: WebsocketService,
        appPriceService: AppPriceService,
        private dragulaService: DragulaService
    ) {
        super(cdr, titleService, sanitizer, route, router, tokenStorageService, dataService, apiService,
            modalService, routerEventsService, vkBridgeService, authService, websocketService, appPriceService);
        dragulaService.createGroup('BLOCK_ELEMENTS', {
            removeOnSpill: false,
            moves: (el, container, handle) => {
                return handle.className.includes('app-element-drag-handle');
            },
            // accepts: (el, target, source, sibling) => {
            //     return target === source;
            // }
        });
        this.subs.add(dragulaService.drag('BLOCK_ELEMENTS')
            .subscribe(({ el, source }) => {
                (el as HTMLElement).classList.add('shadow-lg', 'bg-white', 'rounded-lg');
                this.dragSourceBlockIndex = parseInt((source as HTMLElement).getAttribute('data-block-index'), 10);
                this.dragSourceElementIndex = Array.from(source.children).indexOf(el as HTMLElement);
            })
        );
        this.subs.add(dragulaService.drop('BLOCK_ELEMENTS')
            .subscribe(({ el, target, source }) => {
                (el as HTMLElement).classList.remove('shadow-lg', 'bg-white', 'rounded-lg');

                const targetBlockIndex = parseInt((target as HTMLElement).getAttribute('data-block-index'), 10);
                const targetElementIndex = Array.from(target.children).indexOf(el as HTMLElement);
                const sourceBlockIndex = this.dragSourceBlockIndex;
                const sourceElementIndex = this.dragSourceElementIndex;
                this.dragSourceBlockIndex = -1;
                this.dragSourceElementIndex = -1;

                if (targetElementIndex === -1 || sourceBlockIndex < 0 || targetBlockIndex < 0) {
                    return;
                }

                // Revert dragula's direct DOM change so Angular renders from the updated model
                const refNode = source.children[sourceElementIndex] || null;
                source.insertBefore(el, refNode);

                const sourceBlock = this.data.blocks[sourceBlockIndex];
                const targetBlock = this.data.blocks[targetBlockIndex];
                if (sourceBlock && targetBlock) {
                    const [element] = sourceBlock.elements.splice(sourceElementIndex, 1);
                    targetBlock.elements.splice(Math.max(0, targetElementIndex), 0, element);
                }

                this.message = $localize `The element has been moved`;
                this.messageType = 'success';
                this.cdr.detectChanges();
            })
        );
        this.subs.add(dragulaService.cancel('BLOCK_ELEMENTS')
            .subscribe(() => {
                this.dragSourceBlockIndex = -1;
                this.dragSourceElementIndex = -1;
            })
        );
        this.subs.add(dragulaService.over('BLOCK_ELEMENTS')
            .subscribe((e) => {
                Array.from(e.container.querySelectorAll('.app-element-buttons')).forEach((el) => {
                    el.classList.add('hidden');
                });
            })
        );
        this.subs.add(dragulaService.out('BLOCK_ELEMENTS')
            .subscribe((e) => {
                e.el.classList.remove('shadow-lg', 'bg-white', 'rounded-lg');
                Array.from(e.container.querySelectorAll('.app-element-buttons')).forEach((el) => {
                    el.classList.remove('hidden');
                });
            })
        );

        if (window.sessionStorage.getItem('app_elements_copied')) {
            this.copiedElements = JSON.parse(window.sessionStorage.getItem('app_elements_copied'));
        }
    }

    get optionsTitle(): string {
        return this.selectedElement
            ? $localize `Element Options`
            : $localize `Block Options`;
    }

    override ngOnInit(): void {
        this.isLoggedIn = !!this.tokenStorageService.getToken();
        this.itemId = Number(this.route.snapshot.paramMap.get('id'));
        if ((!this.data.tabs || this.data.tabs.length === 0) && !this.previewMode) {
            this.addTab();
        }
        if (this.itemId) {
            this.getData();
        }
        this.route.queryParams
            .pipe(takeUntil(this.destroyed$))
            .subscribe((params: Params) => {
                if (!params['tab'] || this.data.appType === 'vibe_coding') {
                    return;
                }
                this.tabIndex = parseInt(params['tab']) - 1;
                this.checkExistenceTab();
                this.deleteEmptyBlockByGrid();
                this.addEmptyBlockByGrid(true);
                this.cdr.detectChanges();
            });
    }

    override getData(): void {
        this.loading = true;
        this.dataService.getItem(this.itemId)
            .pipe(takeUntil(this.destroyed$))
            .subscribe({
                next: (res) => {
                    this.data = res;
                    this.previewUrl = this.dataService.getPreviewUrl(res);
                    this.loading = false;
                    if (res.appType === 'vibe_coding') {
                        this.titleService.setTitle(`${res.name} - ${APP_NAME}`);
                        this.cdr.markForCheck();
                        return;
                    }
                    this.appPriceService.setBasePrice(this.data.pricePerUse);
                    this.data.blocks.forEach((block, blockIndex) => {
                        if (typeof block.tabIndex === 'undefined') {
                            block.tabIndex = 0;
                        }
                        if (typeof block.options.showLoading === 'undefined') {
                            block.options.showLoading = true;
                        }
                    });
                    this.createAppOptions();
                    this.cdr.detectChanges();
                },
                error: (err) => {
                    this.errorsObj = err;
                    this.loading = false;
                }
            });
    }

    override createAppOptions(): void {
        this.checkExistenceTab();
        this.data.blocks.forEach((block, blockIndex) => {
            if (typeof block.tabIndex === 'undefined') {
                block.tabIndex = 0;
            }
            block.elements.forEach((element) => {
                if (element.options?.inputApiUuid && !this.apiUuidsList.input.includes(element.options.inputApiUuid)) {
                    this.apiUuidsList.input.push(element.options.inputApiUuid);
                }
                this.getOutputMappings(element).forEach(({apiUuid}) => {
                    if (!this.apiUuidsList.output.includes(apiUuid)) {
                        this.apiUuidsList.output.push(apiUuid);
                    }
                });
            });
        });
        this.addEmptyBlockByGrid();
    }

    findEmptyBlocks(): AppBlock[] {
        return this.data.blocks.filter((item) => {
            const emptyElements = this.findEmptyElements(item);
            return emptyElements.length === item.elements.length && (item.tabIndex === -1 || item.tabIndex === this.tabIndex);
        });
    }

    findEmptyElements(block: AppBlock): AppBlockElement[] {
        return block.elements.filter((item) => {
            return ['empty', null].includes(item.type);
        });
    }

    findEmptyElementsIndexes(block: AppBlock): number[] {
        const indexes = [];
        block.elements.forEach((item, index) => {
            if (['empty', null].includes(item.type)) {
                indexes.push(index);
            }
        });
        return indexes;
    }

    deleteEmptyBlockByGrid(): void {
        const gridColumns = this.data.gridColumns;
        let emptyItems = this.findEmptyBlocks();
        // console.log('deleteEmptyBlockByGrid', gridColumns, emptyItems.length);
        if (emptyItems.length <= gridColumns) {
            return;
        }
        const index = this.data.blocks.findIndex((item) => {
            return item.elements.length === 0;
        });
        this.data.blocks.splice(index, 1);

        emptyItems = this.findEmptyBlocks();
        if (emptyItems.length < gridColumns) {
            this.deleteEmptyBlockByGrid();
        }
    }

    addEmptyBlockByGrid(clear: boolean = false): void {
        const gridColumns = this.data.gridColumns;
        let emptyBlocks = this.findEmptyBlocks();
        // console.log('addEmptyBlockByGrid', gridColumns, emptyBlocks.length);
        if (emptyBlocks.length >= gridColumns) {
            emptyBlocks.forEach(block => {
                if (clear) {
                    block.elements = [];
                }
                if (block.elements.length === 0) {
                    block.tabIndex = -1;
                }
            });
            this.cdr.markForCheck();
            return;
        }
        const newBlock = Object.assign({}, ApplicationService.getBlockDefaults(), {tabIndex: -1});
        this.data.blocks.push(newBlock);
        emptyBlocks = this.findEmptyBlocks();
        if (emptyBlocks.length < gridColumns) {
            this.addEmptyBlockByGrid();
        }
        if ((!this.data.tabs || this.data.tabs.length === 0) && !this.previewMode) {
            this.addTab();
        }
    }

    setValue(key: string, value: number): void {
        this.data[key] = value;
        if (key === 'gridColumns') {
            this.deleteEmptyElements();
            this.deleteEmptyBlockByGrid();
            this.addEmptyBlockByGrid();
        }
        this.cdr.detectChanges();
    }

    changeElementType(type: AppBlockElementType, element: AppBlockElement, index: number = 0, blockIndex: number = 0): void {
        element.type = type;
        this.onElementTypeUpdate(element, type, index, blockIndex);
        this.newElementType = null;
        this.cdr.markForCheck();
    }

    onItemClone(data: number[]): void {
        if (data.length < 2) {
            return;
        }
        const parentIndex = data[0];
        const elementIndex = data[1];
        const block = this.data.blocks[parentIndex];
        const element = block.elements[elementIndex];
        const insertIndex = elementIndex + 1;
        const elementCloned = this.cloneElements([element]);
        this.updateElementsNamesByIndex(elementCloned, parentIndex, insertIndex);
        elementCloned[0].options = {};

        block.elements.splice(insertIndex, 0, elementCloned[0]);
        this.cdr.markForCheck();
    }

    addElementAfter(data: number[]): void {
        if (data.length < 2) {
            return;
        }
        const parentIndex = data[0];
        const elementIndex = data[1];
        this.blockAddElement(parentIndex, elementIndex);
    }

    blockAddElement(blockIndex: number, previousIndex: number = -1): void {
        const block = this.data.blocks[blockIndex];
        const emptyElementsIndexes = this.findEmptyElementsIndexes(block);
        if (emptyElementsIndexes.length > 0) {
            emptyElementsIndexes.forEach((ind) => {
                if (ind < previousIndex) {
                    previousIndex--;
                }
            });
        }
        this.deleteEmptyElements();
        block.tabIndex = this.tabIndex;

        if (previousIndex === -1) {
            block.elements.push({type: null});
        } else {
            block.elements.splice(previousIndex + 1, 0, {type: null});
        }

        this.newElementType = null;

        this.deleteEmptyBlockByGrid();
        this.addEmptyBlockByGrid();
        this.cdr.markForCheck();
    }

    blockElementCancel(block: AppBlock): void {
        if (block.elements.length === 0) {
            return;
        }
        const elementIndex = block.elements.findIndex(item => {
            return item.type === null;
        });
        if (elementIndex > -1) {
            block.elements.splice(elementIndex, 1);
        }
        this.newElementType = null;
        this.deleteEmptyBlockByGrid();
        this.addEmptyBlockByGrid();
        this.cdr.markForCheck();
    }

    deleteEmptyElements(blockCurrent?: AppBlock): void {
        this.data.blocks.forEach((block) => {
            if (block !== blockCurrent) {
                block.elements.forEach((element, index, object) => {
                    if (['empty', null].includes(element.type)) {
                        object.splice(index, 1);
                    }
                });
            }
        });
    }

    updateBlock(block: AppBlock, index?: number): void {
        // console.log('updateBlock', block, index);
        this.addEmptyBlockByGrid();
    }

    onElementTypeUpdate(element: AppBlockElement, type: AppBlockElementType, index: number = 0, blockIndex: number = 0): void {
        if (!element.name) {
            Object.assign(element, ElementOptions.getBlockElementDefault(type));
        }
        element.name += `-${blockIndex + 1}-${index + 1}`;
        element.type = type;
        this.deleteEmptyBlockByGrid();
        this.addEmptyBlockByGrid();
    }

    showElementOptions(element: AppBlockElement, blockIndex: number, elementIndex: number): void {
        this.selectedElementIndex = elementIndex;
        this.selectedBlockIndex = blockIndex;
        this.selectedElement = element;
        this.selectedBlock = null;
        element.orderIndex = elementIndex;
        element.blockIndex = blockIndex;
        this.selectedItemOptionsFields = ElementOptions.createElementOptionsFields(element.type, element);
        this.isOptionsActive = true;
        this.cdr.detectChanges();
    }

    showBlockOptions(block: AppBlock, index: number, event?: MouseEvent): void {
        if (event) {
            event.preventDefault();
            event.stopPropagation();
        }
        if (!block.options) {
            block.options = ApplicationService.getBlockOptionsDefaults();
        }
        this.selectedBlockIndex = index;
        this.selectedItemOptionsFields = ApplicationService.createBlockOptionsFields(block.options, index, this.tabIndex);
        this.selectedBlock = block;
        this.selectedElement = null;
        this.isOptionsActive = true;
        this.cdr.detectChanges();
    }

    deleteElement(data: number[]): void {
        if (data.length < 2) {
            return;
        }
        const parentIndex = data[0];
        const elementIndex = data[1];
        const block = this.data.blocks[parentIndex];
        if (block.elements.length === 0) {
            return;
        }

        block.elements.splice(elementIndex, 1);
        this.deleteEmptyBlockByGrid();
        this.addEmptyBlockByGrid();
        this.cdr.detectChanges();
    }

    updateItemOptions(): void {
        if (this.selectedElement) {
            Object.assign(this.selectedElement, ApplicationService.fieldsToOptionsObject(this.selectedItemOptionsFields));
            let newItemIndex = this.selectedElement.orderIndex;
            if (this.selectedElement.orderIndex !== this.selectedElementIndex) {
                newItemIndex = this.updateElementOrder(this.selectedElementIndex, this.selectedElement.orderIndex, this.selectedBlockIndex);
            }
            if (this.selectedElement.type === 'input-pagination') {
                this.selectedElement.value = this.selectedElement.useAsOffset ? 0 : 1;
            }
            if (this.selectedElement.blockIndex !== this.selectedBlockIndex) {
                this.moveElementToBlock(newItemIndex, this.selectedBlockIndex, this.selectedElement.blockIndex);
            }
        }
        if (this.selectedBlock) {
            const options = ApplicationService.fieldsToOptionsObject(this.selectedItemOptionsFields);
            let newTabIndex = parseInt(options.tabIndex || '0');
            delete options.tabIndex;
            if (newTabIndex > this.data.tabs.length - 1) {
                newTabIndex = this.data.tabs.length - 1;
            }
            if (this.selectedBlock.tabIndex !== newTabIndex) {
                this.selectedBlock.tabIndex = newTabIndex;
                this.switchTab(newTabIndex);
            }
            Object.assign(this.selectedBlock.options, options);
            if (this.selectedBlock?.options?.orderIndex !== this.selectedBlockIndex) {
                this.updateBlockIndex(this.selectedBlockIndex, this.selectedBlock?.options?.orderIndex);
            }
        }
        this.selectedItemOptionsFields = [];
        this.selectedElement = null;
        this.selectedBlock = null;
        this.isOptionsActive = false;
        this.cdr.detectChanges();
    }

    updateElementOrder(currentIndex: number, newIndex: number, blockIndex: number): number {
        const currentBlock = this.data.blocks[blockIndex] || null;
        if (!currentBlock) {
            return currentIndex;
        }
        const elements = currentBlock.elements;
        newIndex = Math.max(0, newIndex);
        if (newIndex > elements.length - 1) {
            newIndex = elements.length - 1;
        }
        if (currentIndex === newIndex) {
            return currentIndex;
        }
        const deletedItems = elements.splice(currentIndex, 1);
        elements.splice(newIndex, 0, deletedItems[0]);
        return newIndex;
    }

    moveElementToBlock(currentIndex: number, blockIndex: number, targetBlockIndex: number): number {
        if (blockIndex === targetBlockIndex) {
            return currentIndex;
        }
        const currentBlock = this.data.blocks[blockIndex] || null;
        const targetBlock = this.data.blocks[targetBlockIndex] || null;
        if (!currentBlock || !targetBlock) {
            return currentIndex;
        }
        const element = currentBlock.elements[currentIndex] || null;
        if (!element) {
            return currentIndex;
        }
        const deletedItems = currentBlock.elements.splice(currentIndex, 1);
        let newIndex = Math.max(0, currentIndex);
        if (newIndex > targetBlock.elements.length - 1) {
            newIndex = targetBlock.elements.length - 1;
        }
        targetBlock.elements.splice(newIndex, 0, deletedItems[0]);
        return newIndex;
    }

    updateBlockIndex(currentIndex: number, nexIndex: number): void {
        const blocks = this.data.blocks;
        if (nexIndex > blocks.length - 1) {
            nexIndex = blocks.length - 1;
        }
        if (currentIndex === nexIndex) {
            return;
        }
        const deletedItems = blocks.splice(currentIndex, 1);
        blocks.splice(nexIndex, 0, deletedItems[0]);
    }

    cloneBlock(block: AppBlock): AppBlock {
        const tabIndex = block.tabIndex || 0;
        const options = Object.assign({}, block.options);
        const elements = block.elements.map(obj => ({...obj}));
        elements.forEach((element: AppBlockElement) => {
            element.options = Object.assign({}, element.options);
        });
        return {tabIndex, elements, options};
    }

    cloneElements(elements: AppBlockElement[]): AppBlockElement[] {
        return JSON.parse(JSON.stringify(elements));
    }

    updateElementsNamesByIndex(elements: AppBlockElement[], blockIndex: number, startElementIndex: number): void {
        elements.forEach((element, elementIndex) => {
            const nextElementIndex = startElementIndex + elementIndex;
            const indexSuffix = `${blockIndex + 1}-${nextElementIndex + 1}`;
            element.name = element.name?.replace(/-\d+-\d+$/, '') || element.type || 'element';
            element.name += `-${indexSuffix}`;
        });
    }

    appSettingsToggle(): void {
        this.isSettingsActive = !this.isSettingsActive;
    }

    editItemAI(): void {
        this.createAppOptions();
        const {initialPrompt, ...appData} = this.data;
        const initialData = {
            appData: JSON.parse(JSON.stringify(appData)),
            selectedApiList: [],
            initialPrompt
        };
        this.apiUuidsList.input.forEach((uuid) => {
            if (!initialData.selectedApiList.find(item => item.uuid === uuid)) {
                initialData.selectedApiList.push({uuid});
            }
        });
        this.apiUuidsList.output.forEach((uuid) => {
            if (!initialData.selectedApiList.find(item => item.uuid === uuid)) {
                initialData.selectedApiList.push({uuid});
            }
        });
        this.modalService.showDynamicComponent(this.viewRef, EditAppAiComponent, initialData)
            .pipe(take(1))
            .subscribe({
                next: (reason) => {
                    if (reason === 'submit') {
                        const resultJsonString = this.modalService.content.resultJsonString;
                        let newAppData: ApplicationItem = null;
                        try {
                            newAppData = JSON.parse(resultJsonString) as ApplicationItem;
                        } catch (error) {
                            console.log(error);
                        }
                        if (!newAppData) {
                            return;
                        }
                        if (!Array.isArray(newAppData.blocks)) {
                            return;
                        }
                        this.fillAppDataDefaults(newAppData);
                        const appId = this.data.id;
                        const appUuid = this.data.uuid;
                        const uuid_embed = this.data.uuid_embed;
                        const image = this.data.image;
                        const shared = this.data.shared;
                        const hidden = this.data.hidden;
                        const {appType, vibeRevision} = this.data;
                        Object.assign(this.data, newAppData, {
                            id: appId, uuid: appUuid, uuid_embed, image, shared, hidden, appType, vibeRevision,
                            initialPrompt: appId ? initialPrompt : initialPrompt || this.modalService.content.prompt
                        });
                        this.cdr.detectChanges();
                    }
                }
            });
    }

    private fillAppDataDefaults(appData: ApplicationItem): void {
        if (!Array.isArray(appData.blocks)) {
            return;
        }
        appData.blocks.forEach((block, blockIndex) => {
            this.fillBlockDefaults(block, blockIndex);
        });
    }

    private fillBlockDefaults(block: AppBlock, blockIndex: number): void {
        const blockDefaults = ApplicationService.getBlockDefaults();
        this.fillMissingProperties(block, blockDefaults);

        if (!block.options) {
            block.options = {};
        }
        this.fillMissingProperties(block.options, blockDefaults.options || {});

        const optionFields = ApplicationService.createBlockOptionsFields(block.options, blockIndex, block.tabIndex || 0);
        const optionDefaults = ApplicationService.fieldsToOptionsObject(optionFields);
        delete optionDefaults.tabIndex;
        this.fillMissingProperties(block.options, optionDefaults);

        if (!Array.isArray(block.elements)) {
            block.elements = [];
        }
        block.elements.forEach((element) => {
            this.fillElementDefaults(element);
        });
    }

    private fillElementDefaults(element: AppBlockElement): void {
        if (!element?.type) {
            return;
        }

        const elementDefaults = ElementOptions.getBlockElementDefault(element.type);
        this.fillMissingProperties(element, elementDefaults);

        const optionFields = ElementOptions.createElementOptionsFields(element.type, element);
        const optionDefaults = ApplicationService.fieldsToOptionsObject(optionFields);
        delete optionDefaults.blockIndex;
        delete optionDefaults.orderIndex;
        delete optionDefaults.enabled;
        this.fillMissingProperties(element, optionDefaults);

        if (!element.options) {
            element.options = {};
        }
    }

    private fillMissingProperties<T extends object>(target: T, defaults: Partial<T>): void {
        Object.keys(defaults).forEach((key) => {
            const typedKey = key as keyof T;
            if (target[typedKey] !== undefined && target[typedKey] !== null) {
                return;
            }
            target[typedKey] = this.cloneDefaultValue(defaults[typedKey]) as T[keyof T];
        });
    }

    private cloneDefaultValue<T>(value: T): T {
        if (Array.isArray(value)) {
            return [...value] as T;
        }
        if (value && typeof value === 'object') {
            return {...value};
        }
        return value;
    }

    cloneItem(): void {
        const initialData = {
            message: $localize `Are you sure you want to clone this application?`,
            isActive: true
        };
        this.modalService.showDynamicComponent(this.viewRef, ConfirmComponent, initialData)
            .pipe(take(1))
            .subscribe({
                next: (reason) => {
                    if (reason === 'confirmed') {
                        this.loading = true;
                        this.dataService.cloneItem(this.data.uuid)
                            .pipe(takeUntil(this.destroyed$))
                            .subscribe({
                                next: (res) => {
                                    this.router.navigate(['apps', 'personal']);
                                    this.cdr.detectChanges();
                                },
                                error: (err) => {
                                    if (err.detail) {
                                        this.message = err.detail;
                                        this.messageType = 'error';
                                    }
                                    this.loading = false;
                                    this.saving = true;
                                    this.cdr.detectChanges();
                                }
                            });
                    }
                }
            });
    }

    override findButtonElement(targetApiUuid: string, blockIndex?: number): AppBlockElement {
        if (!targetApiUuid) {
            return null;
        }
        const buttons = [];
        this.data.blocks.forEach((block, index) => {
            if (typeof blockIndex === 'number' && blockIndex !== index) {
                return;
            }
            block.elements.forEach((element) => {
                if (element.options?.inputApiUuid === targetApiUuid && element.type === 'button') {
                    buttons.push(element);
                }
            });
        });
        return buttons.length > 0 ? buttons[0] : null;
    }

    validateData(): boolean {
        // Elements with an input action selected, but no button
        const elementsOrphan = [];
        this.data.blocks.forEach((block) => {
            block.elements.forEach((element) => {
                if (!element.options?.inputApiUuid) {
                    return;
                }
                const inputApiUuid = element.options?.inputApiUuid;
                const buttonElement = this.findButtonElement(inputApiUuid);
                if (!buttonElement) {
                    elementsOrphan.push(element);
                }
            });
        });

        if (elementsOrphan.length > 0 && !this.isNotified) {
            const initialData = {
                message: $localize `You have selected an input action for the element, but have not added a button to submit the data to the API. In this case, the API will be called automatically when the element receives a value. Are you sure you want to continue?`,
                isLargeFontSize: false,
                isActive: true
            };
            this.modalService.showDynamicComponent(this.viewRef, ConfirmComponent, initialData)
                .pipe(take(1))
                .subscribe({
                    next: (reason) => {
                        if (reason === 'confirmed') {
                            this.isNotified = true;
                            this.saveData(true);
                        }
                    }
                });
            return false;
        }
        return true;
    }

    saveData(confirmed = false): void {
        if (!this.data.name) {
            this.messageType = 'error';
            this.message = $localize `Enter Application Name`;
            return;
        }

        if (!this.validateData() && !confirmed) {
            return;
        }

        const data = Object.assign({}, this.data, {language: this.locale});
        data.shared = data.shared || false;
        data.hidden = data.hidden || false;
        let blocks = data.blocks.map(obj => (this.cloneBlock(obj)));
        blocks = blocks.filter((block) => {
            const emptyElements = this.findEmptyElements(block);
            block.elements = block.elements.filter((el) => {
                return el.type;
            });
            return block.elements.length > emptyElements.length;
        });
        blocks.forEach((block) => {
            block.elements.forEach((element) => {
                if (element.type === 'input-date' && element.useDefault) {
                    element.value = null;
                }
            });
        });
        data.blocks = blocks;
        this.message = '';
        this.errorsObj = {};
        this.loading = true;
        this.saving = true;
        this.cdr.detectChanges();

        const formData = this.dataService.creteFormData(data, this.files);
        const itemId = data.id || 0;
        const isNewItem = !data.id;

        this.dataService.updateItem(formData, itemId)
            .pipe(takeUntil(this.destroyed$))
            .subscribe({
                next: (res) => {
                    this.itemId = res.id;
                    this.data.id = this.itemId;
                    this.data.uuid = res.uuid;
                    this.data.language = res.language;
                    this.data.image = res.image;
                    this.files['image'] = null;
                    this.previewUrl = this.dataService.getPreviewUrl(res);
                    this.loading = false;
                    this.saving = false;
                    this.message = $localize `Saved successfully.`;
                    this.messageType = 'success';
                    this.cdr.detectChanges();
                    if (isNewItem) {
                        this.navigateToEdit(this.data.id);
                    }
                },
                error: (err) => {
                    this.errorsObj = err;
                    this.message = err?.image?.[0] || $localize `Please correct the errors.`;
                    this.messageType = 'error';
                    this.loading = false;
                    this.saving = false;
                    this.cdr.detectChanges();
                }
            });
    }

    navigateToEdit(appItemId: number): void {
        this.router.navigate(['apps', 'edit', String(appItemId)]);
    }

    elementActionSelect(element: AppBlockElement, blockIndex: number, actionType: 'input'|'output' = 'input'): void {
        if (!element.options) {
            element.options = {};
        }
        const initialData = {
            selectedUuid: actionType === 'input' ? element.options.inputApiUuid : element.options.outputApiUuid,
            selectedFieldName: actionType === 'input' ? element.options.inputApiFieldName : element.options.outputApiFieldName,
            selectedFieldType: actionType === 'input' ? element.options.inputApiFieldType : element.options.outputApiFieldType,
            elementType: element.type,
            queryParameterName: element.options.queryParameterName || '',
            note: actionType === 'input' ? (element.note || '') : (element.noteOutput || ''),
            actionType
        };
        if (!initialData.selectedUuid) {
            const index = this.data.blocks[blockIndex].elements.findLastIndex((item) => {
                return actionType === 'input' ? item.options?.inputApiUuid : item.options?.outputApiUuid;
            });
            if (index > -1) {
                initialData.selectedUuid = actionType === 'input'
                    ? this.data.blocks[blockIndex].elements[index].options.inputApiUuid
                    : this.data.blocks[blockIndex].elements[index].options.outputApiUuid;
            }
        }
        this.modalService.showDynamicComponent(this.viewRef, AppActionComponent, initialData)
            .pipe(take(1))
            .subscribe({
                next: (reason) => {
                    if (reason === 'submit') {
                        if (actionType === 'input') {
                            element.options.inputApiUuid = this.modalService.content.selectedFieldName !== null
                                ? this.modalService.content.selectedApi?.uuid
                                : null;
                            element.options.inputApiFieldName = this.modalService.content.selectedFieldName;
                            element.options.inputApiFieldType = this.modalService.content.selectedFieldType;
                        } else {
                            element.options.outputApiUuid = this.modalService.content.selectedUuid;
                            element.options.outputApiFieldName = this.modalService.content.selectedFieldName;
                            element.options.outputApiFieldType = this.modalService.content.selectedFieldType;
                            element.options.queryParameterName = this.modalService.content.queryParameterName;
                        }
                    }
                    this.cdr.detectChanges();
                }
            });
        this.cdr.detectChanges();
    }

    deleteErrorMessages(name: string) {
        if (this.errorsObj[name]) {
            delete this.errorsObj[name];
        }
        this.cdr.detectChanges();
    }

    onPreviewSwitch(): void {
        if (!this.previewMode) {
            this.data.blocks.forEach((block) => {
                this.clearElementsValues(block);
            });
            this.cdr.detectChanges();
            return;
        }
        this.createAppOptions();
        if ((!this.data.tabs || this.data.tabs.length === 0) && !this.previewMode) {
            this.addTab();
        }
    }

    onTabMouseEnter(event: MouseEvent, index: number): void {
        if (index + 1 === this.data.tabs.length) {
            return;
        }
        const buttons = Array.from((event.target as HTMLElement).querySelectorAll('button'));
        if (buttons.length >= 2) {
            buttons[1].classList.remove('hidden');
        }
    }

    onTabMouseLeave(event: MouseEvent, index: number): void {
        const buttons = Array.from((event.target as HTMLElement).querySelectorAll('button'));
        if (buttons.length >= 2) {
            buttons[1].classList.add('hidden');
        }
    }

    addTab(index: number = -1): void {
        if (!this.data.tabs) {
            this.data.tabs = [];
        }
        const baseName = $localize `Tab`;
        let newTabIndex = index + 1;
        if (index === -1) {
            const tabName = baseName + ' ' + (this.data.tabs.length + 1);
            this.data.tabs.push(tabName);
            newTabIndex = this.data.tabs.length - 1;
        } else {
            this.data.tabs.splice(index + 1, 0, baseName);
        }

        this.data.tabs.forEach((tabName, index) => {
            if (tabName.startsWith(baseName)) {
                this.data.tabs[index] = baseName + ' ' + (index + 1);
            }
        });

        this.data.blocks.forEach(block => {
            if (block.tabIndex >= newTabIndex) {
                block.tabIndex++;
            }
        });

        this.cdr.markForCheck();
        this.switchTab(newTabIndex);
    }

    removeTab(confirmed: boolean = false): void {
        if (!this.data?.tabs || this.data?.tabs.length <= 1) {
            return;
        }
        if (!confirmed) {
            this.confirm($localize `Are you sure you want to delete the tab with all fields?`)
                .then(() => {
                    this.removeTab(true);
                });
            return;
        }

        const tabIndex = this.tabIndex;
        this.data?.tabs.splice(this.tabIndex, 1);

        const blocks = this.data.blocks.filter((block) => {
            return block.tabIndex !== tabIndex;
        });
        blocks.forEach((block) => {
            if (block.tabIndex < tabIndex) {
                return;
            }
            if (block.tabIndex > tabIndex) {
                block.tabIndex--;
                return;
            }
        });
        this.data.blocks = blocks;

        if (this.data?.tabs.length - 1 < this.tabIndex) {
            this.switchTab(this.tabIndex - 1);
        }
        this.cdr.markForCheck();
    }

    editTab(): void {
        if (!this.data.tabs[this.tabIndex]) {
            return;
        }
        const initialData = {
            currentValue: this.data.tabs[this.tabIndex]
        };
        this.modalService.showDynamicComponent(this.viewRef, RenameComponent, initialData)
            .pipe(take(1))
            .subscribe({
                next: (reason) => {
                    if (reason === 'submit') {
                        this.data.tabs[this.tabIndex] = this.modalService.content.currentValue;
                    }
                }
            });
    }

    onElementSelected(value: string): void {
        this.selectedElementsList.push(value);
    }

    onElementUnSelected(value: string): void {
        const index = this.selectedElementsList.indexOf(value);
        if (index === -1) {
            return;
        }
        this.selectedElementsList.splice(index, 1);
    }

    onActionSelected(event: Event): void {
        const selectEl = event.target as HTMLInputElement;
        const action = selectEl.value;
        selectEl.value = '';
        this.messageType = 'success';

        const selectedData = [];
        this.selectedElementsList.forEach(value => {
            const tmp = value.split('-');
            const blockIndex = parseInt(tmp[0], 10);
            const elementIndex = parseInt(tmp[1], 10);
            if (!this.data.blocks[blockIndex]) {
                return;
            }
            if (!selectedData[blockIndex]) {
                selectedData[blockIndex] = [];
            }
            selectedData[blockIndex].push(elementIndex);
        });

        switch (action) {
            case 'copy':
            case 'cut':
                this.copiedElements = [];
                selectedData.forEach((ids, blockIndex) => {
                    if (!this.data.blocks[blockIndex]) {
                        return;
                    }
                    const block = this.data.blocks[blockIndex];
                    this.copiedElements = [...this.copiedElements, ...block.elements.filter((_, index) => ids.includes(index))];
                    this.copiedElements = JSON.parse(JSON.stringify(this.copiedElements));
                    if (action === 'cut') {
                        ApplicationService.deleteBlockElementsByIndexArr(block, ids);
                    }
                });
                window.sessionStorage.setItem('app_elements_copied', JSON.stringify(this.copiedElements));
                if (action === 'copy') {
                    this.message = $localize `:@@elementsCopiedSuccess:Selected elements successfully copied to clipboard.`;
                } else if (action === 'cut') {
                    this.message = $localize `:@@elementsCutSuccess:Selected elements successfully cut to clipboard.`;
                }
                break;
            case 'paste_before':
            case 'paste_after':
                const tmp = this.selectedElementsList[0].split('-');
                const blockIndex = parseInt(tmp[0], 10);
                const elementIndex = parseInt(tmp[1], 10);
                const block = this.data.blocks[blockIndex];
                if (!block || this.copiedElements.length === 0) {
                    return;
                }
                const pastedElements = this.cloneElements(this.copiedElements);
                pastedElements.forEach(element => {
                    element.options = {};
                });
                const insertIndex = action === 'paste_before' ? elementIndex : elementIndex + 1;
                this.updateElementsNamesByIndex(pastedElements, blockIndex, insertIndex);
                block.elements.splice(insertIndex, 0, ...pastedElements);
                break;
        }
        // Clear selection
        this.selectedElementsList = [];
        Array.from(document.querySelectorAll('.element-select-checkbox')).forEach(element => {
            (element as HTMLInputElement).checked = false;
        });
        this.cdr.detectChanges();
    }

    confirm(message: string): Promise<void> {
        return new Promise((resolve, reject) => {
            const initialData = {
                message: message,
                isActive: true
            };
            this.modalService.showDynamicComponent(this.viewRef, ConfirmComponent, initialData)
                .pipe(take(1))
                .subscribe({
                    next: (reason) => {
                        if (reason === 'confirmed') {
                            resolve();
                        } else {
                            reject();
                        }
                    }
                });
        });
    }

    override ngOnDestroy(): void {
        super.ngOnDestroy();
        this.subs.unsubscribe();
        this.dragulaService.destroy('BLOCK_ELEMENTS');
    }
}
