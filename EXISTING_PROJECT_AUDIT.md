# Existing Project Audit — Suto Cafe (`Cafora` Copy)

**Audit Target:** `c:\Users\visha\Desktop\Project\Project 1\Cafora`  
**Package Identity:** `suto-cafe-frontend` (`version: 0.1.0`)  
**Audit Date:** December 6, 2026  
**Scope:** Complete verification of frontend, BaaS service layer, configuration, build/typecheck status, and codebase maintainability against `Audit Report-02-12-2026.pdf` and actual source files.

> [!IMPORTANT]
> **Strict Isolation & Verification Rule:** No application source files, database scripts, or production deployments were modified during this audit. All secrets/credentials are redacted.

---

## 1. Executive Verification Summary

| Dimension | Audit Status | Verified Evidence |
|---|---|---|
| **TypeScript Check (`tsconfig.app.json`)** | PASSED (Exit `0`) | `npx tsc --noEmit -p tsconfig.app.json` — 0 errors (`strict: true`, `noUnusedLocals: true`, `noUnusedParameters: true`) |
| **Node Config Check (`tsconfig.node.json`)** | PASSED (Exit `0`) | `npx tsc --noEmit -p tsconfig.node.json` — 0 errors |
| **Architecture Pattern** | Verified | Pure Frontend SPA (React `18.3.1` + TypeScript + Vite `5.4.21` + Tailwind `3.4.19`) talking directly to Supabase PostgREST & GoTrue Auth, with `localStorage`/`sessionStorage` fallbacks and WhatsApp `wa.me` deep-linking |
| **Custom Backend / Edge Functions** | None | Zero custom API servers or Supabase Edge Functions exist |
| **Automated Tests / Linting** | None | 0 test files, no test runner (`vitest`/`playwright`), no ESLint configuration |
| **Audit PDF Accuracy Check** | Verified & Accurate | All major findings in `Audit Report-02-12-2026.pdf` match the actual files in `src/`, `supabase/`, and root config files |

---

## 2. Configuration & Environment Findings

### Finding CFG-01: Hardcoded Single-Cafe Branding, Table Count & WhatsApp Number
- **File Name:** `src/data/cafeConfig.ts` (lines 10–25), `src/utils/orderUtils.ts` (lines 65–73), `index.html` (line 12), `src/vite-env.d.ts` (lines 1–11)
- **Current Implementation:** `cafeConfig` hardcodes `name: "Suto Cafe"`, `tagline: "Scan · Order · Enjoy"`, `totalTables: 10`, `currencySymbol: "₹"`, and falls back/overrides `whatsAppNumber` using a hardcoded phone number check (`7820841208` -> `918080545648`). `VITE_CAFE_NAME` is listed in `.env.example` but never declared in `src/vite-env.d.ts` or read by `cafeConfig.ts`.
- **Existing Problem:** Cannot support multiple franchises or multiple cafes with distinct names, logos, table counts, WhatsApp numbers, or branding colors without editing source code and rebuilding.
- **Proposed Change:** Move all cafe branding, WhatsApp number, currency, opening hours, and table count out of static code into PostgreSQL (`franchises`, `cafes`, `cafe_settings`, `cafe_tables`) and load tenant context dynamically per resolved cafe/QR token. Remove hardcoded WhatsApp override logic.
- **Risk of Modification:** High — 19+ components import `cafeConfig` directly for branding, currency, table limits, and WhatsApp links.
- **Dependencies:** `useTable.ts`, `Header.tsx`, `InvalidTable.tsx`, `FoodCard.tsx`, `CartBar.tsx`, `CartDrawer.tsx`, `OrderReviewModal.tsx`, `OrderConfirmation.tsx`, `OrdersPage.tsx`, `AccountPage.tsx`, `TableQRCard.tsx`, `QRCodesPage.tsx`, `AdminLoginPage.tsx`, `AdminDashboardPage.tsx`, `NewOrderModal.tsx`, `NotificationPanel.tsx`, `OrderDetailsModal.tsx`, `orderUtils.ts`, `salesReportService.ts`.
- **Testing Requirements:** Unit tests for tenant context resolution and WhatsApp URL formatting per cafe; integration tests verifying Cafe A and Cafe B display independent branding and send orders to independent WhatsApp numbers.

### Finding CFG-02: Hardcoded Original Production Supabase Credentials in Source
- **File Name:** `src/services/supabaseClient.ts` (lines 3–19), `.env.example` (lines 1–11), `.env.local` (present locally)
- **Current Implementation:** `supabaseClient.ts` defines `DEFAULT_SUPABASE_URL` and `DEFAULT_SUPABASE_ANON_KEY` hardcoded to the original production Supabase project (`<REDACTED>`), falling back to them whenever `VITE_SUPABASE_*` env vars are absent. `.env.example` also contains non-placeholder values.
- **Existing Problem:** Any developer build or deployment missing env vars silently connects to the original production Supabase project, violating environment isolation and risking production data corruption.
- **Proposed Change:** Remove `DEFAULT_SUPABASE_URL` and `DEFAULT_SUPABASE_ANON_KEY` from `supabaseClient.ts`; require explicit `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` environment variables pointing to the **new** Supabase project. Replace `.env.example` values with safe placeholders.
- **Risk of Modification:** Medium — local dev/builds without `.env.local` will show configuration error instead of silently hitting production (which is desirable and safer).
- **Dependencies:** All service modules (`authService.ts`, `menuService.ts`, `orderService.ts`, `rewardService.ts`, `salesReportService.ts`).
- **Testing Requirements:** Startup check test verifying missing env vars fail safely with a clear error state and never fall back to any hardcoded URL/key.

### Finding CFG-03: Build, Hosting & Workspace Hygiene
- **File Name:** `package.json`, `vite.config.ts`, `vercel.json`, `public/_redirects`, `.gitignore`, `Audio/alarm_classic.mp3`, `src/{components,customer,...}`
- **Current Implementation:** `vercel.json` and `public/_redirects` configure SPA fallback rewrites (`/* -> /index.html`). Root `Audio/alarm_classic.mp3` duplicates `src/assets/alarm_classic.mp3` and `public/Audio/alarm_classic.mp3`. An empty literal directory `src/{components,customer,admin,hooks,services,types,data,layouts,pages,utils}` exists from an earlier shell command. `*.tsbuildinfo` files are not in `.gitignore`.
- **Existing Problem:** Clutter in repository, no ESLint/test scripts in `package.json`, and `README.md` is outdated (still says Phase 1 only).
- **Proposed Change:** Add Vitest, React Testing Library, Playwright, and ESLint in Phase 2+; clean up dead/duplicate files in the copied repo; update `.gitignore` for `*.tsbuildinfo` and test artifacts; configure new Vercel project connected to new repo/env vars.
- **Risk of Modification:** Low — removing unreferenced `Audio/alarm_classic.mp3` and empty brace dir does not affect Vite builds (verify `src/assets/alarm_classic.mp3` import remains intact).
- **Dependencies:** `AdminDashboardPage.tsx` (imports `src/assets/alarm_classic.mp3`).
- **Testing Requirements:** Run `tsc --noEmit`, `npm run build`, and verify new-order alarm audio loads in `AdminDashboardPage`.

---

## 3. Frontend Architecture & Component Findings

### Finding FE-01: Custom URL/State Router Without Multi-Tenant or Role-Based Routing
- **File Name:** `src/App.tsx` (lines 1–101), `src/hooks/useTable.ts` (lines 1–52)
- **Current Implementation:** `App.tsx` inspects `window.location.pathname` (`/qr`, `/admin`, `/menu`, `/`) and `?table=1..10` via `useTable()`. Unauthenticated root `/` renders `AdminLoginPage`; valid `?table=1..10` renders `MenuPage`. All page components (`QRCodesPage`, `AdminLoginPage`, `AdminDashboardPage`) are statically imported.
- **Existing Problem:**
  1. Cannot route to `/menu/{cafe-public-code}/{table-token}` or distinguish Master Admin, Franchise Admin, and Cafe Admin routes.
  2. Static imports bundle `ExcelJS`, `jsPDF`, `html2canvas`, `qrcode.react`, and all Admin components into the initial customer mobile bundle (~2.01 MB raw JS per audit PDF).
  3. `useTable.ts` hardcodes integer validation `1 <= parsed <= cafeConfig.totalTables (10)`.
- **Proposed Change:** Introduce clean route handling (e.g., `react-router-dom` or structured path/token router) supporting:
  - Public customer QR route: `/menu/:cafeCode/:tableToken` (with safe legacy/invalid fallback screen)
  - Auth routes: `/login`, `/reset-password`
  - Role-gated admin shells: `/master/*`, `/franchise/*`, `/cafe/*` (and `/cafe/qr`)
  - Lazy-load (`React.lazy` + `Suspense`) all admin portals and export libraries (`exceljs`, `jspdf`) so customer QR menu remains lightweight.
- **Risk of Modification:** High — `App.tsx` is the root dispatcher for every customer and admin flow.
- **Dependencies:** `useTable.ts`, `MenuPage.tsx`, `InvalidTable.tsx`, `AdminLoginPage.tsx`, `AdminDashboardPage.tsx`, `QRCodesPage.tsx`, `authService.ts`.
- **Testing Requirements:** Route resolution tests for valid/invalid/revoked QR tokens, unauthenticated redirects, and role-based route guards; bundle size verification after code-splitting.

### Finding FE-02: Monolithic God-Components (`AdminDashboardPage.tsx` & `RewardsAdminTab.tsx`)
- **File Name:** `src/pages/admin/AdminDashboardPage.tsx` (1,519 lines), `src/components/admin/RewardsAdminTab.tsx` (1,767 lines)
- **Current Implementation:** `AdminDashboardPage.tsx` embeds 7 tabs (`dashboard`, `orders`, `menu`, `tables`, `history`, `rewards`, `sales_report`), 4s polling, order diffing, notification storage, looping audio alarm, midnight rollover, and inline UI for tables/orders/menu/history. `RewardsAdminTab.tsx` holds 25+ state variables, its own parallel 4s polling, and 6+ inline modals.
- **Existing Problem:** High regression risk, duplicate polling on the rewards tab, hard to extend for staff permissions or role-scoped multi-cafe views, and uses non-existent Tailwind v3 classes (`backdrop-blur-xs`, `shadow-xs`, `xs:inline`).
- **Proposed Change:** Keep existing Cafe Admin UX intact while extracting sub-tabs and modals into modular components (`DashboardOverviewTab`, `LiveOrdersTab`, `MenuMgmtTab`, `TablesAndQRTab`, `OrderHistoryTab`), centralizing shared data/realtime hooks, and replacing invalid Tailwind classes (`shadow-sm`, `backdrop-blur-sm`, `sm:inline`).
- **Risk of Modification:** Medium-High — must preserve exact alarm, notification queue, midnight rollover, and CRUD behaviors.
- **Dependencies:** `orderService.ts`, `menuService.ts`, `rewardService.ts`, `NotificationPanel.tsx`, `NewOrderModal.tsx`, `OrderDetailsModal.tsx`, `CategoryEditorModal.tsx`, `MenuItemEditorModal.tsx`, `SalesReportTab.tsx`.
- **Testing Requirements:** Component & integration tests for all 7 admin tabs, new order alarm trigger/stop, midnight rollover, and permission-based tab hiding for staff.

### Finding FE-03: Customer Menu Order Submission Ignores DB Failure & Polling Churn
- **File Name:** `src/customer/MenuPage.tsx` (lines 106–188, 351)
- **Current Implementation:**
  - `handleSendWhatsAppOrder()` calls `await saveOrder(newOrder)` (line 168) without checking the boolean return value, then immediately sets `OrderConfirmation`, clears the cart, and opens WhatsApp via `window.open(whatsAppUrl, "_blank")` (missing `"noopener,noreferrer"`).
  - `loadCustomerOrders` includes `notifiedOrderIds` in `useCallback` dependencies (line 124), causing the 4s `setInterval` to tear down and re-fire immediately whenever a `Ready` popup opens.
  - `OrderReviewModal` receives `orderId={completedOrder?.orderId || "SC-TEMP"}` (line 351).
- **Existing Problem:** If Supabase rejects an order (e.g., network failure, revoked QR, unavailable item, server error), the customer is falsely told "Order Placed!" and the cart is cleared! (Explicitly forbidden by Phase 11 requirements: *"Do not allow localStorage fallback to falsely report an order as successfully saved to the server. The customer must receive an accurate success or failure response."*)
- **Proposed Change:** Check the server RPC result from `saveOrder()`; on failure, show a clear, actionable error alert without clearing the cart or showing `OrderConfirmation`. Move `notifiedOrderIds` to a `useRef<Set<string>>`, add `"noopener,noreferrer"` to `window.open`, and hide placeholder `"SC-TEMP"` ID during review until server generates the authoritative `order_number`.
- **Risk of Modification:** Medium — alters checkout error handling path.
- **Dependencies:** `orderService.ts`, `OrderReviewModal.tsx`, `OrderConfirmation.tsx`, `useCart.ts`.
- **Testing Requirements:** Integration test simulating server error on order submit (verifying cart stays intact and error shows) and successful order submit (verifying confirmation + WhatsApp URL).

### Finding FE-04: Hardcoded Rewards Visit 1–3 UI Ignoring Admin Configuration
- **File Name:** `src/customer/RewardsPage.tsx` (lines 431–594)
- **Current Implementation:** Even though `RewardsPage` fetches `campaign` and `activities` from `reward_activities`, lines 431–594 render hardcoded JSX blocks for `currentVisitNumber === 1`, `2`, and `3` with hardcoded `@sutocafe_nagpur` handle and hardcoded Google Review / Instagram URLs.
- **Existing Problem:** Admin edits to Visit 1–3 activities in `RewardsAdminTab` have zero effect on the customer Rewards screen, and multi-cafe tenants cannot have their own review/social links or custom visit tasks.
- **Proposed Change:** Render Visit 1–N dynamically from `currentActivity` (`title`, `description`, `externalUrl`, `activityType`) returned by the database for that specific cafe's active reward campaign, keeping the visual card styling per activity type.
- **Risk of Modification:** Low-Medium — UI layout remains identical while data becomes dynamic.
- **Dependencies:** `rewardService.ts`, `RewardsAdminTab.tsx`, `reward_activities` table.
- **Testing Requirements:** Render test verifying Cafe A and Cafe B display their own configured `reward_activities` titles, descriptions, and external URLs.

### Finding FE-05: Unscoped `localStorage`/`sessionStorage` Keys Across Tenants
- **File Name:** `src/hooks/useCart.ts` (line 10), `src/utils/customerUtils.ts` (line 3), `src/services/orderService.ts` (line 4), `src/services/menuService.ts` (lines 5–6), `src/services/rewardService.ts` (lines 6–11), `src/pages/admin/AdminDashboardPage.tsx` (line 50)
- **Current Implementation:** Browser storage keys are global (`suto-cafe-cart-table-${tableNumber}`, `suto_cafe_orders_history`, `suto_cafe_local_categories`, `suto_cafe_local_menu_items`, `suto_cafe_admin_notifications_v2`, `suto_cafe_reward_*_v2`).
- **Existing Problem:** If a customer visits Cafe A Table 1 and later scans Cafe B Table 1 on the same device, carts, cached menus, order histories, and reward states collide and leak across cafes!
- **Proposed Change:** Namespace all customer storage keys by `cafeId` (e.g., `cafora_cart_${cafeId}_${tableId}`) and admin notification keys by `cafeId`/`userId`. Remove full-table `localStorage` caching of all orders/profiles on admin/customer polling.
- **Risk of Modification:** Medium — affects cart persistence and offline caching behavior.
- **Dependencies:** `useCart.ts`, `customerUtils.ts`, `orderService.ts`, `menuService.ts`, `rewardService.ts`, `AdminDashboardPage.tsx`.
- **Testing Requirements:** Unit/E2E tests verifying Cafe A cart/session data never appears when visiting Cafe B on the same browser.

### Finding FE-06: Non-Wrap-Around `FoodCard` / `MenuPage` Re-renders & Phone Validation Duplication
- **File Name:** `src/components/FoodCard.tsx`, `src/utils/orderUtils.ts`, `src/components/CustomerInfoForm.tsx`, `src/customer/RewardsPage.tsx` (line 119), `src/components/admin/RewardsAdminTab.tsx` (lines 323, 494)
- **Current Implementation:** Phone normalization/validation (`+91`, `91`, `0`) is duplicated in 4 files (`orderUtils.ts`, `orderService.ts`, `rewardService.ts`, `CustomerInfoForm.tsx`), while `RewardsPage` and `RewardsAdminTab` only check `clean.length < 10` (accepting invalid prefixes like `1111111111`). `FoodCard` is not memoized.
- **Existing Problem:** Inconsistent Indian mobile validation across ordering vs rewards; unnecessary re-renders of all menu cards when incrementing 1 item; native `window.alert`/`confirm` in admin tabs.
- **Proposed Change:** Centralize `normalizeIndianPhone()` and `isValidIndianPhone()` in `orderUtils.ts` and reuse everywhere; wrap `FoodCard` with `React.memo`; replace native `alert`/`confirm` with accessible confirmation dialogs.
- **Risk of Modification:** Low.
- **Dependencies:** `CustomerInfoForm.tsx`, `RewardsPage.tsx`, `RewardsAdminTab.tsx`, `orderService.ts`, `rewardService.ts`.
- **Testing Requirements:** Unit tests for Indian phone normalization/validation edge cases (`+91`, `0`, `91`, `<10` digits, invalid starting digit `<6`).

---

## 4. Backend (BaaS Layer) & Business Logic Findings

### Finding BE-01: Read Function (`fetchOrders`) Mutates Database on Every 4s Poll
- **File Name:** `src/services/orderService.ts` (lines 160–266, specifically 196–221)
- **Current Implementation:** Every 4 seconds, `AdminDashboardPage` calls `fetchOrders()`, which downloads 100% of `orders` and `order_items` (`select("*")`), selects `tables`, and executes sequential `PATCH` updates to `tables.status` if any mismatch is detected.
- **Existing Problem:** Massive egress and DB write churn every 4 seconds; impossible to scale to multi-cafe SaaS; mixes writes into read queries; breaks under strict RLS if a read-only staff role views orders.
- **Proposed Change:** Move table occupancy synchronization into a PostgreSQL trigger/transactional RPC on `orders` `INSERT` / `UPDATE (status)` / `DELETE`. Scope `fetchOrders` strictly by `cafe_id` and date/active window, and use Supabase Realtime (`postgres_changes`) filtered by `cafe_id` with visibility-aware fallback refresh.
- **Risk of Modification:** High — table occupancy accuracy depends on the trigger/RPC replacing client sync.
- **Dependencies:** `orders` table, `cafe_tables` table, `AdminDashboardPage.tsx`.
- **Testing Requirements:** Database tests verifying inserting an order sets table `Occupied` and completing/cancelling the last active order sets table `Available` atomically.

### Finding BE-02: Silent Error Swallowing & Non-Atomic Multi-Table Writes
- **File Name:** `src/services/orderService.ts` (lines 139–141, 388–417, 476–493), `src/services/rewardService.ts` (lines 503–518, 610–946), `src/services/menuService.ts` (lines 327, 424)
- **Current Implementation:**
  - `saveOrder()` inserts into `orders`, then `order_items`, then updates `tables` as 3 separate HTTP calls; if `order_items` fails, `orders` remains orphaned.
  - `updateOrderStatus()` logs Supabase errors and still returns `true` (line 417).
  - `clearAllOrders()` deletes **all rows across all dates** (`neq("id", "00000000-...")`) without checking errors.
  - `rewardService.ts` (`submitRewardVerificationRequest`, `approveRewardRequest`, `redeemReward`) performs 2–3 non-atomic writes and returns `{ success: true }` inside `catch` blocks or ignores `{ error }`.
- **Existing Problem:** Database failures are masked as successes, concurrent approvals can corrupt stamp counts, and `clearAllOrders()` in "Today's Orders" wipes entire historical sales!
- **Proposed Change:** Replace multi-table client writes with atomic `SECURITY DEFINER` PostgreSQL RPCs (`create_order`, `update_order_status`, `submit_reward_claim`, `approve_reward_claim`, `reject_reward_claim`, `redeem_customer_reward`). Remove or strictly scope `clearAllOrders` to archiving/cancelling today's orders with explicit confirmation and audit logging. Never return `success: true` on DB error.
- **Risk of Modification:** High — core order and loyalty state transitions.
- **Dependencies:** PostgreSQL RPCs, `MenuPage.tsx`, `AdminDashboardPage.tsx`, `RewardsPage.tsx`, `RewardsAdminTab.tsx`.
- **Testing Requirements:** Concurrency and failure-injection tests ensuring rollback on partial failure and accurate error propagation to UI.

### Finding BE-03: UTC vs Local Midnight Drift & PDF Export Bugs
- **File Name:** `src/utils/orderUtils.ts` (line 31), `src/services/rewardService.ts` (lines 1321, 1334), `src/components/admin/RewardsAdminTab.tsx` (lines 163, 179), `src/services/salesReportService.ts` (lines 324–334, 525–531), `src/components/admin/SalesReportTab.tsx` (lines 99, 114)
- **Current Implementation:**
  - `generateOrderId()` uses `new Date().toISOString().slice(0, 10)` (UTC), whereas `dateUtils.ts` uses local time (`IST`).
  - `rewardService.ts` and `RewardsAdminTab.tsx` filter dates by `submittedAt.split("T")[0]` (UTC) against local `todayDateStr`.
  - `salesReportService.ts` does not reset `summaryTop` after `doc.addPage()` (line 528), placing the PDF summary off-page on multi-page reports, and omits `sanitizeFormulaInput()` on `r.orderName` in Excel exports.
  - `SalesReportTab.tsx` lines 99 & 114 have operator precedence bug `(!summary || rows.length === 0 && !confirm(...))` allowing `summary!` null-dereference.
- **Existing Problem:** Orders/rewards between `00:00` and `05:30` IST get yesterday's date; multi-page PDF summaries render off-page; Excel `orderName` lacks formula sanitization.
- **Proposed Change:** Generate order numbers server-side in PostgreSQL RPC using cafe timezone (`Asia/Kolkata` / configured timezone); use `getTimestampBounds()` / local date conversion consistently; fix PDF `summaryTop` reset after `doc.addPage()`; sanitize `r.orderName`; fix `if (!summary) return;` guard in `SalesReportTab.tsx`.
- **Risk of Modification:** Low-Medium — isolated to date helpers, RPC order ID generation, and report export helpers.
- **Dependencies:** `dateUtils.ts`, `salesReportService.ts`, `SalesReportTab.tsx`, `rewardService.ts`.
- **Testing Requirements:** Unit tests for IST midnight boundary (`00:05 IST` = `18:35 UTC` previous day), multi-page PDF export coordinates, and Excel formula sanitization.

### Finding BE-04: Duplicated Code & Unused Artifacts
- **File Name:** `src/services/orderService.ts` (`mapDbOrderToOrderDetails` duplicated twice), `src/services/salesReportService.ts` (duplicated once), `src/services/menuService.ts` (line 327 fallback item edit skip), `src/pages/admin/AdminLoginPage.tsx` (unused `onBackToCustomerView`), `src/customer/OrdersPage.tsx` (line 107 unreachable `isCancelled`), `src/components/customer/CustomerBottomNav.tsx` (unused `hasPendingRewardRequest`), `src/customer/RewardsPage.tsx` (unused `prevStatusRef`)
- **Current Implementation:** Mapping, phone normalization, and validation logic are copy-pasted across files; dead props/variables remain.
- **Existing Problem:** Bug fixes in one copy drift from others; editing static fallback menu items silently skips Supabase updates.
- **Proposed Change:** Extract shared `mapDbOrderToOrderDetails()` and `normalizeIndianPhone()` helpers; remove dead props/refs; ensure new DB-first architecture seeds real UUIDs per cafe so fallback non-UUID IDs never enter admin edit flows.
- **Risk of Modification:** Low.
- **Dependencies:** `orderService.ts`, `salesReportService.ts`, `orderUtils.ts`, `menuService.ts`.
- **Testing Requirements:** TypeScript strict compilation (`noUnusedLocals`, `noUnusedParameters`) and unit tests for mappers.
