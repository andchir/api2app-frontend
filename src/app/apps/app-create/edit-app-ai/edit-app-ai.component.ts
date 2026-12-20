import {ChangeDetectorRef, Component, EventEmitter, OnDestroy, OnInit, Output} from '@angular/core';
import {NgIf} from '@angular/common';

import {
    catchError,
    concat,
    debounceTime,
    distinctUntilChanged, firstValueFrom,
    map,
    Observable,
    of,
    Subject,
    takeUntil,
    tap
} from 'rxjs';
import {filter, switchMap, take} from 'rxjs/operators';
import {NgxTippyModule} from 'ngx-tippy-wrapper';

import {SharedModule} from '../../../shared.module';
import {ApiItem} from '../../../apis/models/api-item.interface';
import {ApiService} from '../../../services/api.service';
import {PendingJob} from '../../../services/assistant-generation';
import {ApplicationService} from '../../../services/application.service';
import {ApplicationItem} from '../../models/application-item.interface';
import {AiAssistantAnimationComponent} from "../a-assistant-animation/ai-assistant-animation.component";

@Component({
    selector: 'app-import-application',
    imports: [
        NgIf,
        SharedModule,
        NgxTippyModule,
        AiAssistantAnimationComponent
    ],
    templateUrl: './edit-app-ai.component.html'
})
export class EditAppAiComponent implements OnInit, OnDestroy {

    @Output() close: EventEmitter<string> = new EventEmitter<string>();
    loading: boolean = false;
    loadingMain: boolean = false;
    errorMessage: string = '';
    prompt: string = '';
    initialPrompt?: string;
    readonly styles = [
        {id: 'minimal', name: $localize`:@@VibeStyleMinimal:Minimalism`},
        {id: 'modern', name: $localize`:@@VibeStyleModern:Modern`},
        {id: 'glass', name: $localize`:@@VibeStyleGlass:Frosted glass`},
        {id: 'pastel', name: $localize`:@@VibeStylePastel:Pastel`},
        {id: 'brutalism', name: $localize`:@@VibeStyleBrutalism:Neo-brutalism`},
        {id: 'editorial', name: $localize`:@@VibeStyleEditorial:Editorial`},
    ];
    selectedStyle = this.styles[0].id;
    selectedUuid: string | null = null;
    appData: ApplicationItem;
    vibeAppId: number | null = null;
    vibeRevision: string | null = null;
    selectedApiList: Partial<ApiItem>[] = [];
    selectedApi: ApiItem;
    items$: Observable<ApiItem[]>;
    resultJsonString: string = '';
    workingState: 'greetings'|'thinking'|'idea'|'working'|'done'|null = 'greetings';
    workingStateVisible = true;
    pendingJob: PendingJob | null = null;
    searchInput$ = new Subject<string>();
    destroyed$: Subject<void> = new Subject();
    private greetingTimer: ReturnType<typeof setTimeout>;
    private closeTimer: ReturnType<typeof setTimeout>;

    get showStyles(): boolean {
        return !!this.vibeAppId && !this.vibeRevision;
    }

    constructor(
        protected cdr: ChangeDetectorRef,
        protected dataService: ApiService,
        private applicationService: ApplicationService
    ) {
    }

    ngOnInit(): void {
        this.loadItems();
        if (!this.vibeAppId) {
            this.loadApiItemsDetails()
                .then((items) => {
                    this.loadingMain = false;
                    if (items) {
                        items.forEach((item) => {
                            const {id, name, uuid} = item;
                            const selectedApiItem = this.selectedApiList.find(selectedApi => selectedApi.uuid === uuid);
                            if (selectedApiItem) {
                                Object.assign(selectedApiItem, {id, name, uuid});
                            }
                        });
                    }
                    this.cdr.detectChanges();
                })
                .catch((err) => {
                    console.log(err);
                    this.loadingMain = false;
                });
        }
        this.greetingTimer = setTimeout(() => {
            this.workingStateVisible = false;
            this.cdr.detectChanges();
        }, 3000);
    }

    loadApiItemsDetails(): Promise<any> {
        const selectedApiList = this.selectedApiList.filter((item) => {
            return !item.name;
        });
        if (this.selectedApiList.length === 0) {
            return Promise.resolve(null);
        }
        this.loadingMain = true;
        const promises = [];
        selectedApiList.forEach((item) => {
            promises.push(firstValueFrom(this.dataService.getItemByUuidShared(item.uuid)));
        });
        return Promise.all(promises);
    }

    private loadItems() {
        this.items$ = concat(
            of([]),
            this.searchInput$.pipe(
                takeUntil(this.destroyed$),
                distinctUntilChanged(),
                filter(input => !!input),
                debounceTime(700),
                tap(() => this.loading = true),
                switchMap(term => this.dataService.searchItems(term).pipe(
                    map(res => res.results),
                    catchError(() => of([])),
                    tap(() => {
                        this.loading = false;
                        this.cdr.detectChanges();
                    })
                ))
            )
        );
    }

    onSearchCleared(): void {
        this.selectedUuid = '';
        this.selectedApi = null;
        this.loadItems();
    }

    onApiSelected(): void {
        if (!this.selectedUuid || this.selectedApiList.some(item => item.uuid === this.selectedUuid)) {
            this.cdr.detectChanges();
            return;
        }
        this.loading = true;
        this.cdr.detectChanges();
        this.dataService.getItemByUuid(this.selectedUuid)
            .pipe(takeUntil(this.destroyed$))
            .subscribe({
                next: (res) => {
                    const {id, name, uuid} = res;
                    this.selectedApiList.push({id, name, uuid});
                    this.loading = false;
                    this.cdr.detectChanges();
                },
                error: (err) => {
                    console.log(err);
                    this.loading = false;
                }
            });
    }

    removeSelectedApi(index: number) {
        this.selectedApiList.splice(index, 1);
    }

    submit(): void {
        if (!this.prompt.trim() || this.loadingMain) {
            return;
        }
        clearTimeout(this.greetingTimer);
        this.errorMessage = '';
        this.loadingMain = true;
        this.workingState = 'thinking';
        this.workingStateVisible = true;
        this.cdr.detectChanges();

        const apiUuidList = this.selectedApiList.map(item => item.uuid);
        const showProgress = (job: PendingJob) => {
            this.pendingJob = job;
            this.cdr.detectChanges();
        };
        const request$: Observable<{result: string} | {vibeRevision: string}> = this.vibeAppId
            ? this.applicationService.editVibeApp(
                this.vibeAppId, this.prompt.trim(), apiUuidList, showProgress, this.showStyles ? this.selectedStyle : undefined
            )
            : this.dataService.editByAi(this.prompt, this.appData, apiUuidList, showProgress);
        request$
            .pipe(takeUntil(this.destroyed$))
            .subscribe({
                next: (res) => {
                    this.pendingJob = null;
                    if ('vibeRevision' in res) {
                        this.vibeRevision = res.vibeRevision;
                    } else {
                        this.resultJsonString = res.result || '';
                    }
                    this.workingState = 'done';
                    this.cdr.detectChanges();

                    this.closeTimer = setTimeout(() => this.closeModal('submit'), this.vibeAppId ? 0 : 2500);
                },
                error: (err) => {
                    this.pendingJob = null;
                    this.errorMessage = err?.code === 'input_token_limit_exceeded'
                        ? $localize`:@@AssistantInputTokenLimit:The request contains ${err.input_tokens}:TOKEN_COUNT: input tokens. The limit is ${err.max_input_tokens}:TOKEN_LIMIT:. Shorten the request or contact an administrator.`
                        : this.localizeServerMessages(err?.error || err?.detail || $localize `Error.`);
                    this.loadingMain = false;
                    this.workingState = null;
                    this.workingStateVisible = false;
                    this.cdr.detectChanges();
                }
            });
    }

    localizeServerMessages(errorMessage: string): string {
        if (errorMessage === 'Daily usage limit exceeded.') {
            errorMessage = $localize`Daily usage limit exceeded.`;
        }
        if (errorMessage === 'The assistant reached the response token limit.') {
            return $localize`:@@AssistantOutputTokenLimit:The AI assistant reached the response token limit. Try splitting the task into smaller parts.`;
        }
        if (errorMessage === 'Insufficient funds.') {
            errorMessage = $localize `Insufficient funds.`;
        }
        return errorMessage;
    }

    closeModal(reason = 'close'): void {
        this.close.emit(reason);
    }

    ngOnDestroy(): void {
        clearTimeout(this.greetingTimer);
        clearTimeout(this.closeTimer);
        this.destroyed$.next();
        this.destroyed$.complete();
    }

    protected readonly $localize = $localize;
}
