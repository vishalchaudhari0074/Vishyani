# Risk Register — Multi-Franchise & Multi-Cafe SaaS Transformation

**Workspace:** `c:\Users\visha\Desktop\Project\Project 1\Cafora`  
**Date:** December 6, 2026  

Every risk below documents all 7 required fields: affected file(s), current implementation, existing problem, proposed change, risk of modification, dependencies, and testing requirements.

---

### RISK-01 (CRITICAL): Cross-Tenant Data & PII Leakage via Open RLS
- **File Name:** `supabase/schema.sql` (lines 139–249), `src/services/*.ts`
- **Current Implementation:** All 11 tables grant `SELECT`/`INSERT`/`UPDATE`/`DELETE` with `USING (true)` to `public`.
- **Existing Problem:** Any user with the public `anon` key can read all customer phone numbers, orders, and rewards across all cafes, or modify any tenant's data.
- **Proposed Change:** Strict tenant- and role-scoped RLS in `18_rls_policies.sql` + `SECURITY DEFINER` RPCs for customer QR flows.
- **Risk of Modification:** Critical — misconfigured RLS or missing grants will break legitimate customer/admin queries, while overly broad policies leak tenant data.
- **Dependencies:** `profiles`, `user_roles`, `franchise_members`, `cafe_members`, `15_database_functions.sql`.
- **Testing Requirements:** Automated PostgreSQL RLS penetration test matrix (Franchise A vs B, Cafe A1 vs A2, Staff module denial, `anon` blocked from PII tables).

### RISK-02 (CRITICAL): Accidental Connection to Original Production Supabase / Vercel
- **File Name:** `src/services/supabaseClient.ts` (lines 3–8), `.env.example`, `.env.local`
- **Current Implementation:** `supabaseClient.ts` hardcodes `DEFAULT_SUPABASE_URL` and `DEFAULT_SUPABASE_ANON_KEY` for the original production project.
- **Existing Problem:** Running dev/tests or deploying without updated env vars would connect to and mutate the live original production database.
- **Proposed Change:** Immediately remove `DEFAULT_SUPABASE_URL` and `DEFAULT_SUPABASE_ANON_KEY` in Phase 2/5, create a brand-new Supabase project and Vercel project, and keep `.env.local` pointed exclusively to the new project.
- **Risk of Modification:** Low (removes dangerous silent fallback).
- **Dependencies:** New Supabase project credentials, Vercel project env vars.
- **Testing Requirements:** Build-time & runtime assertion verifying `supabaseUrl` is injected from env and never matches the legacy project reference.

### RISK-03 (CRITICAL): Hardcoded Password & Client-Only Session Bypass
- **File Name:** `src/services/authService.ts` (lines 19–53)
- **Current Implementation:** `loginAdmin()` falls back to a hardcoded password accepting any email; `isAuthenticated()` trusts `sessionStorage`.
- **Existing Problem:** Complete authentication bypass from browser DevTools and exposed credentials in JS bundle.
- **Proposed Change:** Remove hardcoded fallback completely; enforce Supabase Auth JWT sessions (`getSession`, `onAuthStateChange`) + DB-verified role/status check.
- **Risk of Modification:** High — requires all admin/staff accounts to be provisioned in Supabase Auth.
- **Dependencies:** Supabase Auth, `admin-provision-user` Edge Function, `AdminLoginPage.tsx`.
- **Testing Requirements:** Auth test suite covering valid/invalid credentials, forged `sessionStorage`, suspended accounts, and expired tokens.

### RISK-04 (HIGH): Client-Side Order Price Tampering & Silent Order Save Failures
- **File Name:** `src/customer/MenuPage.tsx` (lines 155–183), `src/services/orderService.ts` (lines 65–158)
- **Current Implementation:** Browser computes `unit_price`/`total_amount` and inserts directly; `MenuPage.tsx:168` ignores `saveOrder()` returning `false`.
- **Existing Problem:** Fraudulent `₹1` orders possible; failed DB inserts still show "Order Placed!" and clear the customer's cart.
- **Proposed Change:** Server-side `create_order` RPC computing authoritative prices from `menu_items`; surface accurate error UI and preserve cart on failure.
- **Risk of Modification:** High — changes order creation contract.
- **Dependencies:** `create_order` RPC, `menu_items`, `orders`, `order_items`, `MenuPage.tsx`.
- **Testing Requirements:** Tampered price/item test + simulated DB failure test verifying cart preservation and error message.

### RISK-05 (HIGH): Non-Atomic Reward Writes & Hardcoded Social Links
- **File Name:** `src/services/rewardService.ts` (lines 380–946), `src/customer/RewardsPage.tsx` (lines 431–594)
- **Current Implementation:** Multi-table reward writes run sequentially from client JS; `RewardsPage.tsx` hardcodes Visit 1–3 `@sutocafe_nagpur` links.
- **Existing Problem:** Concurrent approvals double-count stamps; partial errors corrupt state; other cafes cannot customize Visit 1–3 activities.
- **Proposed Change:** Atomic transactional RPCs with `SELECT ... FOR UPDATE` + feature module checks; dynamic rendering of `reward_activities` in `RewardsPage.tsx`.
- **Risk of Modification:** High — must preserve existing 5-stamp multi-cycle logic.
- **Dependencies:** All 6 reward tables, `RewardsAdminTab.tsx`, `RewardsPage.tsx`.
- **Testing Requirements:** Concurrent approval race test, cycle unlock/redemption test, and multi-cafe activity rendering test.

### RISK-06 (HIGH): Dynamic Table / QR Revocation Breaking Historical Orders
- **File Name:** `supabase/schema.sql` (lines 30–47), `src/pages/admin/QRCodesPage.tsx`, `src/components/TableQRCard.tsx`
- **Current Implementation:** Fixed 10 integer tables (`?table=1..10`) with no token revocation or FK to `orders`.
- **Existing Problem:** No way to scale tables dynamically, revoke compromised QRs, or link orders reliably without losing history when tables are removed.
- **Proposed Change:** `cafe_tables` + `qr_codes` with opaque `qr_token`; `orders.table_id` uses `ON DELETE SET NULL` alongside `table_number_snapshot`; warn admin if deleting/deactivating tables with active orders.
- **Risk of Modification:** High — core QR scanning and table occupancy flow.
- **Dependencies:** `cafe_tables`, `qr_codes`, `orders`, `useTable.ts`, `QRCodesPage.tsx`.
- **Testing Requirements:** Revoked QR rejection test, table deletion with active-order warning & preserved historical order test, and 5/10/25+ table generation test.

### RISK-07 (MEDIUM): Regression in Admin Live Alarm, Midnight Rollover & Table Occupancy Sync
- **File Name:** `src/pages/admin/AdminDashboardPage.tsx` (lines 118–450), `src/services/orderService.ts` (lines 196–221)
- **Current Implementation:** 4s polling drives new-order modal queue, looping MP3 alarm, midnight rollover, and table status mutations inside `fetchOrders()`.
- **Existing Problem:** Removing polling writes from `fetchOrders()` without a working DB trigger/Realtime replacement could leave tables stuck `Occupied` or miss new order audio alerts.
- **Proposed Change:** PostgreSQL trigger for `cafe_tables.status` sync + Supabase Realtime (`postgres_changes`) filtered by `cafe_id` + lightweight fallback refresh.
- **Risk of Modification:** Medium-High — critical kitchen operations workflow.
- **Dependencies:** PostgreSQL triggers, Supabase Realtime publication, `AdminDashboardPage.tsx`.
- **Testing Requirements:** E2E test verifying new order popup + alarm trigger and automatic table `Occupied` -> `Available` transition on `Completed`/`Cancelled`.

### RISK-08 (MEDIUM): Customer Mobile Bundle Bloat & Polling Egress at SaaS Scale
- **File Name:** `src/App.tsx` (lines 5–7), `src/services/salesReportService.ts` (lines 1–3), `src/pages/admin/AdminDashboardPage.tsx`, `src/components/admin/RewardsAdminTab.tsx`
- **Current Implementation:** Static imports bundle `ExcelJS`, `jsPDF`, `html2canvas`, and Admin pages into the 2.01 MB customer bundle; dual 4s full-table `select("*")` polling runs indefinitely.
- **Existing Problem:** Slow mobile QR menu loads on cellular networks; unsustainable Supabase DB load and `localStorage` quota exhaustion as multi-tenant order volume grows.
- **Proposed Change:** `React.lazy()` route/tab splitting, dynamic `import()` for `exceljs`/`jspdf`, date-bounded queries, and Realtime subscriptions.
- **Risk of Modification:** Low-Medium.
- **Dependencies:** `App.tsx`, `AdminDashboardPage.tsx`, `salesReportService.ts`.
- **Testing Requirements:** Measure production `vite build` chunk sizes and verify lazy chunks load cleanly on admin routes only.

### RISK-09 (MEDIUM): UTC vs IST Date Drift, PDF Page-Break Bug & Global Order Wipe
- **File Name:** `src/utils/orderUtils.ts` (line 31), `src/services/rewardService.ts` (lines 1321, 1334), `src/services/salesReportService.ts` (lines 525–531), `src/components/admin/SalesReportTab.tsx` (lines 99, 114), `src/services/orderService.ts` (line 485)
- **Current Implementation:** UTC `toISOString().slice(0,10)` in order IDs/reward filters; PDF `summaryTop` not reset on `addPage()`; `SalesReportTab` guard precedence bug; `clearAllOrders()` deletes all historical dates.
- **Existing Problem:** Wrong dates between 00:00–05:30 IST; broken multi-page PDF layout; potential accidental wipe of all historical sales.
- **Proposed Change:** Server-side local-date order numbering, consistent timezone bounds, reset `summaryTop` on new PDF page, fix `SalesReportTab` guard, and remove unscoped global delete.
- **Risk of Modification:** Low-Medium.
- **Dependencies:** `dateUtils.ts`, `salesReportService.ts`, `SalesReportTab.tsx`, `orderService.ts`.
- **Testing Requirements:** Unit tests for IST midnight boundary, multi-page PDF layout, and historical order protection.
