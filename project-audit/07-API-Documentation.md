# 07 — API and Integration Mapping

Because Suto Cafe has no custom backend server, all network APIs consist of **Supabase PostgREST calls**, **Supabase Auth calls**, and **WhatsApp deep-link invocations**.

---

## 1. Complete API & Database Interaction Inventory

### 1.1 Authentication (`src/services/authService.ts`)
| Name | Operation / Endpoint | Method | Auth | Request Payload | Response / Return | Frontend Callers |
|---|---|---|---|---|---|---|
| `loginAdmin` | Supabase `auth.signInWithPassword` + local fallback | `POST /auth/v1/token` | Public | `{ email, password }` | `{ success: boolean, error?: string }`; writes `sessionStorage` | `AdminLoginPage.tsx` |
| `logoutAdmin` | `supabase.auth.signOut()` + clear `sessionStorage` | `POST /auth/v1/logout` | Session | None | `void` | `AdminDashboardPage.tsx` |

### 1.2 Menu & Categories (`src/services/menuService.ts`)
| Name | Supabase Query | HTTP | Auth (Effective) | Request / Params | Return Shape | Frontend Callers | DB Table |
|---|---|---|---|---|---|---|---|
| `fetchCategories` | `.from("categories").select("*").order("display_order", asc)` | `GET` | Public | None | `Category[]` | `useMenuData.ts`, `AdminDashboardPage.tsx` | `categories` |
| `saveCategory` (insert) | `.from("categories").insert({ name, icon, display_order }).select("id")` | `POST` | Public (should be Admin) | `Partial<Category>` | `{ success, category?, error? }` | `AdminDashboardPage.tsx` | `categories` |
| `saveCategory` (update) | `.from("categories").update({ name, icon, display_order }).eq("id", id)` | `PATCH` | Public (should be Admin) | `Partial<Category>` | `{ success, category?, error? }` | `AdminDashboardPage.tsx` | `categories` |
| `deleteCategory` | `.from("menu_items").select("id", { count: "exact", head: true })` -> `.from("categories").delete().eq("id", id)` | `HEAD`, `DELETE` | Public (should be Admin) | `categoryId`, `currentMenuItems?` | `{ success, error? }` | `AdminDashboardPage.tsx` | `menu_items`, `categories` |
| `fetchMenuItems` | `.from("menu_items").select("*").order("created_at", asc)` | `GET` | Public | None | `MenuItem[]` | `useMenuData.ts`, `AdminDashboardPage.tsx` | `menu_items` |
| `saveMenuItem` (insert/update) | `.from("menu_items").insert/update({ name, description, price, category_id, is_veg, is_available, image_url })` | `POST` / `PATCH` | Public (should be Admin) | `Partial<MenuItem>`, `categories` | `{ success, item?, error? }` | `AdminDashboardPage.tsx` | `menu_items` |
| `deleteMenuItem` | `.from("menu_items").delete().eq("id", itemId)` | `DELETE` | Public (should be Admin) | `itemId` | `boolean` | `AdminDashboardPage.tsx` | `menu_items` |

### 1.3 Orders & Tables (`src/services/orderService.ts`)
| Name | Supabase Query | HTTP | Request / Params | Return Shape | Frontend Callers | DB Tables |
|---|---|---|---|---|---|---|
| `saveOrder` | Insert `orders` (retry on `23505`), insert `order_items[]`, update `tables.status='Occupied'` | `POST`, `POST`, `PATCH` | `OrderDetails` | `boolean` | `MenuPage.tsx` | `orders`, `order_items`, `tables` |
| `fetchOrders` | Select all `orders`, select all `order_items`, select `tables` + update mismatched `tables.status` | `GET`, `GET`, `GET`, `PATCH` | None | `OrderDetails[]` | `AdminDashboardPage.tsx`, `salesReportService.ts` (fallback) | `orders`, `order_items`, `tables` |
| `fetchCustomerOrders` | Select `orders` with `.or(phone variants)` + select `order_items.in(order_id)` | `GET`, `GET` | `phone: string` | `OrderDetails[]` | `MenuPage.tsx`, `RewardsPage.tsx` | `orders`, `order_items` |
| `updateOrderStatus` | Update `orders.status` by `order_number`, count active orders on table, update `tables.status` | `PATCH`, `GET`, `PATCH` | `orderId`, `OrderStatus` | `boolean` | `AdminDashboardPage.tsx` | `orders`, `tables` |
| `deleteOrder` | Delete `orders` by `order_number`, check remaining active orders, update `tables.status` | `DELETE`, `GET`, `PATCH` | `orderId` | `boolean` | `AdminDashboardPage.tsx` | `orders`, `order_items` (cascade), `tables` |
| `clearAllOrders` | Delete all `order_items`, delete all `orders`, reset all `tables` to `'Available'` | `DELETE`, `DELETE`, `PATCH` | None | `boolean` | `AdminDashboardPage.tsx` | `order_items`, `orders`, `tables` |

### 1.4 Rewards (`src/services/rewardService.ts`)
| Name | Supabase Query | HTTP | Frontend Callers | DB Tables |
|---|---|---|---|---|
| `fetchActiveRewardCampaign` | `.from("rewards").select("*").eq("is_active", true).limit(1)` + `.from("reward_activities").select("*").eq("reward_id", id)` | `GET` | `RewardsPage.tsx`, `RewardsAdminTab.tsx` | `rewards`, `reward_activities` |
| `saveRewardCampaign` | `.from("rewards").upsert(...)` + `.from("reward_activities").upsert(..., { onConflict: "reward_id,visit_number" })` | `POST` | `RewardsAdminTab.tsx` | `rewards`, `reward_activities` |
| `fetchCustomerRewardProfile` | `.from("customer_rewards").select("*").or(...)`, `reward_verification_requests`, `reward_stamp_history` | `GET` | `RewardsPage.tsx`, `RewardsAdminTab.tsx`, `rewardService.ts` | 3 tables |
| `submitRewardVerificationRequest` | Upsert `customer_rewards`, insert `reward_verification_requests` | `POST` | `RewardsPage.tsx` | `customer_rewards`, `reward_verification_requests` |
| `fetchAllRewardRequests` | `.from("reward_verification_requests").select("*").order("submitted_at", desc)` | `GET` | `AdminDashboardPage.tsx`, `RewardsAdminTab.tsx` | `reward_verification_requests` |
| `approveRewardRequest` | Update `reward_verification_requests` (`APPROVED`), upsert `customer_rewards`, insert `reward_stamp_history` | `PATCH`, `POST`, `POST` | `RewardsAdminTab.tsx` | 3 tables |
| `rejectRewardRequest` | Update `reward_verification_requests` (`REJECTED`, `rejection_reason`) | `PATCH` | `RewardsAdminTab.tsx` | `reward_verification_requests` |
| `redeemReward` | Insert `reward_redemptions`, insert `reward_stamp_history`, upsert `customer_rewards` (`cycle + 1`, counts `0`, `'ACTIVE'`) | `POST` | `RewardsAdminTab.tsx` | `reward_redemptions`, `reward_stamp_history`, `customer_rewards` |
| `fetchAllCustomerProfiles` | `.from("customer_rewards").select("*")` | `GET` | `RewardsAdminTab.tsx` | `customer_rewards` |
| `saveCustomerRewardProfile` | Optional delete old phone + upsert `customer_rewards` | `DELETE`, `POST` | `RewardsAdminTab.tsx` | `customer_rewards` |
| `deleteCustomerRewardProfile` | Delete across `customer_rewards`, `reward_stamp_history`, `reward_verification_requests` | `DELETE` | `RewardsAdminTab.tsx` | 3 tables |
| `deleteStampHistoryItem` | `.from("reward_stamp_history").delete().eq("id", historyId)` | `DELETE` | `RewardsAdminTab.tsx` | `reward_stamp_history` |
| `updateRewardRequest` / `deleteRewardRequest` / `clearRewardRequestsByDate` | Insert/update/delete `reward_verification_requests` | `POST`/`PATCH`/`DELETE` | `RewardsAdminTab.tsx` | `reward_verification_requests` |
| `saveRewardActivity` / `deleteRewardActivity` | Upsert/delete `reward_activities` | `POST`/`DELETE` | `RewardsAdminTab.tsx` | `reward_activities` |

### 1.5 Sales Report (`src/services/salesReportService.ts`)
| Name | Supabase Query | HTTP | Frontend Callers | DB Tables |
|---|---|---|---|---|
| `fetchSalesReportData` | `.from("orders").select("*").gte("created_at", startTs).lt("created_at", endTs)` + `.from("order_items").select("*").in("order_id", ids)` | `GET` | `SalesReportTab.tsx` | `orders`, `order_items` |

### 1.6 External Integrations
| Integration | Mechanism | File & Line | Purpose |
|---|---|---|---|
| **WhatsApp Click-to-Chat** | `https://wa.me/918080545648?text=...` | `src/utils/orderUtils.ts:65-73`, `MenuPage.tsx:179`, `OrderConfirmation.tsx:11,72` | Opens WhatsApp pre-filled with formatted order details (`Order ID`, `Table`, `Customer`, `Items`, `Total`). |
| **Google Review / Instagram Links** | `window.open(url, "_blank", "noopener,noreferrer")` | `src/customer/RewardsPage.tsx:159-163,460,515,570` | Opens external review/social URLs for Visits 1–3. |
| **Google Fonts** | `<link rel="stylesheet" href="https://fonts.googleapis.com/...">` | `index.html:8-11` | Loads `Oswald` and `Inter` webfonts. |

---

## 2. Integration Flaws, Duplicate Calls & Error-Handling Gaps

1. **Duplicate API Calls on Customer "Ready" Event (`MenuPage.tsx:106-135`):** `notifiedOrderIds` is in `loadCustomerOrders`'s `useCallback` dependencies, causing `useEffect` to tear down and re-run `loadCustomerOrders` immediately whenever a Ready popup triggers.
2. **Duplicate Fetching Across Admin & Subtabs:** `AdminDashboardPage` polls `fetchOrders()`, `fetchMenuItems()`, `fetchCategories()`, and `fetchAllRewardRequests()` every 4 seconds. When the `rewards` tab is open, `RewardsAdminTab` runs its *own* parallel 4-second `setInterval` calling `fetchActiveRewardCampaign()`, `fetchAllRewardRequests()`, and `fetchAllCustomerProfiles()` (doubling `reward_verification_requests` requests every 4s!).
3. **Ignored Write Failures (`MenuPage.tsx:168`, `rewardService.ts`, `orderService.ts:139-141`):**
   - `MenuPage.tsx:168` ignores `saveOrder()` returning `false`.
   - `orderService.ts:388-390` logs Supabase error on `updateOrderStatus` and still returns `true` (line 417).
   - `rewardService.ts:204,503,713-762,797-824,906-945,1038-1055,1085-1091,1106-1110,1184-1202,1220-1230,1273-1277,1291-1301,1331-1346` either ignore `{ error }` responses or return `{ success: true }` inside `catch` blocks—masking database persistence failures as successes!
4. **Inconsistent Field Naming (`menuData.ts` vs `schema.sql`):** Frontend uses `sortOrder` (`Category`), `categoryId`, `isVeg`, `isAvailable`, `imageUrl`, `orderId`, `totalAmount`, whereas PostgreSQL uses `display_order`, `category_id`, `is_veg`, `is_available`, `image_url`, `order_number`, `total_amount`. Mapping is handled in services, except `orderService.ts:234` sets `item.id` to `order_items.id` (the line-item UUID) rather than `menu_item_id`.
5. **Unbounded `fetchOrders()` Payload:** Every 4 seconds, `AdminDashboardPage` downloads the entire `orders` and `order_items` tables with `select("*")` and no date limit or pagination.
