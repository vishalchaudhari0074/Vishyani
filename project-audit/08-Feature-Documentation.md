# 08 — Feature and Business Logic Audit

Every feature documented below was verified directly from source files in `src/`. Features mentioned in `README.md` or `SUTO_CAFE_FULL_TEST_PLAN.md` that differ from actual implementation are explicitly noted.

---

## Feature Matrix

| # | Feature Name | Business Purpose | Frontend Files | Service / Util Files | DB Tables | Auth Required | Status |
|---|---|---|---|---|---|---|---|
| 1 | **QR Table Detection & Guard** | Lock customer session to table `1..10` from URL | `App.tsx`, `InvalidTable.tsx` | `useTable.ts`, `cafeConfig.ts` | None | Public | Implemented |
| 2 | **Customer Menu & Category Nav** | Browse veg/non-veg items with sticky category scroll-spy | `MenuPage.tsx`, `Header.tsx`, `CategoryNav.tsx`, `FoodCard.tsx` | `useMenuData.ts`, `menuService.ts`, `menuData.ts` | `categories`, `menu_items` | Public | Implemented |
| 3 | **Table-Scoped Shopping Cart** | Add/remove items with persistence across refreshes | `FoodCard.tsx`, `CartBar.tsx`, `CartDrawer.tsx` | `useCart.ts` | None (`sessionStorage`) | Public | Implemented |
| 4 | **Customer Details & Validation** | Capture/persist name & 10-digit Indian mobile | `CustomerInfoForm.tsx`, `AccountPage.tsx` | `orderUtils.ts`, `customerUtils.ts` | None (`localStorage`) | Public | Implemented |
| 5 | **Checkout, Order Creation & WhatsApp Dispatch** | Persist order to DB & open formatted WhatsApp message | `OrderReviewModal.tsx`, `OrderConfirmation.tsx`, `MenuPage.tsx` | `orderService.ts`, `orderUtils.ts` | `orders`, `order_items`, `tables` | Public | Implemented |
| 6 | **Live Order Tracking & Ready Popup** | Real-time 5-stage order progress & pickup popup | `OrdersPage.tsx`, `CustomerReadyModal.tsx`, `MenuPage.tsx` | `orderService.ts` | `orders`, `order_items` | Public | Implemented |
| 7 | **Customer Digital Loyalty Rewards** | 5-visit stamp card, social/visit claims & history | `RewardsPage.tsx`, `CustomerBottomNav.tsx` | `rewardService.ts`, `orderService.ts`, `dateUtils.ts` | `rewards`, `reward_activities`, `customer_rewards`, `reward_verification_requests`, `reward_stamp_history` | Public | Implemented (with hardcoded Visit 1-3 UI bug) |
| 8 | **Admin Authentication** | Gate admin dashboard & QR generator | `AdminLoginPage.tsx`, `App.tsx` | `authService.ts` | Supabase Auth (optional) | Admin | Implemented (insecure fallback) |
| 9 | **Admin Live Dashboard & Alarm** | KPI summary, 4s live polling, looping MP3 alarm & notifications | `AdminDashboardPage.tsx`, `NewOrderModal.tsx`, `NotificationPanel.tsx` | `orderService.ts`, `rewardService.ts`, `dateUtils.ts` | `orders`, `order_items`, `tables`, `reward_verification_requests` | Admin | Implemented |
| 10 | **Order Status & Table Occupancy Mgmt** | Advance order status (`New`..`Completed`/`Cancelled`), delete/clear orders, sync table status | `AdminDashboardPage.tsx`, `OrderDetailsModal.tsx` | `orderService.ts` | `orders`, `order_items`, `tables` | Admin | Implemented |
| 11 | **Menu & Category Management** | Full CRUD for categories & menu items + instant availability toggle | `AdminDashboardPage.tsx`, `CategoryEditorModal.tsx`, `MenuItemEditorModal.tsx` | `menuService.ts` | `categories`, `menu_items` | Admin | Implemented |
| 12 | **Order History & Date Analytics** | Search/filter all historical orders & view per-date sales stats | `AdminDashboardPage.tsx` | `orderService.ts`, `dateUtils.ts` | `orders`, `order_items` | Admin | Implemented |
| 13 | **Midnight 12:00 AM Auto-Reset** | Automatically roll over "Today's" metrics/notifications at midnight | `AdminDashboardPage.tsx`, `RewardsAdminTab.tsx`, `RewardsPage.tsx` | `dateUtils.ts` | None | N/A | Implemented |
| 14 | **Admin Rewards Verification & Redemption** | Approve/reject claims, edit/create/delete requests, configure campaign/activities, redeem & advance cycles | `RewardsAdminTab.tsx` | `rewardService.ts`, `dateUtils.ts` | All 6 reward tables | Admin | Implemented |
| 15 | **Table QR Code Generator & Print** | Generate, customize URL, download 512px PNG & print A4 QR cards | `QRCodesPage.tsx`, `TableQRCard.tsx` | `cafeConfig.ts` | None | Admin | Implemented |
| 16 | **Daily Sales Report & Excel/PDF Export** | Filter orders by today/single/range, compute net sales & export `.xlsx`/`.pdf` | `SalesReportTab.tsx` | `salesReportService.ts`, `dateUtils.ts` | `orders`, `order_items` | Admin | Implemented |

---

## Detailed Business Rules Verified in Code

1. **Table Validation (`useTable.ts:9-22`):** Accepts only integer `?table=` values between `1` and `cafeConfig.totalTables` (`10`). Root `/` without `?table=` or `/menu` opens the Admin Portal (`App.tsx:85-98`); `/menu` or `?table=<invalid>` opens `InvalidTable`.
2. **Cart Persistence (`useCart.ts:8-38`):** Keyed per table (`suto-cafe-cart-table-${tableNumber}`) in `sessionStorage`, so refreshing preserves the cart while closing the browser tab clears it.
3. **Order ID Format (`orderUtils.ts:30-35`):** `SC-YYYYMMDD-<4-digit>` (note: uses UTC date via `toISOString()`). On PostgreSQL `23505` collision, `orderService.ts:95-118` appends `-${100..999}`.
4. **Table Occupancy Rules (`orderService.ts:198-205,398-405`):** A table is `"Occupied"` if any order for that `table_number` has status in `["New", "Accepted", "Preparing", "Ready"]`, and `"Available"` when all orders are `"Completed"` or `"Cancelled"`.
5. **Sales Report Net vs Gross Rules (`salesReportService.ts:200-215`):**
   - `grossSales`: sum of `totalAmount` across all fetched orders (including `Cancelled`).
   - `totalSales` (Net Sales), `eligibleOrders`, `totalItemsSold`, `averageOrderValue`, `highestOrderValue`: exclude orders where `status === "Cancelled"`.
6. **Rewards Cycle Rules (`rewardService.ts:402-430,635-639,844-884`):**
   - Only one `PENDING` request allowed per cycle (`rewardService.ts:410-416`).
   - Duplicate `APPROVED` claims for the same `(cycleNumber, visitNumber)` are blocked (`rewardService.ts:419-430`).
   - Approving a claim increments `currentStampCount` by 1 (capped at `requiredVisits`). When `newStampCount >= requiredVisits`, `status` becomes `"UNLOCKED"` and `action` logs `"REWARD_UNLOCKED"`.
   - Redeeming an `"UNLOCKED"` reward logs `reward_redemptions` + `reward_stamp_history` (`REWARD_REDEEMED`), resets `currentVisitCount = 0` and `currentStampCount = 0`, increments `cycleNumber + 1`, and sets `status = "ACTIVE"`.
7. **Known Feature Gap (Rewards Config vs Customer UI):** `RewardsAdminTab` lets admins edit Visit 1–3 titles, descriptions, and external URLs in `reward_activities`, but `RewardsPage.tsx:431-594` renders hardcoded JSX for `currentVisitNumber === 1 | 2 | 3`, ignoring `currentActivity.title`, `description`, and `externalUrl`.
