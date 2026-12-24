# Security Audit — Suto Cafe (`Cafora` Copy)

**Audit Date:** December 6, 2026  
**Classification:** Security Vulnerability & Multi-Tenant Readiness Assessment  
**Secret Handling Policy:** Zero real passwords, API keys, or tokens are reproduced in this document.

---

## 1. Executive Security Summary

The current single-tenant codebase scores **22 / 100** on security (matching `Audit Report-02-12-2026.pdf`). It relies on browser-side trust for authentication, pricing, loyalty state, and authorization, paired with completely open PostgreSQL Row Level Security (`USING (true)`). Moving to a multi-franchise, multi-cafe SaaS requires replacing all client-trusted paths with server-enforced Supabase Auth, strict PostgreSQL RLS, and `SECURITY DEFINER` RPCs / Edge Functions.

| ID | Severity | Vulnerability | Primary File |
|---|---|---|---|
| **SEC-01** | **Critical** | Wide-open `USING (true)` CRUD RLS on all 11 tables | `supabase/schema.sql:139-249` |
| **SEC-02** | **Critical** | Hardcoded admin fallback password & `sessionStorage`-only auth check | `src/services/authService.ts:19-53` |
| **SEC-03** | **High** | Hardcoded production Supabase URL & anon key in source & `.env.example` | `src/services/supabaseClient.ts:3-8`, `.env.example` |
| **SEC-04** | **High** | Client-computed order prices, subtotals, and total amounts | `src/customer/MenuPage.tsx:155-165`, `src/services/orderService.ts:82-137` |
| **SEC-05** | **High** | Non-atomic client-driven loyalty claim/stamp/redemption logic | `src/services/rewardService.ts:380-946` |
| **SEC-06** | **Medium** | Unrestricted public PII exposure (names, phone numbers, order histories) | `supabase/schema.sql:202,231,236`, `src/services/orderService.ts:260` |
| **SEC-07** | **Medium** | Unsanitized PostgREST `.or()` filter string interpolation | `src/services/rewardService.ts:1223,1294` |
| **SEC-08** | **Medium** | Unscoped global order wipe (`clearAllOrders()`) from Today's tab | `src/services/orderService.ts:485-487`, `src/pages/admin/AdminDashboardPage.tsx:910` |
| **SEC-09** | **Low** | `window.open()` missing `noopener,noreferrer` | `src/customer/MenuPage.tsx:179` |
| **SEC-10** | **Low** | Partial Excel CSV/formula injection sanitization (`orderName` missed) | `src/services/salesReportService.ts:327-334` |
| **SEC-11** | **Info** | No rate limiting on login, order submission, or reward claims | `AdminLoginPage.tsx`, `MenuPage.tsx`, `RewardsPage.tsx` |

---

## 2. Detailed Security Findings (All 7 Mandatory Fields Included)

### SEC-01: Wide-Open Public Full-CRUD RLS Policies
- **File Name:** `supabase/schema.sql` (lines 139–249)
- **Current Implementation:** All 11 tables enable RLS, then create 40+ policies granting `SELECT`, `INSERT`, `UPDATE`, and `DELETE` with `USING (true)` and `WITH CHECK (true)` to `public` (both `anon` and `authenticated`).
- **Existing Problem:** Anyone possessing the public `anon` key can read every customer's phone number and order history, alter menu prices to `₹0.01`, delete all orders, or self-approve loyalty rewards. In a multi-tenant SaaS, every franchise and cafe would expose its data to every other tenant and the public.
- **Proposed Change:** Drop all permissive policies in the new schema (`supabase/migrations/18_rls_policies.sql`). Enforce strict role- and membership-checked policies using JWT `auth.uid()` mapped via `user_roles`, `franchise_members`, and `cafe_members`. Route anonymous customer actions (QR menu lookup, order creation, phone-scoped order tracking, reward lookup/claim) exclusively through `SECURITY DEFINER` PostgreSQL RPCs or Edge Functions.
- **Risk of Modification:** Critical — existing direct browser queries from `anon` will immediately fail unless migrated to authenticated sessions or scoped RPCs.
- **Dependencies:** `authService.ts`, `orderService.ts`, `menuService.ts`, `rewardService.ts`, `salesReportService.ts`, `15_database_functions.sql`, `18_rls_policies.sql`.
- **Testing Requirements:** Automated PostgreSQL/PostgREST RLS tests executing `SELECT`/`INSERT`/`UPDATE`/`DELETE` and RPC calls as `anon`, `staff`, `cafe_admin` (Cafe A1 vs Cafe A2), `franchise_admin` (Franchise A vs Franchise B), and `master_admin`.

### SEC-02: Hardcoded Admin Fallback Password & `sessionStorage` Auth Bypass
- **File Name:** `src/services/authService.ts` (lines 10–53)
- **Current Implementation:** `isAuthenticated()` checks only `sessionStorage.getItem("suto_cafe_admin_session") !== null`. If `supabase.auth.signInWithPassword` fails or Supabase is unconfigured, `loginAdmin()` checks a hardcoded password string (`<REDACTED>`) and accepts **any email** if the password matches.
- **Existing Problem:** The admin password is embedded in the compiled JS bundle (`dist/assets/*.js`), any visitor can bypass login via `sessionStorage.setItem(...)` in DevTools, and fallback login leaves the Supabase client `anon` (no real JWT).
- **Proposed Change:** Remove the hardcoded fallback password completely. Authenticate strictly via Supabase Auth (`signInWithPassword`, `getSession`, `onAuthStateChange`). Fetch authoritative user profile, `is_active`/suspension status, and organization memberships from the database (`get_my_auth_context()` RPC). Never trust client-stored role or tenant IDs.
- **Risk of Modification:** High — requires provisioning real Supabase Auth users for Master Admin, Franchise Admins, Cafe Admins, and Staff in the new Supabase project.
- **Dependencies:** `AdminLoginPage.tsx`, `App.tsx`, `02_profiles_and_user_roles.sql`, `03_franchises.sql`, `05_cafes_and_cafe_members.sql`.
- **Testing Requirements:** Test valid login, wrong password rejection, suspended user rejection, suspended franchise/cafe rejection, forged `sessionStorage` rejection, session expiry handling, and password reset.

### SEC-03: Hardcoded Production Supabase Credentials in Source & `.env.example`
- **File Name:** `src/services/supabaseClient.ts` (lines 3–8), `.env.example` (lines 10–11)
- **Current Implementation:** `supabaseClient.ts` embeds `DEFAULT_SUPABASE_URL` and `DEFAULT_SUPABASE_ANON_KEY` pointing to the original production Supabase project; `.env.example` contains live-looking credentials.
- **Existing Problem:** Risks accidentally connecting the new development/SaaS frontend to the original production database, and leaks production endpoint/anon key in version control.
- **Proposed Change:** Remove hardcoded `DEFAULT_SUPABASE_*` constants from `supabaseClient.ts`; require `import.meta.env.VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. Replace `.env.example` values with placeholders (`https://your-new-project.supabase.co`). Ensure `SUPABASE_SERVICE_ROLE_KEY` is never exposed to any `VITE_*` variable.
- **Risk of Modification:** Low.
- **Dependencies:** `.env.local`, `.env.example`, Vercel environment variables.
- **Testing Requirements:** Verify build fails gracefully or displays setup error when env vars are missing; grep compiled `dist/` to ensure zero service-role keys or original Supabase project URLs exist.

### SEC-04: Client-Trusted Order Pricing, Totals & Table Tampering
- **File Name:** `src/customer/MenuPage.tsx` (lines 155–165), `src/services/orderService.ts` (lines 82–137)
- **Current Implementation:** Browser JavaScript computes `unit_price`, `subtotal`, and `total_amount`, and inserts directly into `orders` and `order_items` using client-supplied `table_number`.
- **Existing Problem:** A malicious client can submit an order with `total_amount = 0.01`, `unit_price = 0`, unavailable items, or inject an order into another table or another cafe.
- **Proposed Change:** Implement `create_order(p_cafe_code, p_table_token, p_customer_name, p_customer_phone, p_items_json)` as a `SECURITY DEFINER` PostgreSQL RPC (with `SET search_path = public, pg_temp`) that resolves `(cafe_id, table_id)` from active `qr_codes` + active `cafe_tables` + active `cafes` + active `franchises`, validates all `menu_item_id`s belong to that `cafe_id` and `is_available = true`, calculates `unit_price`, `subtotal`, and `total_amount` from database prices inside a single transaction, and marks the table `Occupied`.
- **Risk of Modification:** High — changes order submission payload and response shape.
- **Dependencies:** `MenuPage.tsx`, `orderService.ts`, `qr_codes`, `cafe_tables`, `menu_items`, `orders`, `order_items`.
- **Testing Requirements:** Attempt tampered prices, negative quantities, unavailable items, items from Cafe B submitted to Cafe A's QR token, and revoked QR tokens — all must fail server-side.

### SEC-05: Non-Atomic Client-Driven Loyalty Calculations & Unverified Claims
- **File Name:** `src/services/rewardService.ts` (lines 380–519, 610–769, 832–946)
- **Current Implementation:** Claim submission, stamp calculation, reward unlock, and cycle advancement execute as 2–3 sequential browser PostgREST calls without DB transactions or row locks.
- **Existing Problem:** Race conditions on concurrent admin clicks double-award stamps; partial failures leave inconsistent DB state; customers can submit claims for spoofed `orderId`s or without backend validation.
- **Proposed Change:** Move `submit_reward_claim`, `approve_reward_claim`, `reject_reward_claim`, `redeem_customer_reward` into transactional `SECURITY DEFINER` PostgreSQL RPCs with `SELECT ... FOR UPDATE`, role/cafe membership checks for admin actions, feature-module checks (`rewards` enabled for the cafe's franchise), and partial unique index on pending claims.
- **Risk of Modification:** High.
- **Dependencies:** All 6 reward tables, `plan_features`, `RewardsPage.tsx`, `RewardsAdminTab.tsx`.
- **Testing Requirements:** Concurrency test firing two simultaneous `approve_reward_claim` calls (only 1 succeeds); unauthorized `anon` call to `approve_reward_claim` fails; disabled-module check fails.

### SEC-06: Public PII Exposure & Shared Kiosk `localStorage` Caching
- **File Name:** `supabase/schema.sql` (lines 202, 231, 236), `src/services/orderService.ts` (line 260)
- **Current Implementation:** Anonymous users can `SELECT *` on `orders`, `customer_rewards`, and `reward_verification_requests`. `fetchOrders()` writes all merged customer orders to `localStorage`.
- **Existing Problem:** Exposes customer names, phone numbers, and order histories publicly via PostgREST and in browser `localStorage` on shared devices.
- **Proposed Change:** Block `anon` `SELECT` on `orders`, `order_items`, `customer_rewards`, `reward_verification_requests`, `reward_stamp_history`, `reward_redemptions`. Expose customer order tracking and reward profile only through scoped RPCs requiring `(cafe_id, table_token/order_number, customer_phone)`. Do not cache admin-fetched orders in customer-accessible `localStorage`; Master Admin analytics views must aggregate sales without exposing customer PII unnecessarily.
- **Risk of Modification:** Medium.
- **Dependencies:** `orderService.ts`, `rewardService.ts`, `OrdersPage.tsx`, `RewardsPage.tsx`.
- **Testing Requirements:** Verify `anon` `GET /rest/v1/orders` returns `0` rows / `401`/`403` permission denied; verify Master Admin dashboard queries do not return customer phone numbers.

### SEC-07: Unsanitized PostgREST `.or()` Filter String Interpolation
- **File Name:** `src/services/rewardService.ts` (lines 1223, 1294)
- **Current Implementation:** Interpolates `requestId` and `activityId` directly into `.or()` filter strings (`id.eq.${requestId},and(...)`).
- **Existing Problem:** Unvalidated characters in IDs can alter PostgREST filter syntax.
- **Proposed Change:** Validate all UUID parameters against `UUID_REGEX` before querying, or replace `.or()` interpolation with parameterized `.eq()` / RPC calls.
- **Risk of Modification:** Low.
- **Dependencies:** `rewardService.ts`.
- **Testing Requirements:** Unit test rejecting malformed UUID inputs in service methods.

### SEC-08: Unscoped Global Wipe (`clearAllOrders()`)
- **File Name:** `src/services/orderService.ts` (lines 476–493), `src/pages/admin/AdminDashboardPage.tsx` (line 910)
- **Current Implementation:** Clicking "Clear All Orders" in the "Today's Orders" tab deletes every row in `order_items` and `orders` across all dates (`neq("id", "00000000-...")`).
- **Existing Problem:** One click wipes entire historical sales and audit records for the business.
- **Proposed Change:** Remove global destructive wipe; scope any Today cleanup strictly to archiving/cancelling uncompleted today orders (or disallow hard deletion of orders altogether in favor of `Cancelled` status + audit log in `activity_logs`).
- **Risk of Modification:** Medium (behavior change on "Clear All Orders" button — clearly flagged for approval).
- **Dependencies:** `AdminDashboardPage.tsx`, `orderService.ts`, `activity_logs`.
- **Testing Requirements:** Verify historical orders from past dates cannot be wiped from Today's Orders tab and admin cancellations are logged in `activity_logs`.

### SEC-09 & SEC-10: `window.open` Tabnabbing & Partial Excel Formula Sanitization
- **File Name:** `src/customer/MenuPage.tsx` (line 179), `src/services/salesReportService.ts` (lines 20–27, 327–334)
- **Current Implementation:** `MenuPage.tsx:179` calls `window.open(whatsAppUrl, "_blank")` without `"noopener,noreferrer"`. `salesReportService.ts` sanitizes `orderId`, `customerName`, and `customerPhone` with `sanitizeFormulaInput()`, but passes `r.orderName` unsanitized.
- **Existing Problem:** Minor tabnabbing risk and potential formula injection if a menu item name begins with `=`, `+`, `-`, `@`.
- **Proposed Change:** Pass `"noopener,noreferrer"` in `window.open`; apply `sanitizeFormulaInput(multiLineOrderItems)` in `exportToExcel`.
- **Risk of Modification:** Low.
- **Dependencies:** `MenuPage.tsx`, `salesReportService.ts`.
- **Testing Requirements:** Unit test verifying Excel cell value for item named `=SUM(A1)` is prefixed with `'`.

### SEC-11: Missing Rate Limiting & Audit Logging
- **File Name:** `src/pages/admin/AdminLoginPage.tsx`, `src/customer/MenuPage.tsx`, `src/customer/RewardsPage.tsx`
- **Current Implementation:** No server-side rate limiting on order creation, reward claims, or login attempts; no persistent administrative `activity_logs`.
- **Existing Problem:** Susceptible to spam orders, reward claim flooding, and untraceable admin actions.
- **Proposed Change:** Enforce DB/RPC cooldown/throttling (e.g., max pending orders per table/minute, single pending reward claim per cycle, Supabase Auth built-in rate limits) and log all critical administrative actions (`franchise/cafe/model/user/menu/order/reward/QR` mutations) into `activity_logs`.
- **Risk of Modification:** Low-Medium.
- **Dependencies:** `13_notifications_and_activity_logs.sql`, `15_database_functions.sql`, `16_database_triggers.sql`.
- **Testing Requirements:** Test rapid-fire order/claim spam throttling and verify `activity_logs` records actor, role, tenant, action, and timestamp.

---

## 3. Remediation Status Addendum (2026-12-25)

| Area | Status | Notes |
|---|---|---|
| Storage SVG XSS & cross-tenant folder paths | **Fixed in SQL (pending live apply)** | `26_security_and_rpc_hardening.sql` removes `image/svg+xml`, enforces `cafes.franchise_id = folder[2]`, adds UUID regex guards; client MIME/size checks in `cafeSettingsService.ts`. |
| Arbitrary `p_user_id` probing in helper RPCs | **Fixed in SQL (pending live apply)** | `_can_inspect_user()` guard added in migration `26`. |
| Edge Function CORS, pagination & cross-tenant hijack | **Fixed locally (pending deploy)** | `supabase/functions/admin-provision-user/index.ts` restricts CORS via `ALLOWED_ORIGINS`, paginates user lookup, blocks cross-tenant reuse & multi-tenant global suspend/reset. |
| Reward claim integrity & terminal order states | **Fixed in SQL (pending live apply)** | Migration `26` enforces `PENDING`, `expiry_date`, `visit_number` bounds, order phone ownership, and locks `Completed`/`Cancelled` transitions. |
| Security headers & `.env.example` hygiene | **Fixed & verified** | `vercel.json` sets `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`; `.env.example` sanitized. |
| Admin destructive action confirmations | **Fixed & verified** | All native `window.confirm()` / `confirm()` calls replaced with accessible `ConfirmModal` + `ToastProvider`. |
| `Free-OTP-Gateway-main` security review | **Rejected — not integrated** | Runs `NanoHTTPD` over plaintext HTTP `:8080`, accepts API keys in query strings (`?api_key=`), relies on a single Android phone (SPOF), and poses India DLT compliance risk. |
| Local `Credential.txt` file | **Pending manual user action** | File exists locally (never read or committed; ignored via `.gitignore`). Rotate any credentials inside it and delete manually. |
| Anonymous customer phone lookup hardening | **Pending live environment verification** | `VITE_API_BASE_URL` Spring Boot mode uses signed HMAC `X-Tracking-Token`; direct Supabase mode relies on RPC scoping and should be verified via `rls_and_integrity_tests.sql`. |
