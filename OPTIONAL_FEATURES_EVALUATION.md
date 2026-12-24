# Optional & Additional Features Evaluation Report

**Prepared For:** Suto Cafe Multi-Franchise & Multi-Cafe SaaS Transformation  
**Date:** December 6, 2026  
**Policy:** None of these optional features will be implemented automatically without your explicit approval. Each is assessed on usefulness, implementation cost/effort, architectural complexity, dependencies, and recommended classification.

---

## Classification Summary

| Classification | Meaning |
|---|---|
| **Essential** | Strongly needed for secure, operable multi-tenant SaaS launch; low-to-medium incremental effort on top of core Phase 2–9 architecture. |
| **Recommended** | High business/operational value for franchise owners and cafe operators; clean fit for Phase 8+ or immediate post-MVP sprint. |
| **Optional** | Useful for specific franchise verticals or larger chains, but adds schema/UI complexity not needed for initial launch. |
| **Future Expansion** | High complexity, regulatory/third-party cost, or separate domain scope (ERP/accounting/CRM); defer to v2/v3. |

---

## Detailed Feature Assessment

| # | Feature | Usefulness | Cost (Infra / 3rd Party) | Complexity | Key Dependencies | Classification |
|---|---|---|---|---|---|---|
| 1 | **Audit Logs** | **Very High** — Essential for multi-level accountability (who suspended a franchise, edited prices, approved rewards, or cancelled orders). | \$0 (PostgreSQL table) | Low-Medium | `activity_logs` table, DB triggers/RPCs | **Essential** |
| 2 | **Staff Management & Custom Role Permissions** | **Very High** — Required in Level 3 Cafe Admin so cashiers/kitchen staff don't have destructive owner privileges. | \$0 (Supabase Auth + JSONB/table permissions) | Medium | `cafe_members`, `admin-provision-user` Edge Function, RLS helpers | **Essential** |
| 3 | **Centralized Franchise Analytics & Cafe-Wise Analytics** | **Very High** — Core value proposition for Level 1 Master Admin & Level 2 Franchise Admin dashboards. | \$0 (PostgreSQL aggregate RPCs / views) | Medium | `orders`, `order_items`, `cafes`, `franchises` | **Essential** |
| 4 | **Platform-Wide Feature Flags** | **High** — Allows Master Admin to safely roll out or kill-switch modules globally or per franchise model. | \$0 (PostgreSQL `feature_modules` + `plan_features`) | Low | `franchise_models`, `plan_features` | **Essential** |
| 5 | **Data Backup & Recovery Tooling** | **High** — Protects multi-tenant SaaS data; documented PITR/pg_dump procedures + safe soft-archive prevent accidental wipes. | \$0–\$25/mo (Supabase Pro PITR recommended for prod; free tier uses scheduled `pg_dump`) | Low-Medium | Supabase CLI / GitHub Actions backup script + `BACKUP_AND_RECOVERY_GUIDE.md` | **Essential** |
| 6 | **Franchise Subscription Plans & Trial Accounts** | **High** — Extends `franchise_models` with billing cycle metadata, `trial_ends_at`, and plan status visibility. | \$0 (metadata) | Medium | `franchises`, `franchise_models` | **Recommended** |
| 7 | **Import / Export Functionality** | **High** — Bulk menu CSV/Excel import when onboarding a new cafe + existing Excel/PDF sales exports. | \$0 (`ExcelJS` already installed) | Medium | `menu_items`, `categories`, `ExcelJS` | **Recommended** |
| 8 | **Advanced QR Analytics** | **Medium-High** — Track QR scan counts -> order conversion rate per table & per cafe. | \$0 (lightweight `qr_scan_events` or counter) | Low-Medium | `qr_codes`, `resolve_qr_menu_context` RPC | **Recommended** |
| 9 | **Customer Feedback Management** | **Medium-High** — Capture post-order star rating & comment before/instead of public negative Google reviews. | \$0 | Low-Medium | `orders`, new `customer_feedback` table | **Recommended** |
| 10 | **Coupon & Discount Management** | **Medium-High** — Promo codes / flat or % discounts validated server-side inside `create_order` RPC. | \$0 | Medium | `create_order` RPC, `coupons` table, `orders` discount columns | **Recommended** |
| 11 | **Automated Subscription Expiration** | **Medium** — Auto-suspend/grace-period franchises when `subscription_expires_at` passes via `pg_cron` or scheduled Edge Function. | \$0 (Supabase `pg_cron`) | Medium | `franchises` billing fields, `pg_cron` | **Optional** |
| 12 | **Subscription & Billing Management (Payment Gateway)** | **Medium** — Automated Razorpay/Stripe invoicing & webhook plan upgrades. | Gateway fees (2%+) + webhook maintenance | High | Razorpay/Stripe accounts, Edge Function webhooks, tax compliance | **Optional** |
| 13 | **GST Invoice Support** | **Medium-High (India)** — CGST/SGST tax breakdown, GSTIN on cafe settings, tax-compliant receipt & Excel/PDF columns. | \$0 | Medium | `cafe_settings.gstin`, `menu_items.tax_rate`, `orders` tax snapshot, `salesReportService.ts` | **Optional** (Recommended if cafes are GST-registered) |
| 14 | **Customer Database & CRM** | **Medium** — Unified customer directory per cafe (visit frequency, total spend, favorite items, PII-protected). | \$0 | Medium | `orders`, `customer_rewards`, strict RLS | **Optional** |
| 15 | **Multi-Branch Customer Loyalty** | **Medium** — Earn stamps at Cafe A1 and redeem at Cafe A2 under the same Franchise (configurable per franchise model). | \$0 | Medium-High | `customer_rewards` scoped by `franchise_id` vs `cafe_id` flag | **Optional** |
| 16 | **Email & WhatsApp Notifications (Automated API)** | **Medium** — Currently WhatsApp uses zero-cost `wa.me` click-to-chat. Automated server-sent WhatsApp Business API / Email alerts add recurring per-message cost. | Paid (Meta WhatsApp Business API / Twilio / Resend per message) | Medium-High | Edge Functions, external API keys, DLT/Meta template approval | **Optional** (Keep zero-cost `wa.me` as default; Email via Resend/SMTP for admin resets) |
| 17 | **Scheduled Reports** | **Low-Medium** — Daily/weekly automated email summary of sales to Franchise/Cafe Admin. | \$0–Low (Resend/SMTP free tier) | Medium | `pg_cron` + Edge Function + email provider | **Optional** |
| 18 | **Custom Domain Support** | **Low-Medium** — Allow Enterprise franchises to map `order.brand.com` to their cafes. | Vercel Pro / DNS automation complexity | High | Vercel Domains API, host-header tenant resolution | **Future Expansion** |
| 19 | **Inventory Management & Low-Stock Alerts** | **Medium** — Ingredient/SKU tracking, recipe BOM deduction on each order, low-stock alerts. | \$0 | Very High | Separate `ingredients`, `recipes`, `stock_movements` subsystem | **Future Expansion** |
| 20 | **Expense Management & Profit/Loss Reports** | **Medium** — Track rent, salaries, raw material bills, and compute net P&L against sales. | \$0 | High | `expenses`, `expense_categories`, accounting workflows | **Future Expansion** |

---

## Recommendation Summary for Approval

1. **Include in Core SaaS Build (Essential):** Audit Logs (`activity_logs`), Staff Management with Permissions, Centralized Franchise & Cafe Analytics, Feature Flags (`franchise_models` + `plan_features`), and Backup/Recovery scripts & docs. (Note: Audit logs, staff permissions, franchise/cafe analytics, and feature modules are already explicitly requested in Phases 2, 5, and 7!)
2. **Consider Adding Now or Right After Core Launch (Recommended):** Trial/Plan metadata on franchises, Bulk Menu Import, QR Scan Analytics, and GST Invoice fields (if target cafes charge GST).
3. **Defer to v2 (Optional / Future Expansion):** Automated Razorpay/Stripe billing, WhatsApp Business API (keep free `wa.me` click-to-chat for customer ordering), Custom Domains, Full Inventory/BOM, and Expense/P&L accounting.
