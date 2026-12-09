# Pension Point — UI Enhancement & Multi-Corporation Configurability Plan

> **Status:** Pre-implementation plan (no code changes yet)  
> **Date:** 2026-12-09  
> **Scope:** Aligning the enhanced UI artifact (`TMC Pension Cell / Pension Point v4.2` screenshot) with the production `pention-point` monorepo (`apps/web`, `packages/ui`, `apps/api`, `packages/shared`, `db/migrations`) and scaling tenant configurability across multiple municipal corporations (e.g., Thane, Kolhapur, Jaipur, and others).

---

## 1. Executive Summary & Architectural Stance

1. **One Shared Schema, Not Divergent Databases:**  
   Every corporation should NOT get a custom database schema. Keep the existing **shared PostgreSQL schema + Row-Level Security (`tenant_id` + `app.tenant_id`)** model (`db/migrations/0001_tenancy.sql`, `apps/api/src/tenancy/tenant-db.service.ts`), with optional dedicated single-tenant hosting using the *same* schema (`docs/03-multi-tenancy-and-configuration.md`). Corporation-specific differences belong in **versioned configuration and typed custom-attribute schemas**, not schema forks.
2. **Lift the Single-State Assumption (`D-16`) if Onboarding Outside Maharashtra (e.g., Jaipur):**  
   `CLAUDE.md` (`D-16`) and `seed/rules/maharashtra-mcs-1982.v0.json` currently assume Maharashtra only. Because `tenants.baseline_id` (`db/migrations/0200_config.sql`) already links a tenant to a `baselines` row, supporting Rajasthan (Jaipur) alongside Maharashtra (TMC, KMC) only requires allowing multiple statutory baselines (e.g., `maharashtra-mcs-1982`, `rajasthan-rsr`) and selectable language packs (`en`/`mr`, `en`/`hi`).
3. **Adopt the Artifact's UX Polish Without Prototype Shortcuts:**  
   The uploaded UI artifact delivers strong visual hierarchy, scannability, and action density. Bring its layout and components into `@pp/ui` and `apps/web` backed by **server-side pagination, aggregated summary endpoints, and real PostgreSQL/BullMQ workflows**—while removing mock/client-storage shortcuts and keeping AI strictly out of Phase 1–3 decision paths (`CLAUDE.md` §2.9).

---

## 2. Gap Analysis: UI Artifact Screenshot vs Current Build

| Area | UI Artifact (`v4.2` Screenshot) | Current Build (`apps/web`, `packages/ui`, `apps/api`) | Plan |
|---|---|---|---|
| **Shell & Chrome** | Dark brand-navy left sidebar with grouped nav (`Main`, `Records`, `Configuration`), count badges (`5`, `3`), demo/FY/roll footer (`Reset demo data`). Clean top utility bar with global search, `EN / मराठी` toggle, WhatsApp/bell alerts, user initials + role pill. | `AppShell` (`packages/ui/src/components/app-shell.tsx`) puts brand color on the top header and renders a plain white sidebar without footer metadata, global search, or notification icons. | Upgrade `AppShell` with a branded-sidebar + clean-topbar layout driven by `--brand-*` CSS tokens (`brandingToCssVars`) and WCAG AA contrast validation. |
| **Dashboard Greeting & CTAs** | `"Good morning, Snehal"`, daily summary subtitle, top-right CTAs (`Verify life certificates`, `+ New pension case`). | Generic `PageHeader` (`"Dashboard"`), separate `"Clerk intake"` box (`dashboard.tsx`). | Replace with role-aware greeting + contextual subtitle + primary/secondary quick actions. |
| **KPI Cards** | 5 equal-width stat cards with icons & actionable sub-labels (`Cases with me`, `Returned by HOD`, `Documents to verify`, `Life certificates to verify`, `December bill`). | 5 generic `StatCard`s without icons or actionable drilldown links; no `Documents to verify` or `LC to verify` counts. | Add `GET /api/v1/dashboard/summary` to compute role-scoped KPI counts in SQL without fetching full lists; link each card to filtered views. |
| **Work Queue Cards** | Shows avatar/initials, name, case no + dept + category, **inline return reason**, status chip, and **SLA days-left progress bar**. | `QueueRow` (`dashboard.tsx`) shows only `caseNo`, `employeeName`, `status`, `stageName`, `slaDueAt`. | Extend `GET /api/v1/cases?view=queue` DTO with `lastReturnReason` and `slaProgress` (`slaStatus` + days remaining) and render rich queue cards. |
| **Retiring Soon Widget** | `"Retiring soon, no case yet (Next 6 months)"` with one-click `Initiate` button. | Not implemented (`employees` module from `CLAUDE.md` §4 is missing). | Build `employees` module (employee master + Excel import, Story `1.8`) and expose `GET /api/v1/employees/retiring-soon` with pre-filled `/cases/new?employeeId=...`. |
| **Assistant Suggestions** | `"Assistant suggestions (AI · Illustrative)"` flagging unsigned nomination form & approaching retirement delay. | Not implemented; `CLAUDE.md` §2.9 forbids AI in Phases 1–3. | Render a `"System checks & alerts"` card driven by **deterministic rule checks** (missing mandatory docs, approaching retirement SLA risk, duplicate bank account flags). Reserve AI badge for Phase 4. |
| **Sidebar Pages Missing in Web/API** | `Grievance desk`, `Retirement pipeline`, `WhatsApp log`, `Reports centre`, `Audit trail`. | `/imports`, `/adjustments`, `/reports` hit `[...placeholder]/page.tsx`. `AuditController` (`GET /api/v1/audit-events`) has no web UI; `requests`, `employees`, `notifications` modules are absent. | Build UI + API slices progressively (see Phase 3 & 4 below), starting with `/audit` viewer (API already exists) and `/reports`. |
| **Global Search** | Header search input: `"Search name, PPO or case number"`. | No global search bar or API endpoint. | Add `GET /api/v1/search?q=...` scoped by tenant + user permissions (cases, pensioners, employees). |
| **Sign-in & Demo Role Picker (`(auth)`)** | 50/50 split-screen: dark-brand left panel with corporation title, `"Choose a demo role"` 2×2 cards (`Admin`, `Commissioner`, `Clerk`, `HOD`) + audit/2FA footer; clean light right panel with Sign-in card. | Centered single-column `max-w-md` card under a top brand bar (`apps/web/app/(auth)/layout.tsx`, `login-flow.tsx`). | Upgrade `(auth)/layout.tsx` + `LoginFlow` to the 50/50 split-screen layout. Show demo role cards **only** when `tenant.status !== "LIVE"`, pre-filling username only (never bundling passwords or bypassing Argon2id/MFA/lockout; omit toy client CAPTCHA). |

---

## 3. Configurable Multi-Corporation Architecture ("Different Considerations & Attributes")

To onboard any municipal corporation (Thane, Kolhapur, Jaipur, etc.) without code forks:

### 3.1 Multi-State Statutory Baselines & Locale Packs
- **Baselines:** Keep `baselines` (`maharashtra-mcs-1982`, future `rajasthan-rsr`, etc.) as versioned rule + rate-table + default-intake bundles. Every tenant references one `baseline_id` and adopts/overrides rules via `gr_adoptions` and `tenant_resolutions`.
- **Language & Terminology Packs:** Make supported locales configurable per tenant (e.g., `["en", "mr"]` for Maharashtra, `["en", "hi"]` for Rajasthan) and configure local org unit labels (`"Prabhag Samiti"` vs `"Zone"` vs `"Ward"`) in `tenant_profile` / `offices`.

### 3.2 Dynamic Custom Attributes Layer (Beyond Fixed `INTAKE_FIELDS`)
Currently, `packages/shared/src/intake-config.ts` defines a fixed registry of ~63 fields (`INTAKE_FIELDS`). While visibility, mandatory-by-category, and EN/MR labels are already configurable in `intake_configs`, corporations with extra attributes (e.g., Jaipur-specific service/pay/ward attributes) need data-driven fields:
1. **Tenant Attribute Schema (`custom_field_definitions` or extended `intake_configs.custom_fields`):**
   - `key` (namespaced e.g. `custom.jaipur_ward_zone_code`), `section` (`personal | service | pay | family | bank | case | pensioner`), `dataType` (`text | number | date | select | boolean`), `options[]` (EN/HI/MR), `mandatoryFor[]`, `regex`, `showInList`, `searchable`.
2. **Storage (`JSONB` + GIN index where needed):**
   - Add `custom_attributes jsonb NOT NULL DEFAULT '{}'` on `case_profile`, `employees`, and `pensioners`, validated dynamically at the API boundary using a Zod builder generated from the tenant's published attribute schema.
3. **Rule & Workflow Integration:**
   - Expose `case.custom.*` and `employee.custom.*` as allowlisted roots in `packages/workflow-engine/src/jsonlogic.ts` so conditional approval stages can branch on corporation-specific attributes.
   - Expose `custom.*` variables to `packages/doc-templates` Handlebars view-models.

### 3.3 Remove Remaining Hardcoded Tenant Assumptions
- Replace `LOGOS = { TMC, KMC }` in `apps/web/lib/tenant.ts` with tenant-configured `logoUrl` / S3-proxied branding asset from `GET /api/v1/tenant`.
- Move `TENANT_TIMEZONE = "Asia/Kolkata"` in `apps/api/src/audit/audit-query.service.ts` to `tenant_profile.timezone`.
- Bind `GR_INTAKE_REQUIREMENTS` in `apps/api/src/cases/case-intake.service.ts` to `GrService` so adopted GRs enforce dynamic document/field requirements.

---

## 4. Production Scale & Technical Hardening (Moving Beyond Limited Demo Data)

1. **Server-Side Pagination, Sorting & Filtering:**
   - Replace full-table fetches on `/cases`, `/cases/all`, `/pensioners`, `/roll/[id]`, and `/admin/users` with cursor/keyset or paginated queries (`?page=&pageSize=&search=&status=&dept=`) backed by PostgreSQL indexes.
   - Keep `DataTable` (`packages/ui/src/components/data-table.tsx`) server-driven (`manualPagination`, `manualSorting`, `manualFiltering`).
2. **Eliminate Client-Side State Divergence & Demo Coupling:**
   - Remove the `sessionStorage` fallback (`apps/web/app/(staff)/pensioners/pensioner-local-patches.ts`) for non-demo flows so all LC/hold mutations are strictly server-persisted and audited.
   - Gate `DemoModule` UI controls (`Reset demo data`, `Load demo`) strictly on `tenant.status !== "LIVE"` and `config.import` permission (matching the API guard).
3. **Close Known Defects Found in Baseline Audit Before New Feature Work:**
   - **Lint:** Fix unused `cycleYear` (`apps/api/src/pensioners/pensioners.repository.ts:99`) and unused `createContext` (`packages/ui/src/components/field.tsx:4`).
   - **UI `Field` accessibility:** Render `hint` alongside `error` in `packages/ui/src/components/field.tsx:120-135` so `aria-describedby` `hintId` always resolves (fixes `@pp/ui` test).
   - **Watermark & i18n:** Fix `watermarkFor(false)` returning `null` (`packages/doc-templates/src/index.ts:6`) and restore `"draftSample": "DRAFT / SAMPLE"` in `apps/web/messages/en.json:3`.
   - **Stale unit tests:** Update `packages/workflow-engine/src/engine.test.ts` to match TMC v3 9-stage workflow (or pin a dedicated test fixture alongside live `tmc.json` validation), and reconcile `apps/api/src/auth/auth.config.test.ts` with the intended `AUTH_MFA_DISABLED` policy.
   - **Security/Audit:** Replace `AuditViewGuard` (`apps/api/src/audit/audit-view.guard.ts`) with `@RequirePermissions("audit.view")` + `PermissionGuard` so unauthorized audit queries emit `access.denied` audit events; verify `AUTH_MFA_DISABLED` cannot silently stay disabled in production.

---

## 5. Phased Implementation Roadmap

### Phase 0 — Stabilize Current Baseline (1–2 days)
- Fix the 2 ESLint errors, 4 failing unit-test suites (`@pp/ui`, `@pp/doc-templates`, `@pp/workflow-engine`, `auth.config.test.ts`), and `en.json` `draftSample`.
- Switch `AuditController` to `PermissionGuard` (`audit.view`).
- Run full CI checks (`pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm test:e2e`).

### Phase 1 — Design System & Shell Upgrade (`@pp/ui` + `apps/web`)
- Refactor `AppShell` to match the artifact's dark-brand sidebar + top utility bar layout (with collapsible sections, nav count badges, tenant/FY/roll footer, language pill, and responsive drawer).
- Add header **Global Search** (`GET /api/v1/search`), notification/alert popover, and user profile menu.
- Upgrade `Dashboard` (`apps/web/app/(staff)/dashboard.tsx`) with `GET /api/v1/dashboard/summary`, 5 KPI cards, rich `My work queue` cards (inline return reason + SLA progress bar), and deterministic `"System checks & alerts"` panel.

### Phase 2 — Multi-Corporation Configurability & Scale
- Add `custom_field_definitions` + `custom_attributes` JSONB support across `packages/shared`, `db/migrations`, `cases`, `pensioners`, and `apps/web` dynamic form/detail renderers + `/admin/intake` UI.
- Support multiple statutory baselines (`baselines`) and tenant-configured logo/timezone/locale lists (`en`/`mr`/`hi`).
- Convert `/cases/all`, `/pensioners`, and `/roll/[id]` to server-side pagination/filtering; remove `pensioner-local-patches.ts` `sessionStorage` fallback.

### Phase 3 — Complete Missing Artifact Modules & PDF Worker
- **`Audit trail` UI (`/audit`):** Wire UI page to existing `GET /api/v1/audit-events` with filters and CSV/Excel export (`audit.view`).
- **`employees` module & `"Retirement pipeline"` (Story `1.8`):** Employee master, Excel import via `apps/worker` BullMQ, and `"Retiring soon, no case yet"` dashboard widget + one-click case initiation.
- **`doc-templates` + `apps/worker` PDFs (Story `1.13`):** Handlebars templates (EN/MR/HI), Noto Sans / Devanagari PDF rendering via Playwright, MinIO/S3 storage, SHA-256 verification URL, and DRAFT watermark.
- **`adjustments`, `requests` (Grievance desk), `reports` (Reports centre), and `notifications` (WhatsApp/SMS/Email log):** Replace `[...placeholder]` routes with full modules.
