# Existing Feature Inventory — Suto Cafe (`Cafora` Copy)

**Audit Date:** December 6, 2026  
**Objective:** Exhaustive inventory of all implemented customer, admin, loyalty, QR, and reporting features verified directly in `src/` and `supabase/`, documenting how each must be preserved and adapted for the Multi-Franchise & Multi-Cafe SaaS platform.

---

## 1. Customer-Side Features

### Feature F-01: Customer QR Table Detection & Invalid Table Guard
- **File Name:** `src/App.tsx` (lines 63–83), `src/hooks/useTable.ts` (lines 1–52), `src/components/InvalidTable.tsx` (lines 1–51)
- **Current Implementation:** Parses `?table=1..10` from URL query string against hardcoded `cafeConfig.totalTables = 10`. Invalid/missing table on `/menu` renders `InvalidTable` with a 1–10 demo picker and "Staff / Admin Portal" link. Root `/` without `?table=` opens the Admin Portal.
- **Existing Problem:** Predictable integer query parameter (`?table=1`) with no cafe identifier or cryptographic token; changing the URL number switches tables arbitrarily; hardcoded limit of 10 tables.
- **Proposed Change:** Support `/menu/:cafePublicCode/:tableToken` resolved via database RPC `resolve_qr_menu_context(cafe_code, table_token)`. Reject invalid, inactive, archived, or revoked QR tokens, and suspended cafes/franchises with a clear status screen. Keep a dev-only/demo testing helper strictly gated in development builds if needed.
- **Risk of Modification:** High — primary entry point for every dining customer.
- **Dependencies:** `cafe_tables`, `qr_codes`, `cafes`, `franchises`, `MenuPage.tsx`.
- **Testing Requirements:** E2E tests for valid token, revoked token, deleted table, suspended cafe/franchise, and cross-cafe token mismatch.

### Feature F-02: Customer QR Menu, Veg/Non-Veg Badges & Category Navigation (Scroll-Spy)
- **File Name:** `src/customer/MenuPage.tsx` (lines 22–103, 219–263), `src/components/Header.tsx`, `src/components/CategoryNav.tsx`, `src/components/FoodCard.tsx`, `src/hooks/useMenuData.ts`, `src/services/menuService.ts`
- **Current Implementation:** Sticky navy header with cafe name/tagline and table pill; horizontal scrollable category pill bar (`CategoryNav`) that auto-centers active category and syncs via `requestAnimationFrame` scroll-spy; `FoodCard` displays veg/non-veg indicator, price (`₹`), image, description, availability badge ("Sold Out" / disabled stepper), and `+`/`-` quantity controls.
- **Existing Problem:** Initializes with static `SUTO CAFE` menu (`menuData.ts`) before Supabase resolves; lacks `cafe_id` scoping; `FoodCard` is un-memoized.
- **Proposed Change:** Preserve exact visual UX and scroll-spy behavior while fetching categories/items strictly for the resolved `cafe_id`, displaying cafe-specific logo/colors/name from `cafe_settings` (never falling back to hardcoded Suto Cafe items for a different tenant).
- **Risk of Modification:** Medium — visual identity must remain unchanged per Phase 8.
- **Dependencies:** `categories`, `menu_items`, `cafes`, `cafe_settings`.
- **Testing Requirements:** Verify Cafe A only displays Cafe A's menu items and unavailable items cannot be added/ordered.

### Feature F-03: Table-Scoped Shopping Cart & Cart Drawer
- **File Name:** `src/hooks/useCart.ts`, `src/components/CartBar.tsx`, `src/components/CartDrawer.tsx`
- **Current Implementation:** Persists item quantities in `sessionStorage` keyed by `suto-cafe-cart-table-${tableNumber}`. Displays floating bottom `CartBar` and slide-up `CartDrawer` with increment/decrement and live subtotal.
- **Existing Problem:** Storage key lacks `cafe_id`, risking cart collision if a customer visits two cafes in the same tab.
- **Proposed Change:** Scope `sessionStorage` key to `cafora_cart_${cafeId}_${tableId}` and resolve items strictly against the active cafe's loaded `menuItems`.
- **Risk of Modification:** Low.
- **Dependencies:** `MenuPage.tsx`, `FoodCard.tsx`, `CartDrawer.tsx`.
- **Testing Requirements:** Unit test cart persistence across refresh and isolation between two different `cafeId`s.

### Feature F-04: Customer Information Form & Indian Mobile Validation
- **File Name:** `src/components/CustomerInfoForm.tsx`, `src/utils/orderUtils.ts` (lines 8–24), `src/utils/customerUtils.ts`
- **Current Implementation:** Captures customer name (2–50 chars, alphabetic, no HTML tags) and 10-digit Indian mobile (`+91`/`91`/`0` normalized, `[6-9]\d{9}`). Saves profile in `localStorage` (`suto_cafe_customer_profile`).
- **Existing Problem:** Phone normalization logic is duplicated across 4 files (`RewardsPage` uses weaker validation).
- **Proposed Change:** Preserve exact validation rules (`[6-9]\d{9}` and name rules) in a single shared `normalizeIndianPhone()` / `isValidIndianPhone()` helper used by both checkout and rewards.
- **Risk of Modification:** Low.
- **Dependencies:** `MenuPage.tsx`, `AccountPage.tsx`, `RewardsPage.tsx`.
- **Testing Requirements:** Unit tests for valid/invalid Indian phone numbers and XSS/script-tag rejection in names.

### Feature F-05: Order Review, Submission, Server Calculation & WhatsApp Dispatch
- **File Name:** `src/components/OrderReviewModal.tsx`, `src/components/OrderConfirmation.tsx`, `src/customer/MenuPage.tsx` (lines 148–194), `src/services/orderService.ts` (lines 65–158), `src/utils/orderUtils.ts` (lines 30–73)
- **Current Implementation:** Review modal shows customer details, items, and total; clicking "Send Order on WhatsApp" generates `SC-YYYYMMDD-XXXX` client-side (UTC date), calls `saveOrder()`, opens `https://wa.me/<number>?text=...`, clears cart, and renders `OrderConfirmation` (with "Open WhatsApp Again" fallback button).
- **Existing Problem:**
  1. `MenuPage.tsx:168` ignores `saveOrder()` returning `false` and shows `OrderConfirmation` anyway.
  2. Client calculates prices and `totalAmount`.
  3. WhatsApp number falls back to hardcoded `"918080545648"`.
  4. `orderUtils.ts:31` uses UTC date instead of local date.
  5. `window.open` missing `"noopener,noreferrer"`.
- **Proposed Change:** Execute `create_order` PostgreSQL RPC taking `(cafe_code, table_token, customer_name, customer_phone, items[])` that validates QR token & item availability, computes authoritative unit prices and totals server-side, generates cafe-scoped `order_number` in local timezone, marks table `Occupied` atomically, and returns the saved order. Only show `OrderConfirmation`, clear cart, and open the **cafe-configured** WhatsApp URL if the RPC succeeds; display an error if it fails.
- **Risk of Modification:** Critical — core revenue-generating customer flow.
- **Dependencies:** `create_order` RPC, `cafes.whatsapp_number`, `qr_codes`, `menu_items`, `orders`, `order_items`, `cafe_tables`.
- **Testing Requirements:** Tests for server-side price tampering rejection, unavailable item rejection, revoked QR rejection, DB failure handling (cart preserved), and WhatsApp message formatting with cafe name & number.

### Feature F-06: Customer Live Order Tracking & Ready Notification Modal
- **File Name:** `src/customer/OrdersPage.tsx`, `src/components/customer/CustomerReadyModal.tsx`, `src/customer/MenuPage.tsx` (lines 105–135), `src/services/orderService.ts` (lines 268–353)
- **Current Implementation:** Polls `fetchCustomerOrders(phone)` every 4s, shows 5-stage progress timeline (`New` -> `Accepted` -> `Preparing` -> `Ready` -> `Completed` + `Cancelled` state) and past order history. Pops up `CustomerReadyModal` when an order reaches `"Ready"`.
- **Existing Problem:** Open `orders` `SELECT` RLS exposes all customers' orders; `notifiedOrderIds` in `useCallback` deps restarts the 4s timer; no `cafe_id` scoping.
- **Proposed Change:** Replace direct `orders` `SELECT` with `get_customer_orders(p_cafe_id, p_table_token, p_customer_phone)` RPC returning only matching customer orders for that cafe (masking/avoiding global PII exposure); move `notifiedOrderIds` to `useRef`. Preserve exact 5-stage UI and Ready popup.
- **Risk of Modification:** Medium.
- **Dependencies:** `get_customer_orders` RPC, `MenuPage.tsx`, `OrdersPage.tsx`, `CustomerReadyModal.tsx`.
- **Testing Requirements:** Verify customer at Cafe A only sees their own orders at Cafe A, and Ready popup triggers once per order without timer churn.

### Feature F-07: Customer Account Profile Tab
- **File Name:** `src/customer/AccountPage.tsx`, `src/components/customer/CustomerBottomNav.tsx`
- **Current Implementation:** Displays stored customer name, `+91` phone, current table session, quick navigation buttons (Menu, Orders, Rewards), and cafe branding footer.
- **Existing Problem:** Uses static `cafeConfig` and global `localStorage` customer profile.
- **Proposed Change:** Display dynamic cafe branding from tenant context and hide Rewards quick action/tab if the cafe's assigned franchise model disables the Rewards module.
- **Risk of Modification:** Low.
- **Dependencies:** Tenant context, feature module flags, `CustomerBottomNav.tsx`.
- **Testing Requirements:** Verify Rewards tab/button hides cleanly when disabled in franchise model.

### Feature F-08: Customer Digital Loyalty Rewards & Claim Submission
- **File Name:** `src/customer/RewardsPage.tsx`, `src/services/rewardService.ts`
- **Current Implementation:** 5-stamp loyalty card, multi-cycle tracking (`Cycle N`), phone registration, Visit 1–3 social/review tasks + Visit 4+ visit verification, single pending claim per cycle, stamp history audit log, and reward unlocked banner.
- **Existing Problem:**
  1. Visits 1–3 UI is hardcoded (`@sutocafe_nagpur`) instead of rendering `reward_activities` dynamically.
  2. Weak phone validation (`clean.length < 10`).
  3. Non-atomic/unsecured DB writes via open RLS.
  4. Global `customer_phone` unique key prevents per-cafe loyalty programs.
- **Proposed Change:** Gate availability by `rewards` feature module; scope to `(cafe_id, customer_phone)` (and evaluate optional multi-branch loyalty as separate recommendation); render all visit steps dynamically from `reward_activities`; route claim submission through `submit_reward_claim` RPC; enforce `isValidIndianPhone`.
- **Risk of Modification:** High — must preserve exact stamp/cycle/pending-claim rules.
- **Dependencies:** `rewards`, `reward_activities`, `customer_rewards`, `reward_verification_requests`, `reward_stamp_history`, RPCs.
- **Testing Requirements:** Test dynamic Visit 1–N rendering, duplicate claim rejection, cycle unlock state, and cross-cafe isolation.

---

## 2. Cafe Admin & Operations Features (Level 3 Target)

### Feature F-09: Admin Authentication & Session Management
- **File Name:** `src/pages/admin/AdminLoginPage.tsx`, `src/services/authService.ts`
- **Current Implementation:** Email/password form attempting `supabase.auth.signInWithPassword`, then falling back to a hardcoded password check in JS and storing `{ email, role }` in `sessionStorage`.
- **Existing Problem:** Critical security vulnerability (hardcoded password accepts any email; `sessionStorage` bypassable in DevTools; no role hierarchy; no password reset or suspension check).
- **Proposed Change:** Pure Supabase Auth (`signInWithPassword`, `getSession`, `onAuthStateChange`, `resetPasswordForEmail`, `signOut`), coupled with server-verified user profile, active/suspended status check, and role/membership resolution (`master_admin`, `franchise_admin`, `cafe_admin`, `staff`). Zero hardcoded passwords or fallback auth.
- **Risk of Modification:** Critical — gates all admin interfaces.
- **Dependencies:** Supabase Auth, `profiles`, `user_roles`, `franchise_members`, `cafe_members`.
- **Testing Requirements:** Auth tests for valid login per role, invalid credentials, suspended user/franchise/cafe rejection, password reset flow, and logout.

### Feature F-10: Cafe Admin Live Dashboard, New Order Popup, Looping Alarm & Notification Panel
- **File Name:** `src/pages/admin/AdminDashboardPage.tsx`, `src/components/admin/NewOrderModal.tsx`, `src/components/admin/NotificationPanel.tsx`, `src/assets/alarm_classic.mp3`
- **Current Implementation:** Today's KPI cards, active orders queue, 4s polling diffing `previousOrdersRef` for today's orders, `NewOrderModal` queue with Accept/Cancel buttons, looping MP3 alarm (`alarm_classic.mp3`), slide-over `NotificationPanel` (orders, status changes, reward requests) persisted per day in `localStorage`, and 12:00 AM midnight auto-reset.
- **Existing Problem:** Polls entire `orders`/`order_items`/`tables` across all history every 4s; mutates `tables` inside `fetchOrders`; not scoped by `cafe_id`.
- **Proposed Change:** Preserve exact live UX (new order popup queue, looping MP3 alarm, notification drawer, midnight auto-reset) while scoping queries strictly to `cafe_id` + today's window and subscribing to Supabase Realtime (`postgres_changes` on `orders` and `reward_verification_requests` filtered by `cafe_id`) with lightweight fallback refresh.
- **Risk of Modification:** High — kitchen staff rely on instant audio/visual alerts.
- **Dependencies:** Supabase Realtime, `orders`, `reward_verification_requests`, `notifications`.
- **Testing Requirements:** Verify new order for Cafe A triggers Cafe A's modal & alarm and NEVER triggers Cafe B's dashboard.

### Feature F-11: Order Status Workflow & Table Occupancy Management
- **File Name:** `src/pages/admin/AdminDashboardPage.tsx`, `src/components/admin/OrderDetailsModal.tsx`, `src/services/orderService.ts`
- **Current Implementation:** Status workflow `New -> Accepted -> Preparing -> Ready -> Completed` (plus `Cancelled`). Table grid displays tables `1..10` as `Occupied` or `Available` with active order count. `OrderDetailsModal` updates status or deletes an order.
- **Existing Problem:** `updateOrderStatus` ignores Supabase errors and returns `true`; `clearAllOrders` wipes all historical dates; hardcoded 10 tables.
- **Proposed Change:** Move status updates to `update_order_status` RPC + PostgreSQL trigger that atomically recalculates `cafe_tables.status` (`Occupied` vs `Available`). Render dynamic table list from `cafe_tables` (active tables, search/filter by Available/Occupied/Active Orders). Replace `clearAllOrders` wipe with safe "Archive/Close Today's Completed Orders" or require strict confirmation without deleting historical sales.
- **Risk of Modification:** High.
- **Dependencies:** `cafe_tables`, `orders`, `OrderDetailsModal.tsx`.
- **Testing Requirements:** Verify status transitions, table occupancy auto-sync on Complete/Cancel, and dynamic table counts (5, 10, 25+ tables).

### Feature F-12: Menu & Category CRUD
- **File Name:** `src/pages/admin/AdminDashboardPage.tsx`, `src/components/admin/CategoryEditorModal.tsx`, `src/components/admin/MenuItemEditorModal.tsx`, `src/services/menuService.ts`
- **Current Implementation:** Full create/edit/delete for categories (name, emoji icon, sort order; blocks deleting category with linked items) and menu items (name, category, description, price, image URL, `isVeg`, `isAvailable` quick toggle).
- **Existing Problem:** Lacks `cafe_id` scoping; editing non-UUID fallback items skips Supabase; `MenuItemEditorModal` only accepts external URLs (no storage upload option yet).
- **Proposed Change:** Scope all queries and mutations by `cafe_id` via RLS; optionally support Supabase Storage bucket (`cafe-assets/{franchise_id}/{cafe_id}/...`) alongside external URLs; prevent accidental deletion of categories with items at both UI and DB (`ON DELETE RESTRICT`) levels.
- **Risk of Modification:** Medium.
- **Dependencies:** `categories`, `menu_items`, `supabase.storage`.
- **Testing Requirements:** CRUD tests confirming Cafe Admin A cannot modify Cafe B's categories/items, and price `<= 0` or duplicate category names are rejected.

### Feature F-13: Order History & Date Analytics
- **File Name:** `src/pages/admin/AdminDashboardPage.tsx` (History tab)
- **Current Implementation:** Search/filter historical orders by Order ID, customer name/phone, date, and status; displays date-level summary metrics.
- **Existing Problem:** Loads entire unfiltered `orders` table on every 4s dashboard tick; no pagination.
- **Proposed Change:** Fetch history on-demand with server-side pagination, `cafe_id` filter, and date/status/search filters.
- **Risk of Modification:** Low-Medium.
- **Dependencies:** `orders`, `order_items`, `dateUtils.ts`.
- **Testing Requirements:** Pagination, date filter, and tenant isolation tests.

### Feature F-14: Admin Rewards Verification, Campaign Config & Redemption
- **File Name:** `src/components/admin/RewardsAdminTab.tsx`, `src/services/rewardService.ts`
- **Current Implementation:** 3 sub-tabs: Verification Requests (approve/reject/edit/create/delete/date-clear), Campaign & Activity Rules CRUD, and Customer Profile Lookup/Redeem/CRUD (with stamp history and `Cycle N -> N+1` redemption).
- **Existing Problem:** Duplicate 4s polling; non-atomic 3-table writes; UTC date split bug (`submittedAt.split("T")[0]`); uses `window.alert`/`confirm`; not tenant-scoped or module-gated.
- **Proposed Change:** Gate behind `rewards` feature module (enforced in DB RLS/RPC and hidden in UI if disabled); move approve/reject/redeem to atomic PostgreSQL RPCs; fix local date filtering; decompose into smaller sub-components; scope strictly to `cafe_id`.
- **Risk of Modification:** High — complex loyalty workflows and audit history.
- **Dependencies:** All 6 reward tables, `plan_features`, RPCs.
- **Testing Requirements:** End-to-end tests for claim approval, rejection, stamp cap at `required_visits`, unlock, redemption advancing cycle, and feature-disabled rejection.

### Feature F-15: Daily Sales Report & Excel / PDF Exports
- **File Name:** `src/components/admin/SalesReportTab.tsx`, `src/services/salesReportService.ts`
- **Current Implementation:** Date filter modes (`today`, `single`, `range`), KPI cards (Gross Sales, Net Sales excluding Cancelled, Eligible Orders, Cancelled, Items Sold, AOV, Highest Order), expandable 6-column table, `.xlsx` export via `ExcelJS` (with partial formula sanitization), and landscape A4 `.pdf` export via `jsPDF` + `jspdf-autotable`.
- **Existing Problem:**
  1. Static imports bloat customer bundle by >1.5 MB.
  2. PDF `summaryTop` coordinate bug on multi-page exports (`doc.addPage()`).
  3. Null-summary guard precedence bug in `SalesReportTab.tsx:99,114`.
  4. Missing `sanitizeFormulaInput()` on `r.orderName` in Excel.
  5. Hardcodes `cafeConfig.name` in report titles and filenames.
- **Proposed Change:** Gate behind `sales_reports` feature module; dynamically `import("exceljs")` and `import("jspdf")` on export click; scope queries by `cafe_id`; use dynamic cafe name in report title/filename; fix PDF page-break coordinate bug, Excel `orderName` sanitization, and `SalesReportTab` guard. Also expose aggregated (non-PII) sales views to Franchise Admin & Master Admin.
- **Risk of Modification:** Medium — export formatting must remain clean and accurate.
- **Dependencies:** `orders`, `order_items`, `cafes`, `plan_features`.
- **Testing Requirements:** Unit tests for Net vs Gross math, Excel formula sanitization, multi-page PDF summary placement, and tenant isolation.

### Feature F-16: Table QR Code Generator & A4 Print Sheet
- **File Name:** `src/pages/admin/QRCodesPage.tsx`, `src/components/TableQRCard.tsx`
- **Current Implementation:** Renders 10 hardcoded `TableQRCard` components (`?table=1..10`) with editable `baseUrl`, table filter, 512px PNG download (`QRCodeCanvas`), and A4 print CSS (`print:grid-cols-3`, hardcoded page break at `tableNumber === 10`).
- **Existing Problem:** Fixed to 10 tables; predictable URLs without opaque tokens; no QR regeneration/revocation; no custom QR card branding persistence.
- **Proposed Change:** Completely upgrade for Phase 3 (Dynamic Table & QR Management): load active `cafe_tables` + `qr_codes` from DB, support unlimited/plan-limited tables, opaque URLs (`/menu/{cafe_code}/{table_token}`), regenerate/revoke QR codes, bulk & individual downloads, customizable branding persisted in `cafe_settings`, and dynamic A4 print pagination (e.g., break every 9 cards instead of hardcoded `tableNumber === 10`).
- **Risk of Modification:** Medium-High.
- **Dependencies:** `cafe_tables`, `qr_codes`, `cafe_settings`, `plan_features`.
- **Testing Requirements:** Test generating 5, 10, 25+ tables, QR regeneration invalidating old token, PNG export, and print layout.
