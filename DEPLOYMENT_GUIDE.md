# Deployment Guide (`Cafora` Separate Staging / Production Environment)

> [!CAUTION]
> **Isolation Mandate:** NEVER deploy this copied workspace (`c:\Users\visha\Desktop\Project\Project 1\Cafora`) using the original Suto Cafe Supabase project keys or original Vercel project. Provision a completely separate Supabase project and Vercel project.

---

## 1. Supabase Setup (New Project)

1. Create a new Supabase project.
2. Apply SQL files `supabase/migrations/01_extensions_and_enums.sql` -> `22_database_verification.sql` in exact order (`SQL_EXECUTION_ORDER.md`).
3. Create your first Master Admin user in **Supabase Auth -> Users -> Add User** (Auto Confirm enabled) and promote them using the snippet at the end of `20_seed_master_admin_setup.sql`.
4. Deploy the Edge Function:
   ```powershell
   supabase login
   supabase link --project-ref YOUR_NEW_PROJECT_REF
   supabase functions deploy admin-provision-user
   ```
5. Confirm Auth URL configuration in **Supabase Dashboard -> Authentication -> URL Configuration**:
   - **Site URL:** `https://your-new-vercel-domain.vercel.app`
   - **Redirect URLs:** `https://your-new-vercel-domain.vercel.app/reset-password`, `http://localhost:5173/reset-password`

---

## 2. Vercel Deployment (New Vercel Project)

`vercel.json` is configured with SPA rewrites so `/menu/:cafe/:token`, `/login`, `/master`, `/franchise`, `/cafe`, and `/cafe/qr` route cleanly to `index.html`.

1. Connect a new repository or workspace copy to a **brand-new Vercel project**.
2. Framework Preset: **Vite** (`npm run build` -> output `dist`).
3. Add Vercel Environment Variables:
   - `VITE_SUPABASE_URL` = New Supabase Project URL
   - `VITE_SUPABASE_ANON_KEY` = New Supabase Anon Public Key
   *(Do NOT add `SUPABASE_SERVICE_ROLE_KEY` to Vercel frontend variables.)*
4. Trigger deployment and verify:
   - `/login` signs in Master Admin and opens `/master`.
   - Create a test Franchise + Cafe + Dynamic Table + QR link, then open `/menu/{public_code}/{qr_token}` on a mobile browser and place a test order.
