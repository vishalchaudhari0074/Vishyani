# 01 — Executive Summary

## 1. Project Identity & Scope

- **Application Name:** Suto Cafe — QR Food Ordering, Admin Operations & Digital Loyalty Rewards System (`package.json` name: `suto-cafe-frontend`, version `0.1.0`)
- **Workspace Root:** `c:\Users\visha\Downloads\suto-cafe-phase1-source\frontend`
- **Architecture Pattern:** Frontend-only React 18 + TypeScript + Vite Single Page Application (SPA) backed directly by **Supabase (BaaS: PostgreSQL + PostgREST + Supabase Auth)**, browser storage (`localStorage` / `sessionStorage`) offline caching, and **WhatsApp (`wa.me`) deep-linking**.
- **Separate Custom Backend:** **None.** All data access, business rules, authentication fallbacks, and report generation execute inside the browser via `src/services/*.ts`.

---

## 2. What Is Actually Implemented

Despite `README.md` still describing "Phase 1 (Customer Menu only)", full source inspection confirms the application implements **all major customer, admin, loyalty, and reporting workflows**:

1. **Customer QR Menu & Ordering (`/menu?table=1..10` or `/?table=1..10`):**
   - Table validation (`useTable.ts`), invalid table fallback with 1–10 demo picker (`InvalidTable.tsx`), sticky category navigation with scroll-spy (`CategoryNav.tsx`, `MenuPage.tsx`), table-scoped cart persisted in `sessionStorage` (`useCart.ts`), slide-over cart drawer (`CartDrawer.tsx`), Indian phone/name validation (`CustomerInfoForm.tsx`), order review (`OrderReviewModal.tsx`), Supabase + local order persistence (`orderService.ts`), WhatsApp click-to-chat dispatch (`orderUtils.ts`), and order confirmation (`OrderConfirmation.tsx`).
2. **Customer Live Order Tracking & Ready Alerts (`OrdersPage.tsx`, `CustomerReadyModal.tsx`):**
   - 4-second polling via `fetchCustomerOrders()`, 5-stage progress timeline (`New` -> `Accepted` -> `Preparing` -> `Ready` -> `Completed`), and automatic popup alert when an order transitions to `Ready`.
3. **Digital Loyalty Rewards Engine (`RewardsPage.tsx`, `rewardService.ts`, `RewardsAdminTab.tsx`):**
   - Configurable campaign (default: *"Free Thick Cold Coffee"* after 5 verified visits), 4 default activity types (`GOOGLE_REVIEW`, `INSTAGRAM_FOLLOW`, `INSTAGRAM_STORY`, `VISIT_VERIFICATION`), customer claim submission, admin approval/rejection/CRUD, stamp history audit log, reward unlock state, and staff redemption advancing customers to Cycle `N + 1`.
4. **Admin Portal (`/`, `/admin`, `/qr`):**
   - Login screen (`AdminLoginPage.tsx`), live operations dashboard (`AdminDashboardPage.tsx`) with 4-second polling, looping MP3 audio alarm (`NewOrderModal.tsx`, `alarm_classic.mp3`), slide-over notification center (`NotificationPanel.tsx`), live order & table occupancy management (Tables 1–10), full Category & Menu Item CRUD (`CategoryEditorModal.tsx`, `MenuItemEditorModal.tsx`), date-filtered Order History, midnight 12:00 AM auto-reset, printable/downloadable QR cards (`QRCodesPage.tsx`, `TableQRCard.tsx`), and **Daily Sales Report with Excel (`.xlsx`) & PDF export** (`SalesReportTab.tsx`, `salesReportService.ts`).

---

## 3. Key Findings at a Glance

### Strengths
- **Clean TypeScript Compilation:** `npx tsc --noEmit` passes with 0 errors across both `tsconfig.app.json` and `tsconfig.node.json` under `strict: true`.
- **Resilient Local Cache Fallback:** Every read/write service (`menuService.ts`, `orderService.ts`, `rewardService.ts`) degrades gracefully to `localStorage` if Supabase is unreachable.
- **Thoughtful Domain Details:** Formula-injection sanitization in Excel exports (`sanitizeFormulaInput`), duplicate `order_number` retry on PostgreSQL `23505`, Indian mobile normalization (`+91`/`91`/`0`), and print CSS optimization for A4 QR card sheets.

### Critical & High-Severity Risks
1. **Critical — Public Full-CRUD RLS Policies (`supabase/schema.sql:199-249`):** Every one of the 11 PostgreSQL tables allows `SELECT`, `INSERT`, `UPDATE`, and `DELETE` with `USING (true)` / `WITH CHECK (true)` for `public` (anonymous users). Anyone holding the public Supabase anon key can read customer phone numbers, alter menu prices, wipe orders, or grant themselves free rewards.
2. **Critical — Weak Client-Side Admin Auth & Hardcoded Password (`src/services/authService.ts:19-53`):** `loginAdmin()` falls back to a hardcoded password check in client JavaScript (accepting *any* email if the password matches), and `isAuthenticated()` trusts `sessionStorage` JSON without validating a Supabase JWT.
3. **High — Client-Trusted Order Totals & Unprotected Rewards Integrity:** `orders.total_amount` and `order_items.subtotal` are computed on the client without database/server price verification. Reward stamp awards perform non-atomic 3-table writes from the browser.
4. **High — Embedded Supabase Keys in `.env.example` & Source (`src/services/supabaseClient.ts:3-5`, `.env.example:10-11`):** Combined with open RLS, the project's live Supabase endpoint and anon key are committed in git.
5. **High — 2.01 MB Main JS Bundle (`vite build`):** Static imports pull `exceljs`, `jspdf`, `jspdf-autotable`, `html2canvas`, and all Admin tabs into the customer mobile QR menu bundle.

---

## 4. Overall Project Health Score

| Category | Score (/100) | Summary |
|---|---:|---|
| Architecture | 58 | Clean layered `services`/`hooks`/`components` split, but lacks a real backend/Edge Function boundary and code-splitting. |
| Frontend | 68 | Feature-rich mobile-first UI, but oversized page components (`AdminDashboardPage.tsx` 1,519 LOC, `RewardsAdminTab.tsx` 1,767 LOC) and minor React hook/UI bugs. |
| Backend (BaaS Layer) | 42 | Direct frontend-to-PostgREST calls with business logic & side effects (table sync inside `fetchOrders`) in client code. |
| Database | 55 | Clear normalized schema (`schema.sql`), but missing indexes, missing constraints (`CHECK` on prices/status), and wide-open RLS. |
| Security | 22 | Hardcoded fallback password, `sessionStorage`-only route guard, and `USING (true)` CRUD RLS on all 11 tables. |
| Performance | 48 | 2.01 MB JS bundle on initial mobile load; 4s full-table polling (`select("*")`) in `fetchOrders()`. |
| Maintainability | 56 | Strong TypeScript types, but monolithic files, duplicated menu/date/phone helpers, and stale `README.md`. |
| Testing | 25 | Manual QA report (`SUTO_CAFE_FULL_TEST_PLAN.md`) exists, but 0 automated unit/integration/E2E tests and no test runner. |
| Deployment | 66 | Clean Vite build, `vercel.json` + `public/_redirects` SPA rewrites, but `.env.example` has live-looking keys and `dist/` is present locally. |
| Reliability | 62 | Good offline `localStorage` fallback, but non-atomic multi-table writes and UTC/local date mismatches near midnight. |
| **Weighted Overall** | **50 / 100** | **Functional MVP / Pilot-Ready for Controlled Demo; NOT Production-Hardened for Security or Scale.** |
