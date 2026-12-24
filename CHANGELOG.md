# Changelog — Suto Cafe Multi-Franchise & Multi-Cafe SaaS (`Cafora`)

All changes are made exclusively inside the copied project folder (`c:\Users\visha\Desktop\Project\Project 1\Cafora`). The original Suto Cafe project remains untouched.

## [Unreleased]

### Phase 1 — Complete Existing Project Analysis (2026-12-06)
- Verified source code, SQL scripts, configurations, and `Audit Report-02-12-2026.pdf`.
- Confirmed `tsc --noEmit` passes (`tsconfig.app.json` and `tsconfig.node.json`).
- Generated `EXISTING_PROJECT_AUDIT.md`, `CURRENT_DATABASE_AUDIT.md`, `EXISTING_FEATURE_INVENTORY.md`, `SECURITY_AUDIT.md`, `PROPOSED_ARCHITECTURE.md`, `IMPLEMENTATION_ROADMAP.md`, `RISK_REGISTER.md`, and `OPTIONAL_FEATURES_EVALUATION.md`.

### Phase 4 — Database Schema From Scratch (2026-12-06)
- Created `supabase/migrations/01_extensions_and_enums.sql` through `22_database_verification.sql` and `MASTER_DATABASE_SETUP.md`.
- Created `supabase/tests/rls_and_integrity_tests.sql` and `supabase/functions/admin-provision-user/index.ts`.

### Phases 2, 3, 5, 6, 7, 8, 9, 10 & 11 — Multi-Tenant SaaS Implementation, Testing & Optimization (2026-12-06 -> 2026-12-07)
- Stripped hardcoded Supabase URL/anon key fallbacks (`src/services/supabaseClient.ts`, `.env.local`) and removed hardcoded admin password (`sutomahima@13`) and `sessionStorage` auth bypass (`src/services/authService.ts`).
- Implemented Level 1 Master Admin (`MasterDashboardPage.tsx`, `masterService.ts`), Level 2 Franchise Admin (`FranchiseDashboardPage.tsx`, `franchiseService.ts`), and Level 3 Cafe Admin / Staff portals (`AdminDashboardPage.tsx`, `TablesAndQRTab.tsx`, `CafeSettingsTab.tsx`, `CafeStaffTab.tsx`, `QRCodesPage.tsx`).
- Replaced fixed 10-table routing with dynamic tokenized `/menu/:cafePublicCode/:tableToken` QR routes (`src/hooks/useTable.ts`, `tableQrService.ts`, `TableQRCard.tsx`).
- Migrated customer ordering, order tracking, and dynamic digital loyalty rewards (`RewardsPage.tsx`, `MenuPage.tsx`) to `SECURITY DEFINER` RPCs and cafe-scoped `localStorage` keys (`useCart.ts`, `customerUtils.ts`).
- Fixed WhatsApp fallback leak and IST date/phone utilities (`orderUtils.ts`), added Excel formula sanitization & multi-page PDF summary fix (`salesReportService.ts`), and implemented route/library code-splitting reducing main entry bundle to `453.15 kB` (`dist/assets/index-C1OdJTYr.js`).
- Added automated Vitest + React Testing Library test suite (`vitest.config.ts`, `src/__tests__/*`): 5 files, 19/19 tests passing (`npm test`), plus clean `tsc --noEmit` and `npm run build` (`vite build`).

### Phase 13 — Final Documentation Suite (2026-12-07)
- Created all 15 final documentation guides: `FINAL_ARCHITECTURE.md`, `DATABASE_SCHEMA_DOCUMENTATION.md`, `DATABASE_SETUP_GUIDE.md`, `SQL_EXECUTION_ORDER.md`, `AUTHENTICATION_AND_SECURITY.md`, `ROLE_PERMISSION_MATRIX.md`, `TENANT_ISOLATION_REPORT.md`, `API_DOCUMENTATION.md`, `FEATURE_DOCUMENTATION.md`, `QR_MANAGEMENT_GUIDE.md`, `DEPLOYMENT_GUIDE.md`, `TESTING_REPORT.md`, `BUG_FIX_REPORT.md`, `FINAL_PROJECT_AUDIT.md`, and `BACKUP_AND_RECOVERY_GUIDE.md`.

### Post-Integration Live Fixes (2026-12-07)
- Normalized `VITE_SUPABASE_URL` in `.env.local` and `src/services/supabaseClient.ts` to strip accidental `/rest/v1/` suffixes.
- Added explicit `authenticated` and `service_role` SQL table/sequence grants (keeping `anon` revoked from direct table access) in `17_enable_rls.sql` and standalone patch `23_grant_authenticated_privileges.sql` to resolve `permission denied for table activity_logs` on live Supabase PostgREST queries.
- Added dynamic CSS-variable multi-tenant theming (`src/utils/themeUtils.ts`, `tailwind.config.js`, `src/index.css`) across Franchises (`/master`, `/franchise` Theme & Branding tab + bulk cafe apply) and Cafes (`/cafe`, `/cafe/qr`, and `/menu/:cafePublicCode/:tableToken` customer UI).
- Updated QR card copy to `Scan to Order` (removing `No need to call — simply scan and send us your order!`) in `TableQRCard.tsx`, `CafeSettingsTab.tsx`, `06_cafe_settings.sql`, and migration `24_franchise_themes_and_qr_copy.sql`.

### Dynamic Cafe-Branded Animated Welcome Screen (2026-12-08)
- Added database governance & per-cafe welcome configuration across `03_franchise_models_and_features.sql` (`platform_welcome_settings`), `06_cafe_settings.sql` (`welcome_enabled`, `welcome_custom_override`, `welcome_heading`, `welcome_subtitle`, `welcome_message`, `welcome_logo_url`, `welcome_background_image_url`, `secondary_color`, `background_color`, `font_preference`, `animation_style`, `animation_duration`), `15_database_functions.sql` (`resolve_qr_menu_context`, `get_my_auth_context`, `update_franchise_branding`, `restore_cafe_welcome_defaults`), `16_database_triggers.sql`, `17_enable_rls.sql`, `18_rls_policies.sql`, `20_seed_master_admin_setup.sql`, and idempotent migration `25_welcome_screen_config.sql`.
- Built GPU-friendly animated `WelcomeScreen` component (`src/components/customer/WelcomeScreen.tsx`, `src/utils/welcomeUtils.ts`, `src/index.css`) with 6 animation styles (`floating_elements`, `elegant_fade`, `smooth_zoom`, `gradient_motion`, `premium_luxury`, `minimal`), OS `prefers-reduced-motion` support, Skip control, smooth transition into `MenuPage`, and cart/table preservation.
- Added 3-tier Welcome Governance & Customization panels across Master Admin (`MasterDashboardPage.tsx`), Franchise Admin (`FranchiseDashboardPage.tsx`), and Cafe Admin (`CafeSettingsTab.tsx` with live interactive preview & Restore Defaults).
- Added multi-cafe welcome test suite (`src/__tests__/welcomeScreen.test.tsx`) covering Cafe A (Blue/White), Cafe B (Brown/Cream), Cafe C (Black/Gold), cart preservation, Skip, `prefers-reduced-motion`, and invalid QR rejection.

### Cafora Login Experience Redesign (2026-12-08)
- Created reusable Cafora vector brand emblem & wordmark component (`src/components/brand/CaforaLogo.tsx`) matching existing Cafora sapphire/gold palette.
- Extended `src/components/customer/WelcomeScreen.tsx` cleanly (optional `badgeText`, `ctaLabel`, `customLogoNode`, `tableNumber`) so the opening website intro reuses the exact customer welcome animation component without code duplication.
- Redesigned `src/pages/admin/AdminLoginPage.tsx` with a responsive split-screen SaaS layout, live multi-tier visual showcase, password visibility toggle, remembered email option, smooth login/forgot-password transitions, reduced-motion support, and sessionStorage intro gating (`cafora_portal_intro_seen`).
- Styled `/reset-password` screen in `src/App.tsx` with matching Cafora branding while keeping all Supabase Auth, role routing, and DB schemas untouched.
- Added automated login test coverage (`src/__tests__/loginPage.test.tsx`).

### Master Enhancement — Security Hardening, UI/UX, SEO, Rebrand & Admin Workflows (2026-12-24 -> 2026-12-25)
- **Phase 1 Security & Data-Loss Hardening:** Added idempotent migration `supabase/migrations/26_security_and_rpc_hardening.sql` (removed `image/svg+xml` from `cafe-assets`, enforced `franchise_id` storage ownership, blocked arbitrary `p_user_id` helper RPC probing, capped `create_order` items at 50, enforced terminal status & `order_management` checks in `update_order_status`, hardened reward claim RPCs, fixed analytics `UNION` and per-cafe timezone), hardened `supabase/functions/admin-provision-user/index.ts` (origin-allowlist CORS, paginated email lookup, cross-tenant hijack & multi-tenant suspend guards), sanitized `.env.example`, and updated `vercel.json` security headers.
- **Technical SEO & Public Routes:** Added `public/robots.txt`, `public/sitemap.xml` (public `/` only), `public/favicon.svg`, `public/og-image.svg`, JSON-LD & Open Graph/Twitter metadata in `index.html`, zero-dependency `src/components/seo/SeoHead.tsx` (`noindex, nofollow` on private portals and `/menu/` token routes), public `LandingPage.tsx`, and custom `NotFoundPage.tsx`.
- **UI/UX, Brand & Feedback:** Rebranded user-facing copy/SEO/emails/domains to **Vishyani** (`vishyani.app`); added reusable `ToastProvider.tsx` and `ConfirmModal.tsx`; replaced **all** native `window.confirm()` / `confirm()` calls across admin dashboards and modals; fixed missing `fadeIn`/`slideUp`/`slideLeft` CSS keyframes and `WelcomeScreen` transition duration; added clickable `CaforaLogo`, `tel:` / WhatsApp links on `AccountPage`, menu search + `Veg Only` filter + pending-reward badge on `MenuPage`.
- **Phase A — Reliability & Customer UX:** Added `chunkIds()` (batch size 100) in `orderService.ts` and `salesReportService.ts` to eliminate HTTP 414 URI Too Long errors on large `.in("order_id")` queries; added end-to-end optional **Order Notes** (max 250 chars) across `OrderReviewModal`, `MenuPage`, `orderService`, and `OrderDetailsModal`; connected Supabase `public.notifications` via `notificationService.ts` inside `AdminDashboardPage` with 300ms Realtime burst debouncing.
- **Phase B — Design System & Selective React Bits (Zero New Dependencies):** Added zero-dependency `SpotlightCard.tsx` and `ShinyText.tsx` (adapted from `react-bits-main`, respecting `prefers-reduced-motion`), global `:focus-visible` outlines, `.kpi-value` tabular figures, and `>=44px` mobile CTA targets across `LandingPage`, `AdminDashboardPage`, `FranchiseDashboardPage`, and `MasterDashboardPage`.
- **Phase C — Admin Workflows & Verification:** Added staff **Reset Password** and **Remove** (`removeStaffMember` scoped by `role = "staff"`) in `CafeStaffTab.tsx`; added Cafe Admin **Reset PW** and **Suspend / Activate** controls in `FranchiseDashboardPage.tsx`; paginated Order History (`25/page` + `Load More Orders`) in `AdminDashboardPage.tsx`; verified dynamic on-demand imports for `exceljs` and `jspdf`.
- **Verification:** `npm test` → **14/14 files, 54/54 tests passed**; `tsc --noEmit` (`tsconfig.app.json` & `tsconfig.node.json`) → **exit 0**; `npm run build` → **524 modules built in 6.01s**.
- *Note:* An earlier optional Java Spring Boot scaffold (`backend/`) also remains untouched in the repo with 41/41 passing mocked unit/MockMvc tests; frontend enhancements target React + Supabase exclusively unless Spring Boot is explicitly enabled via `VITE_API_BASE_URL`.
