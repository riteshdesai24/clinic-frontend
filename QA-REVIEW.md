# Clinic frontend review · 16 December 2026

**Release decision — hold deployment.** The client builds and its local tests exercise simulated workflows. The deployment still needs a valid PrimeUI browser license, staging verification and backend access checks. The backend project was consulted for response shapes and was left unchanged.

## Evidence

- Migrated Angular 17 to Angular 22.3.3 with Angular CLI 22.3.1, PrimeNG 22.1.6, TypeScript 6.0.3, FullCalendar 6.1.22 and Node 24.24.0. npm peer resolution and the installed dependency tree were checked. The full npm audit reported zero known findings on this run. That result covers the npm advisory database only.
- Angular template, injection and input access checks are enabled. Full TypeScript strict mode is still off. TypeScript lint passed. The production build produced 858.34 kB of initial assets against the existing 1 MB warning budget. Sass warns about legacy imports and functions.
- All 63 Vitest tests passed across seven files. Examples include interrupted patient attachments, invalid login and contact formats, appointment selection on invoices, exact minor-unit addition, reversed insurance dates, missing payment confirmation and repeated callbacks.
- All 173 Playwright scenarios passed. Chrome runs against compiled local files with API requests intercepted, service workers blocked and synthetic identities. It checks navigation, visible content, page exceptions, Angular error logs and viewport overflow. Some cases also assert specific behavior, such as posting the correct patient data, dismissing the mobile menu with Escape and displaying validation errors. An empty list fixture does not exercise every action on populated records.
- The desktop viewport is 1440 × 900. Mobile and tablet scenarios use 360 × 800 and 768 × 1024. These are Chrome viewport sizes. They do not establish compatibility with real iOS devices, Safari or Firefox.

## Changed behavior

- Clinic login and privileged administration use separate role checks. The public administrator registration route now directs to sign-in. Login credentials are tab-scoped and old persistent session values are cleared. The API still needs to enforce identity, authorization and clinic isolation. Session storage is accessible to JavaScript.
- Only clinic features are exposed in production routing. Template showcases, dummy CRUD pages and the theme configuration drawer are excluded. The demo sources remain for reference and are outside the shipped Angular program.
- Optional phone and email fields can stay blank. Supplied phones must contain at least seven digits within a maximum of 15 characters, with supported punctuation. The maximum follows the local patient API. Confirm the same rule for all intended regions and staff records. Required text rejects whitespace. Monetary amounts are validated to two decimal places. Invoice rows require a selected treatment and positive price.
- Failed patient document uploads retain the saved ID so retrying does not create a second patient. Old requests no longer replace invoice choices after the selected patient changes. Payment activation needs an explicit successful server response with the matching plan and valid dates.
- The browser tests did not connect to live authentication, email, patient storage, payment services or production clinic records. No release was deployed.

## Code quality

**Overall frontend rating — 8/10.** These are engineering judgments by area. They reflect the code reviewed and evidence above. They are not measured test coverage or a certification of every line.

| Area | Score | Remaining work |
| --- | --- | --- |
| Framework, build and dependencies | 9/10 | Resolve Sass deprecations and verify licensed deployment output. |
| Authentication and sessions | 8/10 | Check server authorization and revocation, including cross-tab behavior. |
| Patient and staff workflows | 8/10 | Exercise document handling, edits and role changes with persisted fixtures. |
| Dashboard, attendance and appointments | 8/10 | Verify time zones, overlapping bookings, shift boundaries and role permissions. |
| Invoices, treatments and insurance | 8/10 | Reconcile posted amounts, appointment links, imported records and downloaded PDFs. |
| Membership and checkout | 8/10 | Test sandbox orders, failure reconciliation and callback retries. |
| Superadmin | 7/10 | Verify administrative writes and imports against a disposable test tenant. |
| Mobile UI and accessibility | 8/10 | Check keyboard flow, screen readers and physical devices across browsers. |
| Architecture and typing | 7/10 | Split long components and the broad AuthService into typed domain services. Enable strict TypeScript incrementally. |
| Test automation | 8/10 | Add integration coverage with a real staging API and enforce it in CI. |

## Release checks

1. Build with a valid browser license and confirm that the warning is gone. Check the deployed security headers, API URL, rollback and monitoring without patient data.
2. Use isolated staging clinics with synthetic patients. Confirm access controls for reads, writes, file downloads, reports, exports, billing and admin actions. Confirm that the API rejects invalid inputs independently of browser validation.
3. Save, edit and reload a patient, retry an attachment, schedule and reschedule an appointment, record treatment and issue an invoice. Reconcile the totals and test a spreadsheet round trip.
4. Use an email sandbox for account recovery and a payment test account for success, failure, cancellation and duplicate callbacks. Check stored membership dates and invoice availability after sign-in.
5. Review every high-risk form with representative values and real devices. The local checks cover shared rules and selected flows, not every field permutation or third-party service.
