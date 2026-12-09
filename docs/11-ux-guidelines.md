# 11 — UX Guidelines

Reference prototype (TMC, clickable): https://claude.ai/artifact/CZwi45iyVcjBD5ZkZCyfmh. It shows the agreed information architecture: home page, role sign-in, role dashboards, case list, case detail with stage tracker and checklist, manual entry form, import, pensioners and LC provider panel, requests, monthly pension bill with "What changed from last month", arrears and recoveries register, reports, and the pensioner mobile app in a phone frame. Use it for layout and flow, not as code.

## 1. Principles
1. **One screen, one job.** Queues show only what needs action. The case view shows sections in the order the approver checks them.
2. **Show the change.** Every monthly screen opens with "What changed from last month" (counts and amounts by reason), with "changed only" as the default filter.
3. **Explain numbers.** Every computed amount can expand to show its formula, inputs and rule revision.
4. **Never lose work.** Autosave drafts; warn before leaving with unsaved edits.
5. **Plain language, bilingual.** Marathi and English toggle; official terms with tooltips (glossary).
6. **Seniors first (app).** 18px+ base text, large buttons, high contrast, minimal typing, English default with Marathi one tap away (D-15), voice-friendly labels.

## 2. Layout & Global UI Standard (staff web)
All screens across `(staff)`, `(admin)`, `(platform)`, and `(auth)` follow one unified standard anchored in `@pp/ui`:
- **Shell (`AppShell`):** Branded dark-surface left sidebar (`bg-brand text-on-brand`) with grouped sections (`Main`, `Records`, `Admin`), count badges, active translucent pill (`bg-white/15`), and bottom environment/tenant footer (`DEMO / DRAFT / SAMPLE` when non-live). Paired with a light utility top bar (`bg-surface border-b border-line`) carrying quick search, `EN / मराठी` segmented pill, queue alert bell badge, user initials pill (`name`, `role`, `designation`), and sign-out action.
- **Canvas & Cards:** Warm ivory canvas (`--brand-bg: #F6F4EE` default) with crisp white elevated cards (`rounded-xl border border-line bg-surface shadow-xs`) and `BrandPanel` section frames.
- **KPI Tiles (`StatCard`):** Top-right tinted rounded-lg icon badge (`iconTone`), large `tabular-nums` metric, and concise semantic bottom hint (`hintTone`).
- **Tables (`DataTable`):** Contained in `rounded-xl` card frames with subtle uppercase sticky headers (`bg-sunken/50`), inline toolbar search, column chooser, and roving-tabindex keyboard navigation.
- **Dashboard:** Time-aware greeting + date/queue summary + quick CTAs; 5-card KPI strip (`xl:grid-cols-5`); rich work queue rows (initials avatar, case no + dept + category, inline return callout, dot-pill `StatusChip`, SLA days-left + progress bar); and deterministic rule-based **System checks & alerts** panel (Phases 1–3 never use AI in the decision path).
- **Auth (`(auth)`):** 50/50 split-screen tenant portal (dark-brand left panel with non-LIVE demo role username selector + security footer; light right panel with sign-in form and 6-digit segmented `OtpInput` for MFA).
- **Left nav by role:** Dashboard · My queue · New case · Cases · Pensioners & LC · Monthly pension bill · Arrears & recoveries · Import · Reports · (Admin).
- **Case detail:** header (case no., name, category, stage chip, source chip Manual/Imported, days in stage), stage tracker, then section cards (Employee & service · Bank · Family/nominees · Documents · Calculation sheet), with the right panel showing "Your action" (checklist, remark, buttons) and the audit trail.

## 3. Admin portal
- Setup checklist for go-live (progress bar).
- Workflow designer: linear stage cards with drag-reorder; side panel for assignee, actions, checklist, SLA, condition (expression builder with validation); "Simulate" and "Publish" (needs a checker).
- Rules workbench: list of parameters with the current value, source (Baseline/Tenant), GR ref and effective dates; "New revision" form; what-if calculator.
- Template editor: code view plus live preview with a sample case; EN/MR tabs.

## 4. Theming per tenant
Design tokens (CSS variables) are set from tenant branding: `--brand-primary`, `--brand-accent`, `--brand-ink`, logo. Default (TMC prototype): navy `#0A3A5E`, blue `#0A6BA8`, yellow `#F5C518`, saffron `#E8792B`, background `#F6F4EE`; font Hind / Noto Sans Devanagari. Contrast must pass AA for any tenant colours (validate on save).

## 5. Status chips (consistent everywhere)
Draft (grey) · With <stage> (blue) · Returned (saffron) · Overdue (red outline) · Authorized/Active (green) · Rejected (red) · Held/Detached (amber) · Imported (yellow) · Manual (grey).

## 6. Forms
- Sectioned tabs that mirror the ZP case form (Form · Basic · Pay & Service · Family · Recovery · Checklist · Calculation), with a completeness indicator per tab.
- Inline validation; the error summary lists links to fields.
- Date inputs accept DD/MM/YYYY typing plus a picker.
- Auto-calculations shown live (QS, average pay, calc preview), clearly labelled "preview".

## 7. Mobile app
Tabs: Home · Certificate · Slips · Requests (+ Documents, Grievance, My details). The retiring-employee mode shows the case tracker with the office holding the file and the days. All amounts show credited/in-process status.
