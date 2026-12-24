# Implementation Roadmap — Suto Cafe Multi-Franchise & Multi-Cafe SaaS

**Workspace:** `c:\Users\visha\Desktop\Project\Project 1\Cafora`  
**Date:** December 6, 2026  
**Rule:** Phase 1 ends here for approval. No application source code or database scripts are modified until approved.

---

## Phase-by-Phase Execution Plan

### Phase 1 — Complete Existing Project Analysis (CURRENT — COMPLETED)
- **Deliverables:** `EXISTING_PROJECT_AUDIT.md`, `CURRENT_DATABASE_AUDIT.md`, `EXISTING_FEATURE_INVENTORY.md`, `SECURITY_AUDIT.md`, `PROPOSED_ARCHITECTURE.md`, `IMPLEMENTATION_ROADMAP.md`, `RISK_REGISTER.md`, `OPTIONAL_FEATURES_EVALUATION.md`.
- **Gate:** User review & explicit approval before Phase 2/4 implementation begins.

### Phase 2 & 4 — New Supabase Project & Database Schema From Scratch (`supabase/migrations/01..22`)
- **Objective:** Build the normalized multi-tenant PostgreSQL schema, indexes, triggers, `SECURITY DEFINER` RPCs, strict RLS policies, storage bucket policies, and `MASTER_DATABASE_SETUP.md`.
- **Files Created:** `supabase/migrations/01_extensions_and_enums.sql` through `22_database_verification.sql`, `MASTER_DATABASE_SETUP.md`, `CHANGELOG.md`, `FEATURE_IMPLEMENTATION_TRACKER.md`.
- **Dependencies:** New Supabase project created (completely separate from production).
- **Verification Gate:** Execute all 22 SQL scripts on the new Supabase project; run `22_database_verification.sql` and direct SQL RLS isolation tests (`anon`, `staff`, `cafe_admin`, `franchise_admin`, `master_admin`).
- **Rollback Strategy:** Numbered transactional migrations; non-destructive soft-archive strategies (`archived_at`) for business records; never run `DROP`/`TRUNCATE` against live data.

### Phase 5 — Production Authentication, Edge Functions & Security Hardening
- **Objective:** Replace hardcoded password/fallback auth with Supabase Auth, role/membership resolution (`get_my_auth_context`), account suspension checks, password reset, and Edge Function `admin-provision-user` for secure admin/staff account creation & password resets.
- **Files Affected:** `src/services/supabaseClient.ts` (remove original production defaults), `src/services/authService.ts`, `src/pages/admin/AdminLoginPage.tsx`, `supabase/functions/admin-provision-user/index.ts`, `.env.example`, `src/vite-env.d.ts`.
- **Dependencies:** Phase 4 Auth tables & RLS active.
- **Verification Gate:** Verify login for all 4 roles, invalid credentials, suspended user/franchise/cafe blocking, password reset email trigger, logout, and zero hardcoded secrets in `dist/`.

### Phase 3 — Dynamic Table & Token-Based QR Management
- **Objective:** Remove the hardcoded 10-table limit; implement dynamic `cafe_tables` CRUD, opaque `qr_token` generation, QR regeneration/revocation, active-order warning when reducing/archiving tables, customizable QR card branding, bulk/single PNG download, and A4 print pagination.
- **Files Affected:** `src/hooks/useTable.ts`, `src/components/TableQRCard.tsx`, `src/pages/admin/QRCodesPage.tsx`, new `src/services/tableQrService.ts`, new `src/components/admin/TablesAndQRTab.tsx`.
- **Dependencies:** `cafe_tables`, `qr_codes`, `cafe_settings`, `resolve_qr_menu_context` RPC, `plan_features.max_tables_per_cafe`.
- **Verification Gate:** Generate 5, 10, 25, and >25 tables (when permitted by model); verify plan limit enforcement; regenerate & revoke QR tokens; confirm old QR rejects new orders while preserving historical orders.

### Phase 6 — Preserve & Upgrade Existing Customer & Cafe Features
- **Objective:** Migrate all existing customer and Cafe Admin services to tenant-scoped RPCs & strict RLS while fixing verified bugs and preserving UX:
  - Customer Menu, Category Nav, Cart (cafe-scoped `sessionStorage`), Customer Info (unified phone validation), `create_order` RPC (accurate error handling, local IST order numbers, dynamic cafe WhatsApp URL + `"noopener,noreferrer"`), `get_customer_orders` RPC, Ready Modal (no timer churn).
  - Dynamic Rewards (`RewardsPage.tsx` rendering `reward_activities` dynamically instead of hardcoded Visits 1–3; `RewardsAdminTab` decomposed and powered by atomic RPCs; IST date fix).
  - Sales Reports (`SalesReportTab` & `salesReportService` scoped to `cafe_id`, dynamic cafe name, fixed PDF multi-page `summaryTop`, fixed null guard, full Excel formula sanitization, dynamic imports for `exceljs`/`jspdf`).
  - Cafe Admin Live Dashboard (modular tabs, Supabase Realtime filtered by `cafe_id`, looping MP3 alarm, notification panel, midnight auto-reset, safe `clearAllOrders` replacement).
- **Files Affected:** `src/customer/*`, `src/components/*`, `src/pages/admin/AdminDashboardPage.tsx`, `src/services/*`, `src/utils/*`, `src/hooks/*`, `src/types/*`.
- **Dependencies:** Phase 4 RPCs & Phase 5 Auth.
- **Verification Gate:** Full functional verification of all 16 existing features under multi-cafe isolation.

### Phase 7 & 8 — Level 1 (Master Admin), Level 2 (Franchise Admin), Level 3 (Cafe Admin + Staff) & Customization
- **Objective:** Build the complete role-based multi-tenant UI:
  - **Shared App Shell & Lazy Router (`src/App.tsx`):** Role-gated routes, loading/empty/error states, confirmation dialogs, permission-denied screens, mobile/tablet/desktop responsive sidebar layout.
  - **Level 1 Master Admin Portal (`src/pages/master/*`):** Franchise CRUD (create/edit/suspend/archive/assign model/assign admin/reset access), Franchise Model & Feature Matrix CRUD, Global Analytics (non-PII), System Notifications & Activity Logs.
  - **Level 2 Franchise Admin Portal (`src/pages/franchise/*`):** Cafe CRUD (create/edit/deactivate/archive/assign Cafe Admin/permitted feature config within model), Franchise Performance Dashboard & Multi-Cafe Reports.
  - **Level 3 Cafe Admin Additions:** Cafe Branding & Settings tab (name, logo upload, colors, WhatsApp, opening hours, QR branding), Staff Management (permissions per module), Cafe Activity Logs.
- **Dependencies:** Phase 4–6.
- **Verification Gate:** Role matrix tests verifying horizontal & vertical isolation across Master, Franchise A/B, Cafe A1/A2/B1, and permission-restricted Staff.

### Phase 9 & 11 — Data Isolation, Realtime Automation & Performance Audit
- **Objective:** End-to-end verification of Supabase Realtime subscriptions, database triggers (table occupancy, quotas, activity logs), lazy-loaded chunk sizes, removal of N+1 / full-table 4s polling, and safe `localStorage` usage.
- **Verification Gate:** Inspect `vite build` chunk sizes (customer QR route dramatically reduced); verify zero cross-tenant data leakage via UI & direct PostgREST/SQL queries.

### Phase 10 — Automated Testing Suite
- **Objective:** Install and run Vitest, React Testing Library, Playwright, and Supabase/PostgreSQL RLS integration tests covering Auth (A), Franchises (B), Cafes (C), Dynamic Tables/QR (D), Existing Customer/Cafe Features (E), Mandatory Tenant Isolation (F), and Data Integrity (G).
- **Verification Gate:** 100% pass rate on TypeScript (`tsc --noEmit`), Vitest unit/integration tests, PostgreSQL RLS tests, and Playwright E2E flows.

### Phase 12 & 13 — Separate Deployment & Final Documentation
- **Objective:** Configure separate GitHub repo, separate Vercel project (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` for new Supabase project), dev/test/prod environment separation, and produce all 15 final documentation files (`FINAL_ARCHITECTURE.md` through `BACKUP_AND_RECOVERY_GUIDE.md`) plus Phase 14 acceptance sign-off.
