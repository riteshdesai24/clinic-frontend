import { registerLocaleData } from '@angular/common';
import localeEnIn from '@angular/common/locales/en-IN';
import { enableProdMode } from '@angular/core';
import { platformBrowser } from '@angular/platform-browser';

import { AppModule } from './app/app.module';
import { environment } from './environments/environment';

// Retire persistent credentials from earlier builds before reading session state.
for (const key of ['token', 'user', 'clinic']) localStorage.removeItem(key);

// Support email links targeting /reset-password/:token or /auth/reset-password/:token under HashLocationStrategy.
if (typeof window !== 'undefined' && !window.location.hash && /^\/(auth\/)?reset-password(\/|$)/.test(window.location.pathname)) {
  window.location.replace(`${window.location.origin}/#${window.location.pathname}${window.location.search}`);
}

registerLocaleData(localeEnIn);

if (environment.production) {
  enableProdMode();
}

platformBrowser().bootstrapModule(AppModule)
  .catch(err => console.error(err));
