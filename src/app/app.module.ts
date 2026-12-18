import { BrowserModule } from '@angular/platform-browser';
import { provideZoneChangeDetection } from '@angular/core';
import { providePrimeNG } from 'primeng/config';
import { PastelClinicPreset } from './core/pastel-theme';
import { NgModule } from '@angular/core';
import { HashLocationStrategy, LocationStrategy } from '@angular/common';
import { provideHttpClient, withInterceptorsFromDi, HTTP_INTERCEPTORS } from '@angular/common/http';
import { TokenInterceptor } from './core/token.interceptor';
import { AppComponent } from './app.component';
import { AppRoutingModule } from './app-routing.module';
import { NotfoundComponent } from './demo/components/notfound/notfound.component';
import { MessageService } from 'primeng/api';
import { ToastModule } from 'primeng/toast';

@NgModule({
    declarations: [
        AppComponent, NotfoundComponent
    ],
    imports: [
        BrowserModule,
        AppRoutingModule,
        ToastModule,
    ],
    providers: [
        { provide: LocationStrategy, useClass: HashLocationStrategy },
        { provide: HTTP_INTERCEPTORS, useClass: TokenInterceptor, multi: true },
        provideZoneChangeDetection(),
        provideHttpClient(withInterceptorsFromDi()),
        providePrimeNG({
            // Filled from PRIMEUI_LICENSE_KEY by scripts/primeui-license.cjs at build time.
            license: document.querySelector<HTMLMetaElement>('meta[name="primeui-license"]')?.content,
            ripple: true, theme: { preset: PastelClinicPreset, options: { darkModeSelector: '.clinic-dark' } }
        }),
        MessageService
    ],
    bootstrap: [AppComponent]
})
export class AppModule { }
