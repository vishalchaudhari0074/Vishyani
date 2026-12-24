# Vishyani — Multi-Franchise, Multi-Cafe QR Ordering SaaS

Vishyani is a multi-tenant hospitality SaaS platform enabling Master Admins, Franchise Admins, Cafe Admins, and Staff to run tokenized table QR ordering, live kitchen operations, loyalty stamp rewards, custom themes, animated welcome screens, and sales reporting.

## Architecture & Stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS
- **Backend / Database:** Supabase (PostgreSQL, Auth, Row Level Security, `SECURITY DEFINER` RPCs, Edge Functions, Storage, Realtime)
- **Testing:** Vitest, React Testing Library
- **Optional Existing Backend Scaffold:** `backend/` (Java Spring Boot `3.4.5` REST API scaffold; frontend defaults to Supabase directly whenever `VITE_API_BASE_URL` is unset)

## Key Features

- **Public Marketing Site & Technical SEO:** Responsive landing page (`/`), custom 404 page, `public/robots.txt`, `public/sitemap.xml`, `favicon.svg`, `og-image.svg`, JSON-LD structured data, and per-route `SeoHead` (`noindex, nofollow` on private portals and secret QR token routes).
- **3-Tier Multi-Tenant Administration:**
  - **Level 1 — Master Admin (`/master`):** Franchise & plan management, feature module toggles, platform welcome screen policies, aggregated non-PII analytics, and activity logs.
  - **Level 2 — Franchise Admin (`/franchise`):** Cafe provisioning within plan limits, branding/theme inheritance across outlets, Cafe Admin assignment, password reset & suspend/activate controls, and franchise sales analytics.
  - **Level 3 — Cafe Admin & Staff (`/cafe`, `/cafe/qr`):** Live kitchen queue with debounced Realtime updates (300ms) and persistent `public.notifications`, menu & category management, dynamic tables & revocable QR codes, granular staff permissions (with password reset & safe removal), paginated Order History (25/page), loyalty campaign verification/redemption, and timezone/currency-aware Excel & PDF sales exports (dynamically imported on click).
- **Customer QR Experience (`/menu/:cafePublicCode/:tableToken`):** Cafe-branded animated welcome screen (`prefers-reduced-motion` aware), searchable menu with `Veg Only` filter, cart persisted per cafe/table, optional order notes (max 250 chars), server-priced ordering, live order tracking, loyalty stamps, and clickable `tel:` / WhatsApp cafe info.

## Local Development

```bash
npm install
cp .env.example .env.local
# Fill in VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (never put service-role keys in Vite env vars)
npm run dev
```

## Verification Commands

```bash
npm test                                    # Vitest + React Testing Library (14 files, 54 tests)
npx tsc --noEmit -p tsconfig.app.json       # App TypeScript check
npx tsc --noEmit -p tsconfig.node.json      # Node/Vite config TypeScript check
npm run build                               # Production Vite build (dist/)
```

## Database Setup

- **Fresh Supabase project:** Execute `supabase/migrations/01_*.sql` through `26_security_and_rpc_hardening.sql` in numeric order inside the SQL Editor (do **not** run legacy `supabase/schema.sql`).
- **Existing Supabase project:** Execute `supabase/migrations/26_security_and_rpc_hardening.sql` (idempotent, additive).
- Deploy the hardened Edge Function `supabase/functions/admin-provision-user/index.ts`.
- Run `supabase/tests/rls_and_integrity_tests.sql` inside a rolled-back transaction against your Supabase project.

## Documentation

- [CHANGELOG.md](./CHANGELOG.md) — chronological release & phase history
- [SECURITY_AUDIT.md](./SECURITY_AUDIT.md) — security findings and remediation addendum
- [PENDING_WORK.md](./PENDING_WORK.md) — remaining live-environment actions and optional future enhancements
- [DEPLOYMENT_GUIDE.md](./DEPLOYMENT_GUIDE.md) — deployment reference
