# 11 — Performance Audit

## 1. Bundle Size Analysis (Verified via Vite Production Build)

Non-destructive `npx vite build` output (503 modules transformed in 8.52s):

| Output Asset | Raw Size | Gzip Size | Origin / Root Cause |
|---|---:|---:|---|
| `assets/index-3aGuojNV.js` | **2,010.56 kB** | **579.07 kB** | Single monolithic bundle containing React, Supabase JS, `qrcode.react`, `ExcelJS`, `jsPDF`, `jspdf-autotable`, and all Customer + Admin code |
| `assets/html2canvas.esm-CBrSDip1.js` | 201.42 kB | 48.03 kB | Dynamic/transitive chunk pulled by `jsPDF` |
| `assets/index.es-u8MXFfN_.js` | 150.81 kB | 51.59 kB | Transitive chunk (`canvg` / `jsPDF` dependency) |
| `assets/purify.es-BYftNTi7.js` | 29.40 kB | 11.31 kB | `DOMPurify` pulled by `jsPDF` |
| `assets/alarm_classic-VYI938-0.mp3` | 76.90 kB | — | Bundled audio asset for Admin new-order alarm |
| `assets/index-UJAi63Dg.css` | 47.72 kB | 8.55 kB | Compiled Tailwind CSS |

### Impact on Customer QR Ordering Experience
`src/App.tsx:5-7` statically imports `QRCodesPage`, `AdminLoginPage`, and `AdminDashboardPage`, which statically imports `SalesReportTab` -> `salesReportService.ts` -> `exceljs` + `jspdf` + `jspdf-autotable`. As a result, **every mobile customer scanning a table QR code downloads a 2.01 MB JavaScript bundle** just to view the menu, even though customers never use Excel/PDF generation or Admin tools.

### Recommended Optimization
1. Lazy-load `AdminDashboardPage`, `AdminLoginPage`, and `QRCodesPage` in `App.tsx` via `React.lazy()` + `<Suspense>`.
2. Lazy-load `SalesReportTab` and `RewardsAdminTab` inside `AdminDashboardPage.tsx`, or dynamically `import("exceljs")` / `import("jspdf")` inside `exportToExcel()` and `exportToPDF()`.

---

## 2. Network & Database Polling Overhead

| Polling Loop | Location | Interval | Queries Executed Per Tick | Performance Issue |
|---|---|---|---|---|
| **Admin Live Sync** | `AdminDashboardPage.tsx:378-380` | **4,000 ms** | `fetchOrders()` (all `orders` + all `order_items` + `tables` select + `tables` updates), `fetchMenuItems()`, `fetchCategories()`, `fetchAllRewardRequests()` | Downloads **100% of historical `orders`, `order_items`, `menu_items`, `categories`, and `reward_verification_requests`** every 4 seconds indefinitely—even when on Menu/History/Sales tabs! |
| **Admin Rewards Subtab** | `RewardsAdminTab.tsx:139-141` | **4,000 ms** | `fetchActiveRewardCampaign()`, `fetchAllRewardRequests()`, `fetchAllCustomerProfiles()` (+ `fetchCustomerRewardProfile` if searched) | Runs **in parallel** with `AdminDashboardPage`'s 4s poller, duplicating `reward_verification_requests` queries and refetching all customer profiles every 4s. |
| **Customer Order Tracker** | `MenuPage.tsx:130-132` | **4,000 ms** | `fetchCustomerOrders(phone)` (`orders` + `order_items`) | Uses `.ilike.%phone%` forcing sequential scan; timer tears down/restarts when `notifiedOrderIds` updates. |
| **Customer Rewards** | `RewardsPage.tsx:97-99` | **4,000 ms** | `fetchActiveRewardCampaign()`, `fetchCustomerRewardProfile(phone)` (3 tables) | Polls every 4s even when user is only reading static rules. |

### Impact & Recommendations
- **As database grows (e.g., 5,000+ orders):** `fetchOrders()` doing `select("*")` on `orders` and `order_items` without `.gte("created_at", ...)` or pagination will degrade rapidly in bandwidth, PostgREST egress, and browser `localStorage` serialization (`JSON.stringify` of all historical orders every 4s!).
- **Fix:**
  1. Replace 4s full-table polling with **Supabase Realtime (`postgres_changes`)** on `orders`, `tables`, and `reward_verification_requests`, or at minimum scope polling to today's orders (`created_at >= todayStart`) and fetch menu/categories only on mount/mutation.
  2. Pause polling when `document.visibilityState === "hidden"`.

---

## 3. Rendering & Storage Bottlenecks

1. **Synchronous `localStorage` Writes on Every Poll:**
   - `orderService.ts:260` writes the entire merged order history (`saveLocalOrders(mergedOrders)`) to `localStorage` every 4 seconds.
   - `menuService.ts:80,270` writes all categories and menu items on every fetch.
   - `rewardService.ts:156,157,357,602,977` writes multiple JSON arrays to `localStorage` on every poll.
   - `localStorage` is synchronous and capped (~5 MB); as `orders` grows, `JSON.parse`/`JSON.stringify` will block the main thread every 4 seconds and eventually hit `QuotaExceededError`.
2. **Unnecessary Re-Renders in `MenuPage.tsx`:**
   - `MenuPage.tsx:238-259` renders all menu items inside `MenuPage` even when switching tabs (conditional JSX hides it, good), while `notifiedOrderIds` state triggers `loadCustomerOrders` recreation.
   - `FoodCard` is not wrapped in `React.memo`, so updating one item's cart quantity re-renders all 75+ `FoodCard` instances.
3. **Scroll-Spy Layout Reads (`MenuPage.tsx:84-92`):**
   - Uses `requestAnimationFrame` + `{ passive: true }` (good!), though calling `getBoundingClientRect()` on 17 category headers in a loop on scroll is minor; caching offsets or using `IntersectionObserver` is cleaner.
