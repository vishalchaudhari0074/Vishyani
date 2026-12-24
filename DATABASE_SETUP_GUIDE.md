# Database Setup Guide (`Cafora` New Supabase Project)

> [!CAUTION]
> **Do NOT connect or apply these scripts to the original Suto Cafe Supabase project.**  
> Create a **brand-new Supabase project** first and use only the new project's credentials.

---

## 1. Create a New Supabase Project

1. Sign in to Supabase Dashboard and click **New Project**.
2. Record:
   - **Project URL** (`VITE_SUPABASE_URL`)
   - **Anon Public Key** (`VITE_SUPABASE_ANON_KEY`)
   - **Service Role Key** (`SUPABASE_SERVICE_ROLE_KEY` — server/Edge Function only; never add to `.env.local` or frontend env vars)

---

## 2. Configure Local Environment (`.env.local`)

Update `c:\Users\visha\Desktop\Project\Project 1\Cafora\.env.local`:
```env
VITE_SUPABASE_URL=https://YOUR_NEW_PROJECT_REF.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_NEW_SUPABASE_ANON_KEY
```

---

## 3. Run SQL Migrations (`01` through `22`)

Run every file in `supabase/migrations/` in exact numeric order (see `SQL_EXECUTION_ORDER.md`) using either:
- **Supabase SQL Editor** (copy/paste in order `01` to `22`), or
- **Supabase CLI**: `supabase link --project-ref YOUR_NEW_PROJECT_REF` followed by applying migrations in sequence.

*(Note: `21_seed_demo_data.sql` is optional demo data containing two sample franchises, three cafes, and dynamic tables.)*

---

## 4. Bootstrap the First Master Admin

1. In **Supabase Dashboard -> Authentication -> Users -> Add user**, create your Master Admin email and strong password with **Auto Confirm User** enabled.
2. Execute the Master Admin promotion block at the bottom of `supabase/migrations/20_seed_master_admin_setup.sql` (substituting your Master Admin email address) to populate `public.profiles` and assign `public.user_roles` (`role = 'master_admin'`).

---

## 5. Deploy the Edge Function (`admin-provision-user`)

```powershell
supabase functions deploy admin-provision-user
```
This deploys `supabase/functions/admin-provision-user/index.ts`, which uses Supabase's built-in `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` runtime secrets to allow authenticated Master, Franchise, and Cafe Admins to create subordinate accounts, reset passwords, and suspend/reactivate users safely.

---

## 6. Post-Setup Verification

1. Execute `supabase/migrations/22_database_verification.sql` in the SQL Editor and verify:
   - All 24 tables report `rls_enabled = true`.
   - Zero `USING (true)` or unrestricted `public` policies exist.
   - All 4 default franchise models (`basic`, `standard`, `premium`, `enterprise`) and 10 `feature_modules` are present.
2. Optionally run `supabase/tests/rls_and_integrity_tests.sql` inside a rolled-back transaction (`BEGIN ... ROLLBACK`) against seeded demo data to verify DB constraints, anonymous denial, and QR revocation behavior.
