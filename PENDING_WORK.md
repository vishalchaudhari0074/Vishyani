# Pending Work & Live-Environment Checklist — Vishyani

All local code enhancements (Security Phase 1, SEO, Rebrand, and Enhancement Phases A–D) are implemented and verified with **14/14 Vitest files (54/54 tests)**, clean `tsc --noEmit`, and clean `vite build`.

The items below require **live credentials, external services, or user confirmation**.

## 1. Critical (Live Environment & Security)
- [ ] **Rotate & delete `Credential.txt`:** Rotate any credentials stored in local `Credential.txt` in your Supabase Dashboard, then delete the file from disk. (Already ignored by `.gitignore`.)
- [ ] **Configure `.env.local` & Vercel env vars:** Set `VITE_CAFE_NAME="Vishyani"`, `VITE_SUPABASE_URL`, and `VITE_SUPABASE_ANON_KEY`. Leave `VITE_API_BASE_URL` empty to run purely against Supabase. **Never** add `SUPABASE_SERVICE_ROLE_KEY` to Vite/Vercel.
- [ ] **Apply migration `26`:** Run `supabase/migrations/26_security_and_rpc_hardening.sql` in the Supabase SQL Editor (or `01`–`26` on a fresh project).
- [ ] **Deploy Edge Function:** Deploy updated `supabase/functions/admin-provision-user/index.ts` and configure `ALLOWED_ORIGINS` secret (no wildcard `*`).
- [ ] **Execute live RLS tests:** Run `supabase/tests/rls_and_integrity_tests.sql` inside a rolled-back transaction on your Supabase project and verify `0` failures.
- [ ] **Update production domain/contact:** Replace `vishyani.app` / `support@vishyani.app` in `index.html`, `public/robots.txt`, `public/sitemap.xml`, `SeoHead.tsx`, and `LandingPage.tsx` once your custom domain is connected.

## 2. Medium Priority (QA & Polish)
- [ ] **Live responsive browser QA (`320px–1920px`):** Enable Chrome remote debugging (`chrome://inspect/#remote-debugging`) or test manually across `/`, `/login`, `/not-found`, `/menu/:cafe/:token`, `/master`, `/franchise`, and `/cafe`.
- [ ] **PNG Open Graph image:** Export `public/og-image.svg` as a `1200×630` `og-image.png` for older social crawlers (WhatsApp / legacy X cards).
- [ ] **Master Admin feature-override UI editor:** Add a dedicated modal in `MasterDashboardPage` if you need per-franchise overrides beyond plan-level defaults.
- [ ] **End-to-End testing:** Add Playwright E2E coverage once a staging Supabase instance is available.

## 3. Low Priority / Optional Cleanup
- [ ] Remove/archive unused legacy files after confirmation: `src/data/cafeConfig.ts`, `src/data/menuData.ts`, root `Audio/alarm_classic.mp3`, `supabase/schema.sql`, `supabase/update_menu_and_categories.sql`, and unused `generateOrderId()` in `src/utils/orderUtils.ts`.
- [ ] Keep `AI-Development-Resources/` outside production deployments (already excluded by `.gitignore`).
- [ ] Decide whether to keep, activate, or archive the existing optional `backend/` Spring Boot scaffold (left untouched per instructions).
- [ ] If phone OTP verification is later required, evaluate a compliant cloud provider (e.g. Supabase Phone Auth with Twilio / MSG91 + India DLT registration) instead of `Free-OTP-Gateway-main`.
