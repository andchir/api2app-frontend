import { Component, Inject, LOCALE_ID, OnInit } from '@angular/core';
import { NavigationEnd, NavigationStart, Router } from '@angular/router';

import { BehaviorSubject } from 'rxjs';

import { TokenStorageService } from './services/token-storage.service';
import { AuthService } from './services/auth.service';
import { User } from './apis/models/user.interface';
import { ApplicationService } from './services/application.service';

import { environment } from '../environments/environment';
const APP_IMAGE_URL = environment.appLogoUrl;
const APP_NAME = environment.appName;

@Component({
    selector: 'app-root',
    templateUrl: './app.component.html',
    styleUrls: ['./app.component.scss'],
    standalone: false
})
export class AppComponent implements OnInit {

    userSubject$: BehaviorSubject<User>;
    isLoggedIn = false;
    isMobileMenuActive = false;
    isSharedPageUrl = false;
    isPersonalPageUrl = false;
    navigationLoading = false;
    languagesList: {name: string, title: string}[];
    appLogoUrl: string = APP_IMAGE_URL;
    appName: string = APP_NAME;

    constructor(
        @Inject(LOCALE_ID) public locale: string,
        private router: Router,
        private tokenStorageService: TokenStorageService,
        private authService: AuthService
    ) {
        this.userSubject$ = this.authService.userSubject;
        this.isSharedPageUrl = this.isApplicationView(window.location.pathname);
        router.events
            .subscribe((e) => {
                if (e instanceof NavigationStart) {
                    this.navigationLoading = true;
                }
                if (e instanceof NavigationEnd) {
                    // initFlowbite();
                    this.isSharedPageUrl = this.isApplicationView(e.urlAfterRedirects);
                    this.isPersonalPageUrl = e.url.includes('/apps/personal') || e.url.includes('/apis/personal');
                    this.navigationLoading = false;
                    this.isMobileMenuActive = false;
                }
            });
        this.languagesList = ApplicationService.getLanguagesList();
    }

    private isApplicationView(url: string): boolean {
        return /\/(?:shared|embed|apps\/view)\//.test(url.split(/[?#]/)[0]);
    }

    ngOnInit(): void {
        // initFlowbite();
        this.isLoggedIn = !!this.tokenStorageService.getToken();

        if (this.isLoggedIn) {
            this.userSubject$.next(this.tokenStorageService.getUser());
        }
    }

    navigateLogout(event?: MouseEvent) {
        if (event) {
            event.preventDefault();
        }
        this.authService.navigateLogout();
    }

    mobileMenuToggle(event?: MouseEvent): void {
        if (event) {
            event.preventDefault();
        }
        this.isMobileMenuActive = !this.isMobileMenuActive;
    }
}
