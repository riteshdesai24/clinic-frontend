import { afterEach, beforeEach, vi } from 'vitest';

// jsdom has no layout engine. Playwright covers real PrimeNG tab sizing.
beforeEach(() => {
    if (typeof ResizeObserver === 'undefined') {
        vi.stubGlobal('ResizeObserver', class {
            observe() {}
            unobserve() {}
            disconnect() {}
        });
    }
});
afterEach(() => vi.unstubAllGlobals());
