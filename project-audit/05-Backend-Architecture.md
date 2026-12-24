# 05 — Backend Architecture Deep Analysis

## 1. Backend Architecture Reality

**Important Finding:** There is **no custom backend server** (no Node.js/Express, Python, Java, Go, or Supabase Edge Functions) in `c:\Users\visha\Downloads\suto-cafe-phase1-source`.

Instead, the application implements a **Serverless BaaS (Backend-as-a-Service) architecture** where the React SPA in the user's browser communicates directly with:
1. **Supabase PostgREST** (`https://<project>.supabase.co/rest/v1/...`) for all PostgreSQL table CRUD operations.
2. **Supabase GoTrue Auth** (`https://<project>.supabase.co/auth/v1/...`) for optional admin login/logout.
3. **Browser Web Storage (`localStorage` / `sessionStorage`)** acting as a synchronous local cache and offline fallback engine.
4. **WhatsApp Deep-Link (`https://wa.me/<number>?text=...`)** acting as the order-notification transport from the customer's device to the cafe's WhatsApp number.

---

## 2. "Backend" Module Equivalents (`src/services/`)

| Service File | Architectural Role | Database Tables Accessed | External / Browser APIs |
|---|---|---|---|
| `src/services/supabaseClient.ts` | BaaS client factory & configuration check | None | `@supabase/supabase-js` `createClient()`, `import.meta.env` |
| `src/services/authService.ts` | Admin authentication & session storage | `auth.users` (via Supabase Auth API) | `supabase.auth.signInWithPassword`, `signOut`, `sessionStorage` |
| `src/services/menuService.ts` | Category & Menu Item repository + validation | `categories`, `menu_items` | `localStorage` (`suto_cafe_local_categories`, `suto_cafe_local_menu_items`) |
| `src/services/orderService.ts` | Order creation, lookup, status mutation & table occupancy sync | `orders`, `order_items`, `tables` | `localStorage` (`suto_cafe_orders_history`) |
| `src/services/rewardService.ts` | Loyalty campaign, verification workflow, stamp awarding & redemption | `rewards`, `reward_activities`, `customer_rewards`, `reward_verification_requests`, `reward_stamp_history`, `reward_redemptions` | `localStorage` (6 `*_v2` keys) |
| `src/services/salesReportService.ts` | Sales report query & Excel/PDF binary generation | `orders`, `order_items` | `ExcelJS`, `jsPDF`, `jspdf-autotable`, `Blob`, `URL.createObjectURL` |

---

## 3. Effective API Surface (PostgREST & Auth Operations)

Because there are no custom HTTP controllers or REST endpoints, every "endpoint" below corresponds to a Supabase JS SDK call executed from `src/services/*.ts`:

| Operation | PostgREST / Auth Target | HTTP Method | Handler Function | Tables Accessed | Auth Required (Current RLS) |
|---|---|---|---|---|---|
| Admin Sign-In | `/auth/v1/token?grant_type=password` | `POST` | `loginAdmin` (`authService.ts:23`) | Supabase Auth | Public (has hardcoded fallback) |
| Admin Sign-Out | `/auth/v1/logout` | `POST` | `logoutAdmin` (`authService.ts:55`) | Supabase Auth | Session token |
| List Categories | `/rest/v1/categories?select=*&order=display_order.asc` | `GET` | `fetchCategories` (`menuService.ts:55`) | `categories` | **None** (`USING (true)`) |
| Create Category | `/rest/v1/categories` | `POST` | `saveCategory` (`menuService.ts:157`) | `categories` | **None** (`WITH CHECK (true)`) |
| Update Category | `/rest/v1/categories?id=eq.<uuid>` | `PATCH` | `saveCategory` (`menuService.ts:124`) | `categories` | **None** |
| Check & Delete Category | `/rest/v1/menu_items?select=id` & `/rest/v1/categories?id=eq.<uuid>` | `HEAD`/`GET`, `DELETE` | `deleteCategory` (`menuService.ts:195`) | `menu_items`, `categories` | **None** |
| List Menu Items | `/rest/v1/menu_items?select=*&order=created_at.asc` | `GET` | `fetchMenuItems` (`menuService.ts:243`) | `menu_items` | **None** |
| Create / Update / Delete Menu Item | `/rest/v1/menu_items` | `POST`/`PATCH`/`DELETE` | `saveMenuItem`, `deleteMenuItem` (`menuService.ts:278,424`) | `menu_items` | **None** |
| Create Order + Items + Occupy Table | `/rest/v1/orders`, `/rest/v1/order_items`, `/rest/v1/tables` | `POST`, `POST`, `PATCH` | `saveOrder` (`orderService.ts:65`) | `orders`, `order_items`, `tables` | **None** |
| Fetch All Orders & Sync Tables | `/rest/v1/orders`, `/rest/v1/order_items`, `/rest/v1/tables` | `GET`, `GET`, `GET`, `PATCH` | `fetchOrders` (`orderService.ts:160`) | `orders`, `order_items`, `tables` | **None** |
| Fetch Customer Orders by Phone | `/rest/v1/orders?or=...`, `/rest/v1/order_items?order_id=in.(...)` | `GET` | `fetchCustomerOrders` (`orderService.ts:268`) | `orders`, `order_items` | **None** |
| Update Order Status + Recompute Table | `/rest/v1/orders`, `/rest/v1/tables` | `PATCH`, `GET`, `PATCH` | `updateOrderStatus` (`orderService.ts:355`) | `orders`, `tables` | **None** |
| Delete Order / Clear All Orders | `/rest/v1/orders`, `/rest/v1/order_items`, `/rest/v1/tables` | `DELETE`, `PATCH` | `deleteOrder`, `clearAllOrders` (`orderService.ts:424,476`) | `orders`, `order_items`, `tables` | **None** |
| Fetch / Upsert Reward Campaign & Activities | `/rest/v1/rewards`, `/rest/v1/reward_activities` | `GET`, `POST` (upsert), `DELETE` | `fetchActiveRewardCampaign`, `saveRewardCampaign`, `saveRewardActivity`, `deleteRewardActivity` | `rewards`, `reward_activities` | **None** |
| Fetch Customer Reward Profile | `/rest/v1/customer_rewards`, `reward_verification_requests`, `reward_stamp_history` | `GET` | `fetchCustomerRewardProfile` (`rewardService.ts:234`) | 3 reward tables | **None** |
| Submit Verification Claim | `/rest/v1/customer_rewards` (upsert), `reward_verification_requests` (insert) | `POST` | `submitRewardVerificationRequest` (`rewardService.ts:380`) | `customer_rewards`, `reward_verification_requests` | **None** |
| Approve / Reject / Edit / Delete Claims | `/rest/v1/reward_verification_requests`, `customer_rewards`, `reward_stamp_history` | `GET`/`PATCH`/`POST`/`DELETE` | `approveRewardRequest`, `rejectRewardRequest`, `updateRewardRequest`, `deleteRewardRequest`, `clearRewardRequestsByDate` | 3 reward tables | **None** |
| Redeem Reward & Advance Cycle | `/rest/v1/reward_redemptions`, `reward_stamp_history`, `customer_rewards` | `POST` | `redeemReward` (`rewardService.ts:832`) | 3 reward tables | **None** |
| Sales Report Date-Range Fetch | `/rest/v1/orders?created_at=gte...&created_at=lt...`, `/rest/v1/order_items` | `GET` | `fetchSalesReportData` (`salesReportService.ts:69`) | `orders`, `order_items` | **None** |

---

## 4. Complete Request Lifecycle (Example: Place Order)

1. **Trigger:** Customer clicks *"Send Order on WhatsApp"* in `OrderReviewModal.tsx`.
2. **Guard & Build (`MenuPage.tsx:148-166`):** `isSubmittingRef` + `isSubmitting` prevent double submission. `MenuPage` constructs `OrderDetails` using client-side `subtotal`, `generateOrderId()`, and current timestamp.
3. **Optimistic Local Cache (`orderService.ts:69-72`):** Saves order to `localStorage` (`suto_cafe_orders_history`).
4. **DB Insert 1 (`orderService.ts:82-125`):** Inserts into `public.orders`. If error code `23505` (duplicate `order_number`) occurs, appends a 3-digit random suffix and retries once, syncing localStorage if successful.
5. **DB Insert 2 (`orderService.ts:128-141`):** Maps cart lines to `public.order_items` (passing `menu_item_id: null` for non-UUID local IDs). *Note: If this insert fails, the parent `orders` row is NOT rolled back.*
6. **DB Update 3 (`orderService.ts:144-151`):** Updates `public.tables` setting `status = 'Occupied'` for `table_number`.
7. **Post-Response (`MenuPage.tsx:169-183`):** Updates React `customerOrders`, opens `https://wa.me/...` in a new tab, switches `checkoutStep` to `"confirmation"`, and clears the cart.

---

## 5. Misplaced Business Logic & Architectural Concerns

1. **Read Function Performing Database Mutations (`orderService.ts:196-221`):** `fetchOrders()` loops over `tables` and issues `PATCH` updates to `public.tables` inside a read path that runs every 4 seconds on the Admin Dashboard.
2. **Client-Side Monetary & Loyalty State Calculation (`MenuPage.tsx:160-161`, `rewardService.ts:636-640`):** Order totals, stamp increments, reward unlocks, and cycle advancements are computed in browser JavaScript with zero server/PostgreSQL RPC verification.
3. **Non-Transactional Multi-Table Writes (`orderService.ts`, `rewardService.ts`):** `saveOrder`, `approveRewardRequest`, and `redeemReward` execute 2–3 sequential HTTP calls without PostgreSQL transactions (`BEGIN ... COMMIT` via RPC). Partial failure leaves inconsistent database state.
4. **Client-Side Hardcoded Auth Bypass (`authService.ts:43-50`):** Authorization logic sits in browser code rather than Supabase JWT claims + RLS policies.
5. **Duplicate Validation Across UI & Services:** Name/phone/category/item validation is duplicated in modal components (`CategoryEditorModal`, `MenuItemEditorModal`, `CustomerInfoForm`) and service functions (`menuService.ts`), while `RewardsPage` and `RewardsAdminTab` use weaker phone checks (`length < 10`).
