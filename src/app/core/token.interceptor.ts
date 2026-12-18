import { MembershipAccessService } from './membership-access.service';
import { environment } from 'src/environments/environment';
import { Router } from '@angular/router';
import { clearSession, sessionRole } from './session';
import { Injectable } from '@angular/core';
import { HttpErrorResponse, HttpEvent, HttpHandler, HttpInterceptor, HttpRequest, HttpResponse } from '@angular/common/http';
import { MessageService } from 'primeng/api';
import { Observable, throwError } from 'rxjs';
import { catchError, tap } from 'rxjs/operators';

@Injectable()
export class TokenInterceptor implements HttpInterceptor {
    constructor(private messageService: MessageService, private router: Router, private membership: MembershipAccessService) {}

    intercept(req: HttpRequest<any>, next: HttpHandler): Observable<HttpEvent<any>> {
        const url = new URL(req.url, document.baseURI);
        if (url.origin !== new URL(environment.apiUrl).origin || !url.pathname.startsWith('/api/')) {
            return next.handle(req);
        }
        const publicRequest = /^\/api\/(auth|founder)\/(login|register|forgot-password|reset-password)(\/|$)/.test(url.pathname);
        // Sign-in, sign-up and recovery forms report their own outcome inline; a toast would repeat it.
        const inlineErrors = publicRequest;
        const inlineSuccess = /^\/api\/auth\/(forgot-password|reset-password)(\/|$)/.test(url.pathname);
        const token = publicRequest ? null : sessionStorage.getItem('token');
        const request = token
            ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
            : req;

        return next.handle(request).pipe(
            tap((event) => {
                if (event instanceof HttpResponse && !inlineSuccess) {
                    const message = this.getSuccessMessage(event.body);
                    if (message) {
                        this.messageService.add({
                            severity: 'success',
                            summary: 'Success',
                            detail: message
                        });
                    }
                }
            }),
            catchError((error: HttpErrorResponse) => {
                if (error.status === 403 && error.error?.code === 'TRIAL_EXPIRED'
                    && token && token === sessionStorage.getItem('token')) {
                    // Several dashboard requests can expire together. Show the renewal page once.
                    if (!this.membership.status().expiredTrial) {
                        this.membership.expireTrial();
                        void this.router.navigateByUrl('/pages/membership', { replaceUrl: true });
                    }
                    return throwError(() => error);
                }
                if (error.status === 401 && token && token === sessionStorage.getItem('token')) {
                    const login = '/auth/login';
                    clearSession();
                    void this.router.navigateByUrl(login, { replaceUrl: true });
                }
                if (!inlineErrors) this.messageService.add({
                    severity: 'error',
                    summary: 'Error',
                    detail: this.getErrorMessage(error)
                });
                return throwError(() => error);
            })
        );
    }

    private getSuccessMessage(body: any): string | null {
        return this.asMessage(body?.message) || this.asMessage(body?.data?.message);
    }

    private getErrorMessage(error: HttpErrorResponse): string {
        if (!error.status) return 'Unable to reach the server. Check your connection and try again.';
        if (error.status >= 500) return 'The service is temporarily unavailable. Please try again.';
        const body = error.error;
        return this.asMessage(body?.message)
            || this.asMessage(body?.error?.message)
            || this.asMessage(body?.error)
            || this.asMessage(body?.errors)
            || 'The request could not be completed.';
    }

    private asMessage(value: unknown): string | null {
        if (typeof value === 'string' && value.trim()) {
            return value;
        }

        if (Array.isArray(value)) {
            const messages = value
                .map((item) => typeof item === 'string' ? item : item?.message)
                .filter((item): item is string => typeof item === 'string' && !!item.trim());
            return messages.length ? messages.join(', ') : null;
        }

        return null;
    }
}
