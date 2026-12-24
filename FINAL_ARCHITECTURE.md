# Final Multi-Tenant Architecture (`Cafora` / Suto Cafe SaaS)

**Workspace:** `c:\Users\visha\Desktop\Project\Project 1\Cafora`  
**Original Project Status:** Untouched (`Cafora` is an isolated copy)  
**Frontend Stack:** React 18 + TypeScript + Vite 5 + Tailwind CSS  
**Backend / Database Stack:** Supabase (Auth, PostgreSQL, RLS, `SECURITY DEFINER` RPCs, Realtime, Storage, Edge Functions)

---

## 1. Architectural Overview

`Cafora` upgrades the single-cafe Suto Cafe QR Food Ordering application into a 3-tier multi-franchise, multi-cafe SaaS platform with strict backend tenant isolation and role-scoped administration.

```
[Customer Browser: /menu/:cafePublicCode/:tableToken]
          |
          v  (Anonymous RPCs only — NO direct table CRUD)
+-------------------------------------------------------------------+
| Supabase PostgreSQL (RLS Enabled on all 24 tables)                |
|  - resolve_qr_menu_context() -> Menu, Branding, Table, Settings   |
|  - create_order() -> Validates active QR/items, prices on server  |
|  - get_customer_orders() / get_customer_reward_profile()          |
|  - submit_reward_claim() -> Cafe-scoped loyalty claim             |
+-------------------------------------------------------------------+

[Admin Portals: /login, /master, /franchise, /cafe, /cafe/qr]
          |
          v  (Supabase Auth JWT -> get_my_auth_context() + Role RLS)
   +------+---------------------------------------------------+
   |                                                          |
   v                                                          v
Level 1: Master Admin (/master)                 Supabase Edge Function
 - Franchise Models & Feature Matrix            (admin-provision-user)
 - Franchise CRUD + Quota / Model Assignment     - Uses service_role key
 - Global Non-PII Platform Analytics             - Verifies JWT & hierarchy
   |
   v
Level 2: Franchise Admin (/franchise)
 - Franchise Cafe CRUD (bounded by max_cafes & model features)
 - Cafe Admin Assignment & Password Reset
 - Franchise-Wide Cafe Performance & Popular Items
   |
   v
Level 3: Cafe Admin / Owner & Staff (/cafe, /cafe/qr)
 - Live Kitchen Orders (Supabase Realtime + Audio Alarm)
 - Dynamic Tables CRUD & Tokenized QR Generation / Revocation / A4 Print
 - Menu & Category CRUD + Image Uploads (Supabase Storage cafe-assets)
 - Rewards Verification & Redemption + Sales Reports (Excel/PDF)
 - Cafe Settings, Branding, WhatsApp, Staff Permissions & Activity Logs
```

---

## 2. Routing Architecture (`src/App.tsx`, `src/hooks/useTable.ts`)

| Route Pattern | Access Level | Component | Notes |
|---|---|---|---|
| `/menu/:cafePublicCode/:tableToken` | Public (QR Scan) | `MenuPage` (eager) | Validated via `resolve_qr_menu_context` RPC; invalid/revoked/suspended shows `InvalidTable` |
| `/login` | Public | `AdminLoginPage` (lazy) | Real Supabase Auth (`signInWithPassword` + `resetPasswordForEmail`) |
| `/reset-password` | Authenticated recovery session | Built-in reset card in `App.tsx` | Calls `updateCurrentUserPassword` |
| `/master` | `master_admin` | `MasterDashboardPage` (lazy) | Non-PII global stats, models, franchises |
| `/franchise` | `franchise_admin` (or `master_admin`) | `FranchiseDashboardPage` (lazy) | Franchise-scoped cafe CRUD & analytics |
| `/cafe` | `cafe_admin` / `staff` / `franchise_admin` / `master_admin` | `AdminDashboardPage` (lazy) | Single-cafe operations + module & staff permission gating |
| `/cafe/qr` | `cafe_admin` / `staff` with `qr` permission | `QRCodesPage` (lazy) | A4 sheet & per-table QR printing |
| `/` | Redirect/Landing | Redirects signed-in users to `getDefaultRouteForRole(ctx)` or renders `/login` |

---

## 3. Code-Splitting & Bundle Optimization (`vite.config.ts`, `src/App.tsx`, `src/services/salesReportService.ts`)

- Admin pages (`AdminLoginPage`, `MasterDashboardPage`, `FranchiseDashboardPage`, `AdminDashboardPage`, `QRCodesPage`) are loaded via `React.lazy` + `Suspense`.
- Inside `AdminDashboardPage.tsx`, `RewardsAdminTab` and `SalesReportTab` are lazy-loaded.
- Inside `src/services/salesReportService.ts`, `exceljs`, `jspdf`, and `jspdf-autotable` are loaded with dynamic `import(...)` only when an admin clicks Excel or PDF export, preventing ~1.5 MB of export libraries from loading for QR menu customers.
- Production `vite build` output confirms the main customer entry bundle is `453.15 kB` (gzip `125.61 kB`).
