# 14 — Dependency and Impact Mapping

## 1. Component-to-Service-to-Database Matrix

| Frontend Module | Hooks / Utils Used | Services Called | Database Tables Touched | Web Storage Keys |
|---|---|---|---|---|
| `src/App.tsx` | `useTable` | `authService` | None directly | `suto_cafe_admin_session` |
| `src/customer/MenuPage.tsx` | `useMenuData`, `useCart`, `orderUtils`, `customerUtils` | `orderService` (`saveOrder`, `fetchCustomerOrders`) | `categories`, `menu_items`, `orders`, `order_items`, `tables` | `suto-cafe-cart-table-*`, `suto_cafe_customer_profile`, `suto_cafe_orders_history` |
| `src/customer/OrdersPage.tsx` | None (`cafeConfig` only) | None (receives props from `MenuPage`) | None directly | None |
| `src/customer/RewardsPage.tsx` | `dateUtils` | `rewardService`, `orderService` (`fetchCustomerOrders`) | `rewards`, `reward_activities`, `customer_rewards`, `reward_verification_requests`, `reward_stamp_history` | `suto_cafe_reward_*_v2` |
| `src/customer/AccountPage.tsx` | `cafeConfig` | None | None | None |
| `src/components/CustomerInfoForm.tsx` | `orderUtils`, `customerUtils` | None | None | `suto_cafe_customer_profile` |
| `src/pages/admin/AdminLoginPage.tsx` | `cafeConfig` | `authService` (`loginAdmin`) | Supabase Auth | `suto_cafe_admin_session` |
| `src/pages/admin/AdminDashboardPage.tsx` | `dateUtils`, `cafeConfig` | `orderService`, `menuService`, `rewardService`, `authService` | `orders`, `order_items`, `tables`, `categories`, `menu_items`, `reward_verification_requests` | `suto_cafe_admin_notifications_v2`, `suto_cafe_orders_history`, `suto_cafe_local_*` |
| `src/components/admin/RewardsAdminTab.tsx` | `dateUtils` | `rewardService` | All 6 `reward*` tables | All 6 `suto_cafe_reward_*_v2` keys |
| `src/components/admin/SalesReportTab.tsx` | `dateUtils` | `salesReportService` (falls back to `orderService`) | `orders`, `order_items` | `suto_cafe_orders_history` (fallback) |
| `src/pages/admin/QRCodesPage.tsx` + `TableQRCard.tsx` | `cafeConfig` | None (`qrcode.react`) | None | None |

---

## 2. Shared Utility & Configuration Dependencies

| Shared Module | Consumers | Impact Radius if Modified |
|---|---|---|
| `src/types/index.ts` & `src/types/rewards.ts` | Nearly every file in `src/` | High — TypeScript compiler (`tsc`) checks all consumers |
| `src/data/cafeConfig.ts` | `useTable`, `Header`, `InvalidTable`, `FoodCard`, `CartBar`, `CartDrawer`, `OrderReviewModal`, `OrderConfirmation`, `OrdersPage`, `AccountPage`, `TableQRCard`, `QRCodesPage`, `AdminLoginPage`, `AdminDashboardPage`, `NewOrderModal`, `NotificationPanel`, `OrderDetailsModal`, `orderUtils`, `salesReportService` | High — changing `totalTables` or `currencySymbol` affects QR generation, table validation, UI formatting, and WhatsApp/PDF/Excel |
| `src/utils/dateUtils.ts` | `AdminDashboardPage`, `OrderDetailsModal`, `RewardsPage`, `RewardsAdminTab`, `SalesReportTab`, `salesReportService` | High — governs Today's Sales reset, Order History date filtering, and Sales Report bounds |
| `src/utils/orderUtils.ts` | `MenuPage`, `CustomerInfoForm`, `OrderConfirmation` | Medium — governs phone/name validation, Order ID format, and WhatsApp message format |
| `src/services/supabaseClient.ts` | `authService`, `menuService`, `orderService`, `rewardService`, `salesReportService` | Critical — all database & auth connectivity |

---

## 3. Browser Storage Key Inventory

| Storage | Key | Owner Module(s) | Purpose |
|---|---|---|---|
| `sessionStorage` | `suto-cafe-cart-table-<N>` (or `suto-cafe-cart`) | `useCart.ts` | Persists active table cart across page refresh |
| `sessionStorage` | `suto_cafe_admin_session` | `authService.ts` | Stores `{ email, role }` admin login state |
| `localStorage` | `suto_cafe_customer_profile` | `customerUtils.ts` | Remembers `{ name, phone }` across visits |
| `localStorage` | `suto_cafe_local_categories` | `menuService.ts` | Cached categories fallback |
| `localStorage` | `suto_cafe_local_menu_items` | `menuService.ts` | Cached menu items fallback |
| `localStorage` | `suto_cafe_orders_history` | `orderService.ts` | Merged local/remote order cache |
| `localStorage` | `suto_cafe_admin_notifications_v2` | `AdminDashboardPage.tsx` | Today's admin notifications & cleared event IDs |
| `localStorage` | `suto_cafe_reward_campaign_v2` | `rewardService.ts` | Active campaign cache |
| `localStorage` | `suto_cafe_reward_activities_v2` | `rewardService.ts` | Reward activity rules cache |
| `localStorage` | `suto_cafe_customer_rewards_v2` | `rewardService.ts` | Customer reward profiles cache |
| `localStorage` | `suto_cafe_reward_requests_v2` | `rewardService.ts` | Verification requests cache |
| `localStorage` | `suto_cafe_stamp_history_v2` | `rewardService.ts` | Stamp history cache |
| `localStorage` | `suto_cafe_reward_redemptions_v2` | `rewardService.ts` | Redemptions cache |

---

## 4. Quick File Impact Reference (Before Making Future Changes)

| Planned Change | Files You Must Inspect & Update Together |
|---|---|
| **Add/Modify Order Status** | `src/types/index.ts`, `src/services/orderService.ts` (`VALID_ORDER_STATUSES`, table sync), `src/customer/OrdersPage.tsx`, `src/pages/admin/AdminDashboardPage.tsx`, `src/components/admin/OrderDetailsModal.tsx`, `src/services/salesReportService.ts` |
| **Add Table Count (> 10 tables)** | `src/data/cafeConfig.ts` (`totalTables`), `supabase/schema.sql` (`tables` seed), `src/pages/admin/QRCodesPage.tsx` (`tableNumber === 10` print break in `TableQRCard.tsx`) |
| **Change Menu Schema / Fields** | `supabase/schema.sql`, `src/types/index.ts`, `src/data/menuData.ts`, `src/services/menuService.ts`, `src/components/FoodCard.tsx`, `src/components/admin/MenuItemEditorModal.tsx`, `src/pages/admin/AdminDashboardPage.tsx` |
| **Modify Rewards Logic / Visit Steps** | `supabase/schema.sql`, `src/types/rewards.ts`, `src/services/rewardService.ts`, `src/customer/RewardsPage.tsx` (fix hardcoded Visits 1–3), `src/components/admin/RewardsAdminTab.tsx` |
| **Harden Security (Auth + RLS)** | `supabase/schema.sql` (policies + RPCs), `src/services/authService.ts`, `src/services/supabaseClient.ts`, `src/services/orderService.ts`, `src/services/menuService.ts`, `src/services/rewardService.ts`, `src/App.tsx` |
| **Improve Performance / Code-Split** | `src/App.tsx`, `src/pages/admin/AdminDashboardPage.tsx`, `src/services/salesReportService.ts`, `src/services/orderService.ts` |
