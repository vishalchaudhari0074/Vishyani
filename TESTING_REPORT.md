# Testing & Verification Report (`Cafora`)

**Workspace:** `c:\Users\visha\Desktop\Project\Project 1\Cafora`  
**Last Executed Verification Run:** `2026-12-07` (`vitest run`, `tsc --noEmit`, `vite build`)

---

## 1. Automated Frontend & Service Test Results (Executed & Passing)

Command executed:
```powershell
npm test; $t=$LASTEXITCODE; npx tsc --noEmit -p tsconfig.app.json; $a=$LASTEXITCODE; npx tsc --noEmit -p tsconfig.node.json; $n=$LASTEXITCODE; npm run build; $b=$LASTEXITCODE
```

Observed results:
- **Vitest (`vitest v2.1.9`, jsdom environment):** `Test Files 5 passed (5)`, `Tests 19 passed (19)`, exit code `0`:
  - `src/__tests__/orderUtils.test.ts` — **4 passed**: `normalizeIndianPhone`, `generateOrderId`, WhatsApp message formatting without hardcoded fallback phone (`getWhatsAppUrl` returns `null` when cafe has no WhatsApp number).
  - `src/__tests__/dateUtils.test.ts` — **2 passed**: IST date/time display helpers and `getLocalDateKey`.
  - `src/__tests__/salesReportService.test.ts` — **3 passed**: `sanitizeExcelCell` neutralizes formula prefixes (`=`, `+`, `-`, `@`), `buildSalesReportSummary` totals exclude `Cancelled` orders, and `formatCurrency` formats INR cleanly.
  - `src/__tests__/tenantIsolationAndServices.test.ts` — **5 passed**: rejects fallback demo password `sutomahima@13` and signs out suspended users (`loginWithEmailPassword`); returns honest error when `create_order` RPC fails; clamps `saveCafe` feature toggles to Franchise Model permissions; handles `archiveCafeTable` active-order warning vs `force: true`; validates `createDynamicCafeTable` & `parseQrRouteFromLocation`. *(Uses Vitest `vi.mock` for Supabase client)*
  - `src/__tests__/components.test.tsx` — **5 passed**: `TableQRCard` token link & branding, `InvalidTable` message, `OrderReviewModal` server error display without `SC-TEMP` placeholder, `CustomerBottomNav` feature-flag hiding, and `RewardsPage` dynamic cafe-configured Visit 1 activity rendering. *(Note: `qrcode.react` canvas triggers benign jsdom `HTMLCanvasElement.prototype.getContext` stderr notice in Node jsdom; assertions pass.)*
- **TypeScript Compiler (`tsconfig.app.json`):** `0` errors (exit code `0`).
- **TypeScript Compiler (`tsconfig.node.json`):** `0` errors (exit code `0`).
- **Production Build (`tsc -b && vite build`):** `0` errors (exit code `0`), `511 modules transformed`.
  - Entry chunk `dist/assets/index-C1OdJTYr.js`: `453.15 kB` (gzip `125.61 kB`).
  - Lazy chunks include `AdminDashboardPage` (`76.81 kB`), `MasterDashboardPage` (`26.73 kB`), `FranchiseDashboardPage` (`18.55 kB`), `QRCodesPage` (`27.94 kB`), `SalesReportTab` (`21.22 kB`), `RewardsAdminTab` (`20.65 kB`), plus dynamic-only `exceljs.min` (`938.56 kB`) and `jspdf.es.min` (`390.46 kB`).

---

## 2. Database & Live Environment Tests (Authored — Pending New Remote Project)

Because the strict safety mandate prohibits connecting to the original production Supabase/Vercel project and no new remote Supabase/Vercel instance is currently provisioned in `.env.local`, the following checks are authored and ready to run once your new Supabase project is live:
1. **Live PostgreSQL Schema & Security Audit (`supabase/migrations/22_database_verification.sql`):** Verifies 24 RLS-enabled tables, zero `USING (true)` policies, and default model/module counts.
2. **PostgreSQL Integrity & RLS Isolation Suite (`supabase/tests/rls_and_integrity_tests.sql`):** Transactional `BEGIN ... ROLLBACK` test checking duplicate `cafe_code`, duplicate `table_number`, negative menu price rejection, `anon` zero-row reads on `orders`/`customer_rewards`, `create_order` server total (`2 * 79 = 158.00`), revoked QR rejection, and historical order preservation when a table is deleted.
3. **End-to-End Browser & Deployed Smoke Flows (Live Verified 2026-12-07):**
   - **New Supabase Project (`https://ufznquctsedebyamjfgg.supabase.co`):** Migrations `01`–`23` applied; `rls_and_integrity_tests.sql` executed by user.
   - **Live Backend Probes (`probe_supabase.mjs`, `probe_sdk.mjs`):** Confirmed `anon` `orders`/`franchise_models` direct queries denied (`permission denied`), `resolve_qr_menu_context` RPC responds cleanly, and `admin-provision-user` Edge Function enforces JWT auth (`401`).
   - **Level 1 Master Admin (Local & Live Vercel `https://project1cafora-three.vercel.app/master`):** Verified Master Admin login, `Franchises` listing (`Suto Hospitality Group`, `Urban Brew Collective`), `Models & Features` (`Basic`, `Standard`, `Premium`, `Enterprise` + feature flags), and live provisioning of Franchise Admin (`franchisefirst@gmail.com`).
   - **Level 2 Franchise Admin (`/franchise`):** Verified Franchise Admin login, tenant-scoped cafe view (`Suto Cafe — Civil Lines`, `Suto Cafe — Dharampeth`), and live provisioning of Cafe Admin (`sutocafecivilline@gmail.com`).
   - **Level 3 Cafe Admin & Live QR Order (`/cafe`):** Verified `Suto Cafe — Civil Lines` (`SUTO-CVL`) dashboard showing 13 dynamic tables (`OCCUPIED TABLES 1 / 13`), live order `SC-20261207-3359` (`Table 2 • vishal • 1x Paneer Tikka Burger • ₹129 • Preparing`), and net sales total (`₹129`).
