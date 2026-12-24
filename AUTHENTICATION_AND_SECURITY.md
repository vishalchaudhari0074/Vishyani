# Authentication & Security Architecture (`Cafora`)

## 1. Legacy Vulnerabilities Eliminated

1. **Removed Hardcoded Demo Password & Session Spoofing (`src/services/authService.ts`):**
   - Original single-cafe app fell back to comparing plaintext password `sutomahima@13` and storing an unverified flag in `sessionStorage`.
   - New implementation exclusively uses `supabase.auth.signInWithPassword` and server-side JWT validation via `get_my_auth_context()`.
2. **Removed Hardcoded Supabase Keys (`src/services/supabaseClient.ts`, `.env.local`):**
   - Removed embedded original project URL/anon key fallbacks from client source. Application requires `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
3. **Eliminated Unrestricted Public RLS (`supabase/migrations/17_enable_rls.sql`, `18_rls_policies.sql`):**
   - Original schema allowed open `USING (true)` CRUD access across `orders`, `menu_items`, `rewards`, `customer_rewards`, etc.
   - New schema enables RLS on all 24 tables and denies direct `anon` table reads/writes to sensitive operational/PII tables.
4. **Moved Checkout & Rewards Integrity to `SECURITY DEFINER` RPCs (`15_database_functions.sql`):**
   - `create_order` looks up `cafes`, `qr_codes`, `cafe_tables`, and `menu_items` inside PostgreSQL, recomputes unit prices, line totals, and `total_amount` on the server, and rejects inactive cafes, suspended franchises, unavailable items, or revoked QR tokens.
5. **Protected Excel Export Against Formula Injection (`src/services/salesReportService.ts`):**
   - Added CSV/Excel formula prefix sanitization (`=`, `+`, `-`, `@`, `\t`, `\r`) before writing cell strings into ExcelJS workbooks.

---

## 2. Authentication & Session Lifecycle

1. User signs in on `/login` (`AdminLoginPage.tsx`) using email + password (`loginWithEmailPassword`).
2. `authService.ts` verifies the Supabase Auth session exists, then calls RPC `get_my_auth_context()`.
3. `get_my_auth_context()` inspects `profiles.is_active`, `user_roles`, `franchise_members` (with joined active franchise/model), and `cafe_members` (with joined cafe & computed effective feature map).
4. If `profiles.is_active = false`, `loginWithEmailPassword` signs the session out immediately and rejects login with `"Your account has been suspended."`.
5. On `/login` **"Forgot Password?"**, `requestPasswordReset()` triggers `supabase.auth.resetPasswordForEmail()` redirecting to `/reset-password`.

---

## 3. Secure User Provisioning (`supabase/functions/admin-provision-user/index.ts`)

Because Supabase browser clients cannot securely create other Auth accounts or set passwords with the `anon` key without signing out the admin or exposing `service_role`, all user provisioning runs through the Edge Function `admin-provision-user`:

- Extracts caller JWT from `Authorization: Bearer ...` and verifies caller identity via `userClient.auth.getUser()` and `profiles.is_active`.
- Enforces hierarchical rules server-side before invoking `adminClient` (`SUPABASE_SERVICE_ROLE_KEY`):
  - **`create_franchise_admin`**: `master_admin` only.
  - **`create_cafe_admin`**: `master_admin` or `franchise_admin` owning `franchiseId`.
  - **`create_staff`**: `master_admin`, owning `franchise_admin`, or `cafe_admin` owning `cafeId`.
  - **`reset_user_password` / `set_user_active` / `trigger_password_reset_email`**: Restricted by caller authority over the target user's franchise/cafe membership.

---

## 4. Database Security Verification

- **Verified by static inspection & unit tests (`tenantIsolationAndServices.test.ts`):** Verified client-side rejection of fallback passwords, suspended sessions, revoked QR errors, and feature-cap clamping.
- **Pending live database execution:** Running `22_database_verification.sql` and `supabase/tests/rls_and_integrity_tests.sql` against the newly provisioned Supabase instance.
