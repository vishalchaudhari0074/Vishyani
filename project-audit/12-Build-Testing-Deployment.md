# 12 — Build, Testing and Deployment Audit

## 1. Development & Runtime Environment

| Component | Observed / Configured Value | Source |
|---|---|---|
| **Node.js Runtime** | `v24.17.0` | Verified via `node -v` |
| **npm Version** | `11.13.0` | Verified via `npm -v` |
| **Package Name / Version** | `suto-cafe-frontend` `0.1.0` (`"type": "module"`) | `package.json:2-5` |
| **NPM Scripts** | `dev`: `vite`, `build`: `tsc -b && vite build`, `preview`: `vite preview` | `package.json:6-10` |
| **Default Local Port** | `5173` (Vite default; not overridden in `vite.config.ts`) | `vite.config.ts`, `README.md:31` |
| **Environment Variables** | `VITE_WHATSAPP_NUMBER`, `VITE_CAFE_NAME`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | `.env.example`, `.env.local` (keys present), `src/vite-env.d.ts` |

> [!NOTE]
> `src/data/cafeConfig.ts:14` hardcodes `name: "Suto Cafe"` rather than reading `import.meta.env.VITE_CAFE_NAME`, even though `.env.example:6` defines `VITE_CAFE_NAME="Suto Cafe"`. Also `src/vite-env.d.ts` does not declare `VITE_CAFE_NAME`.

---

## 2. Non-Destructive Build & Typecheck Verification Results

All verification commands were executed read-only without modifying source files, `package-lock.json`, or `dist/`:

| Check | Command Executed | Result | Details |
|---|---|---|---|
| **App TypeScript Check** | `npx tsc --noEmit -p tsconfig.app.json` | **PASSED** (Exit `0`) | 0 errors under `strict: true`, `noUnusedLocals: true`, `noUnusedParameters: true` |
| **Node Config TypeScript Check** | `npx tsc --noEmit -p tsconfig.node.json` | **PASSED** (Exit `0`) | 0 errors for `vite.config.ts` |
| **Production Vite Build** | `npx vite build --outDir <scratch/dist-verify> --emptyOutDir` | **PASSED** (Exit `0`) | 503 modules transformed in `8.52s`. Emitted warning: chunk `index-3aGuojNV.js` is `2,010.56 kB` (> 500 kB limit) |
| **Automated Unit / E2E Tests** | N/A | **NOT EXECUTED** | No test framework (`vitest`, `jest`, `playwright`, `cypress`) or `*.test.*`/`*.spec.*` files exist in the project |
| **ESLint / Linter** | N/A | **NOT EXECUTED** | No ESLint config or `lint` script exists in `package.json` |
| **Live Supabase / Vercel Checks** | N/A | **BLOCKED / SKIPPED** | Out-of-scope for read-only local audit (no live DB queries or network mutations performed) |

---

## 3. Testing & QA Coverage Analysis

- **Automated Test Coverage:** **0%** (0 test files, 0 assertions, no CI pipeline in `.github/workflows/`).
- **Manual QA Documentation:** `SUTO_CAFE_FULL_TEST_PLAN.md` (341 lines) documents 82 manual test cases executed on September 25, 2026 across 11 modules plus 2 bug reports (`BUG-001`, `BUG-002`) and a Vercel smoke test (`https://sutocafe-gamma.vercel.app/`).
- **Drift Detected Between Manual QA Doc and Current Code:**
  - `SUTO_CAFE_FULL_TEST_PLAN.md` (`TC-QR-007` & `BUG-001`) states opening `/` without `?table=` renders `InvalidTable`. Current `src/App.tsx:69-98` (committed in `33791ef`) renders `AdminLoginPage`/`AdminDashboardPage` at `/` and shows `InvalidTable` only on `/menu` or invalid `?table=...`.
  - `SUTO_CAFE_FULL_TEST_PLAN.md` (`TC-CART-006`) states cart persists in `localStorage` under `suto_cafe_cart`. Actual `src/hooks/useCart.ts:9-15` persists per-table cart in `sessionStorage` under `suto-cafe-cart-table-${tableNumber}`.
  - `SUTO_CAFE_FULL_TEST_PLAN.md` does not cover the subsequently added `CategoryEditorModal` (`eec6eff`) or `SalesReportTab` (`7b9fffe`, `f96553a`, `e2b77b2`).

---

## 4. Build, Hosting & Deployment Configuration

- **Static SPA Output:** `vite build` produces static HTML/CSS/JS/MP3 assets into `dist/`.
- **Vercel Hosting (`vercel.json`):** Rewrites `/(.*)` to `/index.html`, enabling client-side routes `/admin`, `/qr`, and `/menu` without 404s.
- **Netlify Hosting (`public/_redirects`):** `/* /index.html 200`, providing equivalent SPA fallback routing.
- **Database Provisioning:** Manual SQL execution in Supabase SQL Editor (`supabase/schema.sql`, then `supabase/update_menu_and_categories.sql`).
- **CI/CD:** None present in the repository (relies on Vercel/Netlify Git integration or manual deploy).
- **Workspace Hygiene Note:** `dist/`, `tsconfig.app.tsbuildinfo`, and `tsconfig.node.tsbuildinfo` exist in the workspace (`dist/` is in `.gitignore`; `*.tsbuildinfo` is not in `.gitignore`).
