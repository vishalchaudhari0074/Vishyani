# 16 — Future Modification Guidelines

This guide helps developers safely extend or refactor the Suto Cafe application without introducing regressions or breaking existing Supabase/localStorage contracts.

---

## 1. Golden Rules Before Editing

1. **Respect the Dual Persistence Model:** Every service (`menuService`, `orderService`, `rewardService`) reads/writes both **Supabase** and **`localStorage`** keys. If you rename fields or change ID formats (e.g., `orderId` vs `id`), ensure both the Supabase mapper and the `localStorage` fallback stay aligned.
2. **Do Not Re-Run `supabase/schema.sql` on Production Data:** Lines 258–260 of `supabase/schema.sql` execute `DELETE FROM public.order_items; DELETE FROM public.menu_items; DELETE FROM public.categories;`. Always author **non-destructive migration scripts** (like `supabase/update_menu_and_categories.sql`) for live database changes.
3. **Keep Customer Bundle Light:** Never statically import Admin-only heavy libraries (`exceljs`, `jspdf`, `jspdf-autotable`) from `App.tsx` or customer components. Always isolate them behind `React.lazy()` or dynamic `import()`.
4. **Keep Timezone Handling Consistent:** Always use local browser date helpers from `src/utils/dateUtils.ts` (`getTodayDateString()`, `getOrderDateString()`) rather than `new Date().toISOString().slice(0, 10)` (which returns UTC date and drifts from IST between 00:00 and 05:30 AM).
5. **Never Put Writes Inside `fetch*` Functions:** Avoid mutating `tables` or other records inside polling read functions (`fetchOrders`). Perform table status updates explicitly on state transitions or via database triggers.

---

## 2. Feature-by-Feature Change Checklists

### A. Adding a New Menu Field (e.g., Spice Level, Prep Time, Variants)
1. **Database:** Add column(s) via non-destructive `ALTER TABLE public.menu_items ADD COLUMN ...` SQL script.
2. **Types & Fallback Data:** Update `MenuItem` in `src/types/index.ts` and fallback items in `src/data/menuData.ts`.
3. **Service:** Update `fetchMenuItems()` and `saveMenuItem()` in `src/services/menuService.ts`.
4. **UI:** Update `src/components/FoodCard.tsx` (customer display), `src/components/admin/MenuItemEditorModal.tsx` (admin form), and `src/pages/admin/AdminDashboardPage.tsx` (menu list row).

### B. Changing Cafe Branding or Table Count
1. Update `src/data/cafeConfig.ts` (`name`, `tagline`, `totalTables`, `currencySymbol`, `whatsAppNumber`, `theme`).
2. If changing `totalTables`: seed/deactivate rows in `public.tables`, and check `src/components/TableQRCard.tsx:31` (`tableNumber === 10 ? "print:break-before-page" : ""`) for A4 print pagination.
3. Also update `index.html` `<title>` and `tailwind.config.js` theme colors if rebranding.

### C. Modifying Order Statuses or Checkout Flow
1. Update `OrderStatus` union in `src/types/index.ts` and `VALID_ORDER_STATUSES` in `src/services/orderService.ts`.
2. Update active-order filters in:
   - `src/services/orderService.ts` (`fetchOrders`, `updateOrderStatus`, `deleteOrder`)
   - `src/customer/OrdersPage.tsx` (`statusStages`, `getStageIndex`, `activeOrders`/`completedOrders` filters)
   - `src/customer/MenuPage.tsx` (`activeOrdersCount`, Ready popup check)
   - `src/pages/admin/AdminDashboardPage.tsx` (`statusColors`, `activeOrders`, `pendingCount`, `historyStatusFilter`)
   - `src/components/admin/OrderDetailsModal.tsx` (`statusColors`, action buttons)
   - `src/services/salesReportService.ts` (eligible/completed/cancelled filters)

### D. Modifying the Rewards Program
1. Update `supabase/schema.sql` (`rewards`, `reward_activities`, etc.) via non-destructive SQL.
2. Update `src/types/rewards.ts` and `src/services/rewardService.ts`.
3. Update `src/customer/RewardsPage.tsx` (note: currently hardcodes Visits 1–3 JSX at lines 431–594; refactor to read `currentActivity` dynamically before customizing steps in Admin).
4. Update `src/components/admin/RewardsAdminTab.tsx`.

### E. Moving to Production-Grade Security
1. Create a real admin user in Supabase Auth and assign an admin claim/role.
2. Remove the hardcoded fallback password in `src/services/authService.ts` and verify active Supabase session with `supabase.auth.getSession()`.
3. Replace `USING (true)` policies in `supabase/schema.sql` with role-checked RLS policies.
4. Create PostgreSQL `SECURITY DEFINER` RPCs for:
   - `create_order(...)` (computes prices from `menu_items` server-side)
   - `submit_reward_claim(...)`, `approve_reward_claim(...)`, `redeem_customer_reward(...)` (atomic transactions)
   - `get_customer_orders(phone)` (returns only matching phone orders without exposing entire `orders` table to `anon` `SELECT`).

---

## 3. Recommended Pre-Commit / Pre-Deploy Verification Commands

```powershell
# 1. Strict TypeScript check (no file mutations)
npx tsc --noEmit -p tsconfig.app.json
npx tsc --noEmit -p tsconfig.node.json

# 2. Full production build check
npm run build
```
