# Feature Documentation (`Cafora` Multi-Franchise & Multi-Cafe SaaS)

## 1. Customer Experience (`/menu/:cafePublicCode/:tableToken`)

- **Tokenized QR Entry (`src/hooks/useTable.ts`, `src/customer/MenuPage.tsx`):** Resolves active cafe branding, theme color, tagline, active categories, available menu items, and table metadata via `resolve_qr_menu_context`. Revoked/invalid tokens or suspended cafes/franchises render `InvalidTable.tsx`.
- **Menu Browsing & Scoped Cart (`CategoryNav.tsx`, `FoodCard.tsx`, `CartBar.tsx`, `CartDrawer.tsx`):** Search, category pills, veg badges, and `localStorage` cart scoped strictly by `(cafeId, tableId)`.
- **Customer Checkout & WhatsApp Dispatch (`CustomerInfoForm.tsx`, `OrderReviewModal.tsx`, `OrderConfirmation.tsx`):** Normalizes 10-digit Indian phone numbers (`normalizeIndianPhone`), submits items to `create_order` RPC, displays real error banners on failure without fake local orders or `SC-TEMP` fallbacks, and builds a cafe-specific WhatsApp URL when `cafes.whatsapp_number` is configured.
- **Live Order Tracking & Ready Modal (`OrdersPage.tsx`, `CustomerReadyModal.tsx`):** Queries phone/cafe-scoped orders via `get_customer_orders` and fires a ready alert modal once per ready order using ref deduplication.
- **Dynamic Digital Loyalty Rewards (`RewardsPage.tsx`):** Shown only when `rewards` feature is enabled for the cafe/franchise; renders cafe-configured `reward_activities` dynamically instead of hardcoded social handles, tracks multi-cycle stamps, and submits verification claims via `submit_reward_claim`.
- **Customer Account (`AccountPage.tsx`):** Stores guest name/phone scoped by `cafeId`.

---

## 2. Level 1 — Master Admin Portal (`/master`, `src/pages/master/MasterDashboardPage.tsx`)

- **Global Non-PII Analytics:** Total franchises, active/suspended counts, total cafes, administrators, orders, and gross revenue per franchise via `get_master_dashboard_analytics`.
- **Franchise Models & Feature Matrix:** Create/edit/delete unused models (`basic`, `standard`, `premium`, `enterprise`, or custom), configure `max_cafes`, `max_tables_per_cafe`, and per-module toggles (`plan_features`).
- **Franchise CRUD & Admin Provisioning:** Create, edit, activate, suspend, or archive franchises; upload logos; override modules; create `franchise_admin` logins, trigger password reset emails, or suspend admins via `admin-provision-user`.

---

## 3. Level 2 — Franchise Admin Portal (`/franchise`, `src/pages/franchise/FranchiseDashboardPage.tsx`)

- **Franchise Analytics:** Total cafes, active cafes, order totals, today/month sales, cafe-wise comparison, and popular items via `get_franchise_dashboard_analytics`.
- **Multi-Cafe CRUD:** Create/edit/activate/deactivate/archive cafes within the admin's own franchise only, bounded by `max_cafes` and allowed `max_tables_per_cafe`.
- **Module Configuration Bounded by Model:** Franchise Admin can toggle cafe modules only within modules permitted by their assigned Franchise Model (`saveCafe` + backend `has_cafe_feature`).
- **Cafe Admin Provisioning & Direct Workspace Drill-Down:** Assign/reset Cafe Admins and switch into `/cafe` for any owned cafe.

---

## 4. Level 3 — Individual Cafe Admin & Staff Portal (`/cafe`, `/cafe/qr`, `src/pages/admin/AdminDashboardPage.tsx`)

Preserves all original Suto Cafe admin operations scoped to a single cafe and gated by role/staff permissions + franchise model modules:
- **Live Orders & Audio Alarm:** Supabase Realtime (`postgres_changes` filtered by `cafe_id`), new-order sound alarm (`alarm_classic.mp3` toggleable per cafe/settings), midnight notification reset, status flow (`Pending -> Preparing -> Ready -> Served -> Completed / Cancelled`), and manual New Order modal (`NewOrderModal.tsx`).
- **Dynamic Tables & QR Management (`TablesAndQRTab.tsx`, `QRCodesPage.tsx`):** Unlimited tables up to model quota, active-order archive warning/force-archive, token regeneration, revocation, single download, and A4 sheet printing.
- **Menu & Category CRUD (`MenuItemEditorModal.tsx`, `CategoryEditorModal.tsx`):** Cafe-scoped categories, items, availability toggles, prices, and Supabase Storage (`cafe-assets`) image uploads.
- **Rewards Management (`RewardsAdminTab.tsx`):** Configure campaign & dynamic `reward_activities`, approve/reject pending customer verification requests, and redeem completed reward cycles.
- **Order History & Sales Reports (`SalesReportTab.tsx`):** Date-filtered item & order breakdown with lazy-loaded formula-safe `.xlsx` export and pagination-safe `.pdf` export.
- **Cafe Settings, Branding & Staff (`CafeSettingsTab.tsx`, `CafeStaffTab.tsx`):** Manage WhatsApp number, opening hours, tagline/theme color, logo upload, QR card banner text, and permissioned `staff` accounts (`orders`, `menu`, `tables`, `qr`, `rewards`, `reports`, `settings`, `staff`).
