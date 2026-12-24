# 09 — Security Architecture Audit

> [!IMPORTANT]
> **Secret Handling Policy:** No passwords, API keys, or JWT tokens are printed in this report. All references use file paths, line numbers, and redacted placeholders.

---

## 1. Security Findings Summary

| Severity | Count | Key Themes |
|---|---:|---|
| **Critical** | 2 | Open `USING (true)` RLS across all 11 tables; hardcoded client-side admin password & `sessionStorage` bypass |
| **High** | 3 | Client-trusted order totals/prices; embedded Supabase anon key in tracked `.env.example` & source; non-atomic client-driven reward state |
| **Medium** | 3 | Public PII exposure (customer names/phones/orders); PostgREST `.or()` filter interpolation on unvalidated IDs; unvalidated `clearAllOrders` global wipe |
| **Low** | 2 | `window.open` missing `noopener,noreferrer` in `MenuPage.tsx`; partial Excel formula sanitization (`orderName` unsanitized) |
| **Informational** | 2 | Static password/email login form lacks rate limiting; `npm audit` not run (offline/no-install constraint) |

---

## 2. Detailed Findings

### [CRITICAL-01] Permissive Row Level Security (`USING (true)`) on All 11 Database Tables
- **Evidence:** `supabase/schema.sql:139-249` enables RLS on all 11 tables and creates `SELECT`, `INSERT`, `UPDATE`, and `DELETE` policies with `USING (true)` and `WITH CHECK (true)` for `public` (which includes unauthenticated `anon` requests).
- **Impact:** Any anonymous internet user with the project's public `anon` key can:
  - Read every customer's full name, phone number, and order history (`orders`, `customer_rewards`).
  - Delete all orders (`orders`, `order_items`), categories, or menu items.
  - Modify menu item prices to `0.01` (`menu_items`).
  - Self-approve reward verification requests (`reward_verification_requests`) or set `customer_rewards.status = 'UNLOCKED'`.
- **Recommended Solution:** Restrict `anon` policies strictly:
  - `categories`, `menu_items`, `rewards`, `reward_activities`: `SELECT` only for `anon`; `INSERT/UPDATE/DELETE` restricted to authenticated admin users (e.g., `auth.jwt() ->> 'role' = 'admin'` or an `admin_users` lookup table).
  - `orders`, `order_items`, `reward_verification_requests`: move creation/lookup behind Supabase Edge Functions or `SECURITY DEFINER` PostgreSQL RPCs scoped by phone/session token rather than public `SELECT USING (true)` and `UPDATE/DELETE USING (true)`.

### [CRITICAL-02] Hardcoded Admin Fallback Password & Client-Only Session Check
- **Evidence:**
  - `src/services/authService.ts:19-21`: `isAuthenticated()` only checks `sessionStorage.getItem("suto_cafe_admin_session") !== null`.
  - `src/services/authService.ts:43-50`: If `supabase.auth.signInWithPassword` fails or throws, `loginAdmin()` checks `(email.toLowerCase() === "admin@sutocafe.com" && pass === "<REDACTED>") || pass === "<REDACTED>"` — meaning **any arbitrary email** logs in as `"admin"` if the hardcoded password matches!
- **Impact:**
  1. The admin password is compiled directly into the public client JS bundle (`dist/assets/*.js`) and trivially extracted via DevTools or `strings`.
  2. Any visitor can bypass login completely in the browser console via `sessionStorage.setItem("suto_cafe_admin_session", '{"email":"a@b.com","role":"admin"}')`.
  3. Even when logged in via fallback, the Supabase client remains `anon` (no admin JWT), forcing the database to rely on open RLS.
- **Recommended Solution:** Remove the hardcoded fallback password entirely; require real Supabase Auth (`supabase.auth.getSession()` + `onAuthStateChange()`), verify admin role via JWT `app_metadata` or an `admin_users` table, and enforce admin authorization in PostgreSQL RLS.

### [HIGH-01] Client-Trusted Order Pricing & Totals
- **Evidence:** `src/customer/MenuPage.tsx:155-165`, `src/services/orderService.ts:82-92,128-137`.
  - The browser calculates `unit_price`, `subtotal`, and `total_amount` and inserts them directly into `orders` and `order_items`.
- **Impact:** A malicious user can craft a PostgREST `INSERT` or manipulate memory/storage to place an order for expensive items with `total_amount = 1.00` or `unit_price = 0`.
- **Recommended Solution:** Implement a `SECURITY DEFINER` PostgreSQL RPC `create_order(table_number, customer_name, customer_phone, items[])` that looks up authoritative prices and `is_available` flags from `public.menu_items`, computes line subtotals and `total_amount` server-side, and executes in a single transaction.

### [HIGH-02] Live Supabase URL & Anon Key Committed in `.env.example` and Source Code
- **Evidence:** `.env.example:10-11` and `src/services/supabaseClient.ts:3-5` contain hardcoded `DEFAULT_SUPABASE_URL` and `DEFAULT_SUPABASE_ANON_KEY` values (`<REDACTED>`).
- **Impact:** While Supabase `anon` keys are intended for browser use *when protected by strict RLS*, committing them in `.env.example` and source alongside `USING (true)` policies publicly exposes full database write/delete access in git history.
- **Recommended Solution:** Remove real keys from `.env.example` (use placeholder strings) and `supabaseClient.ts` (require `VITE_SUPABASE_*` env vars), rotate the Supabase anon key if needed after locking down RLS, and verify `.env.local` stays gitignored.

### [HIGH-03] Non-Atomic Client-Driven Loyalty Stamp & Redemption Logic
- **Evidence:** `src/services/rewardService.ts:380-519,610-769,832-946`.
- **Impact:** Customers can submit claims without proof of a `Completed` order (or spoof `orderId`); concurrent admin approvals can double-increment `current_stamp_count`; partial network failures leave `reward_verification_requests` `APPROVED` without updating `customer_rewards` or `reward_stamp_history`.
- **Recommended Solution:** Move claim submission, approval, rejection, and redemption into transactional PostgreSQL RPC functions with row-level locks (`SELECT ... FOR UPDATE`) and unique partial indexes on pending claims.

### [MEDIUM-01] Public PII Exposure (Names, Phone Numbers, Order History)
- **Evidence:** `orders` (`customer_name`, `customer_phone`), `customer_rewards`, and `reward_verification_requests` allow `SELECT USING (true)` to `anon`. Additionally, `fetchOrders()` (`orderService.ts:260`) caches all customer orders in `localStorage` (`suto_cafe_orders_history`).
- **Impact:** Anyone can scrape all customer phone numbers and order histories via PostgREST, or inspect shared/kiosk browser `localStorage`.
- **Recommended Solution:** Restrict `SELECT` on `orders` and reward tables; expose customer order tracking via an RPC requiring matching `(order_number, customer_phone)` or OTP/session token.

### [MEDIUM-02] Unsanitized PostgREST `.or()` Filter String Interpolation
- **Evidence:** `src/services/rewardService.ts:1223` (`id.eq.${requestId},and(...)`) and `rewardService.ts:1294` (`id.eq.${activityId},visit_number.eq.${target.visitNumber}`) interpolate IDs directly into `.or()` filter syntax. (Phone queries in `orderService.ts:289` and `rewardService.ts:279` normalize to digits first, mitigating injection there.)
- **Impact:** Unexpected characters (commas, parentheses, dots) in an ID could alter PostgREST `.or()` filter parsing.
- **Recommended Solution:** Validate UUIDs with `UUID_REGEX` before constructing `.or()` filters, or use separate parameterized `.eq()` calls.

### [MEDIUM-03] Unscoped Global Wipe in `clearAllOrders()`
- **Evidence:** `src/services/orderService.ts:485-487` deletes every row in `order_items` and `orders` across all dates (`neq("id", "00000000-...")`), triggered from a button labeled *"Clear All Orders"* inside the *"Today's Orders"* tab (`AdminDashboardPage.tsx:910`).
- **Impact:** An admin clicking "Clear All Orders" in the Today view permanently deletes all historical sales and order records across all past dates.
- **Recommended Solution:** Scope the Today tab action strictly to today's orders or require an explicit typed confirmation for destructive historical wipes.

### [LOW-01] `window.open` Missing `noopener,noreferrer`
- **Evidence:** `src/customer/MenuPage.tsx:179` calls `window.open(whatsAppUrl, "_blank")` without `"noopener,noreferrer"` (whereas `RewardsPage.tsx:161` includes them).
- **Recommended Solution:** Pass `"noopener,noreferrer"` as the third argument.

### [LOW-02] Partial CSV/Excel Formula Injection Sanitization
- **Evidence:** `src/services/salesReportService.ts:20-27,327-334` sanitizes `orderId`, `customerName`, and `customerPhone` with `sanitizeFormulaInput()`, but passes `r.orderName` (built from menu item names) directly without `sanitizeFormulaInput()`.
- **Recommended Solution:** Apply `sanitizeFormulaInput(multiLineOrderItems)` as well.

### [INFO-01] No XSS via `dangerouslySetInnerHTML` or `eval`
- **Evidence:** React JSX auto-escapes all interpolated strings across all components; no `dangerouslySetInnerHTML`, `innerHTML`, or `eval` usages exist. `CustomerInfoForm` also rejects `<[^>]*>` tags (`orderUtils.ts:22`).

### [INFO-02] No File Upload Surface
- **Evidence:** `MenuItemEditorModal.tsx` accepts an external `imageUrl` text input validated strictly for `http:` or `https:` protocol (`menuService.ts:300-307`). No Supabase Storage bucket or multipart upload exists.
