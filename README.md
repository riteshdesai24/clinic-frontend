# Clinic frontend

Angular 22 clinic management frontend with PrimeNG, FullCalendar and reactive forms. The application uses hash routing. Start at `/#/landing`, `/#/auth/login` or `/#/superadmin/login`.

## Local setup

Use Node 24.24.0 as pinned in `.nvmrc`. Chrome is required for browser tests. The lockfile pins the SheetJS package from the publisher's CDN, so installation needs access to that host and the npm registry.

```sh
npm ci
npm start
```

Open http://localhost:4200/. Development uses the API configured in `src/environments/environment.ts`, currently http://localhost:3000. Use synthetic records in an isolated development clinic. The standalone browser tests do not need this server.

## Checks

| Command | Purpose |
| --- | --- |
| `npm run lint` | ESLint checks on TypeScript under src |
| `npm test` | Angular CLI Vitest tests with jsdom |
| `npm run e2e` | Build with production settings and run the intercepted Playwright Chrome suite |
| `npm audit` | Check the locked dependency graph against npm advisories |
| `npm run build` | Compile to dist/clinic-frontend |

For mobile screenshots, set `CLINIC_SCREENSHOTS` to an existing output directory when running the browser suite. The screenshots contain synthetic fixtures only.

## Deployment

The production API is selected through `src/environments/environment.prod.ts`. Check this setting before a staging build. Use `npm run build` so the postbuild script runs. Configure `PRIMEUI_LICENSE_KEY` in the build environment with a valid [PrimeUI browser license](https://primeng.org/installation). It is embedded in generated HTML and readable by browsers. Never supply a private server credential here. For local development export the same browser key before running `npm start`. Restart after changing the key. The generated `src/index.local.html` is ignored by Git. Direct `ng serve` uses the original index without the key.

Publish only the generated dist/clinic-frontend directory. Netlify header and route rules live in netlify.toml. Verify equivalent rules when hosting elsewhere. Do not ship the local browser fixtures.

See [QA review](QA-REVIEW.md) for observed results, changed behavior and remaining release checks.
