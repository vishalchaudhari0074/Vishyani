# Backup & Recovery Guide (`Cafora`)

## 1. Original Project Protection

- `Cafora` operates in an isolated workspace (`c:\Users\visha\Desktop\Project\Project 1\Cafora`) with `.env.local` stripped of original Supabase keys.
- Keeping separate Supabase and Vercel projects ensures backups, migrations, and experiments in `Cafora` cannot impact the live Suto Cafe deployment.

---

## 2. Database Backup Strategy (Supabase)

1. **Automated Backups:** Enable Supabase Daily Backups (or Point-in-Time Recovery on Pro plans) on the new `Cafora` Supabase project.
2. **Pre-Migration Logical Dump:** Before applying future schema changes, export schema and data via `pg_dump` or `supabase db dump`:
   ```powershell
   supabase db dump --file backup_schema_$(Get-Date -Format yyyyMMdd).sql
   supabase db dump --data-only --file backup_data_$(Get-Date -Format yyyyMMdd).sql
   ```
3. **Storage Assets (`cafe-assets`):** Periodically sync/mirror uploaded cafe logos and menu images from the Supabase Storage bucket if disaster recovery outside Supabase is required.

---

## 3. Recovery Procedures

- **Accidental Table Deletion by Admin:** `archive_cafe_table` preserves past orders by nullifying `orders.table_id` while keeping `orders.table_number` intact, and sets `archived_at` / `is_active = FALSE` on tables where possible.
- **Compromised Printed Table QR:** Run **Regenerate QR** (`regenerate_table_qr` RPC) or **Revoke QR** (`revoke_table_qr` RPC) for immediate single-table invalidation without data loss.
- **Compromised Admin Account:** Master Admin or owning Franchise/Cafe Admin can immediately suspend the account (`set_user_active` with `isActive: false`) or force a password reset (`reset_user_password` / `trigger_password_reset_email`) via `admin-provision-user`. `is_active_user()` blocks suspended users across all RLS policies and `get_my_auth_context()`.
- **Schema Rollback / Clean Rebuild:** Since `01_extensions_and_enums.sql` -> `22_database_verification.sql` are cleanly ordered and documented (`SQL_EXECUTION_ORDER.md`), a fresh staging database can be reconstructed deterministically from `supabase/migrations/`.
