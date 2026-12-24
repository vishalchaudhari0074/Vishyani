# Bug Fix & Hardening Report (`Cafora`)

Issues discovered during Phase 1 audit of the legacy single-cafe codebase and resolved in `Cafora`:

| # | Area / File | Legacy Bug / Vulnerability | Fix Applied |
|---|---|---|---|
| 1 | `src/services/supabaseClient.ts`, `.env.local` | Hardcoded original production Supabase URL and anon key fallback inside client code. | Removed hardcoded fallbacks; `.env.local` uses safe placeholders requiring a separate Supabase project. |
| 2 | `src/services/authService.ts` | Hardcoded plaintext demo password (`sutomahima@13`) and `sessionStorage` auth flag bypass. | Removed fallback credentials and `sessionStorage` bypass; uses Supabase Auth + `get_my_auth_context()` RPC + active-user check. |
| 3 | `supabase/schema.sql` -> `supabase/migrations/17..18` | Unrestricted `USING (true)` RLS policies exposed customer phone numbers, orders, and menu mutations to `anon`. | Enabled RLS on all 24 tables with zero `USING (true)` policies; customer writes/reads route through scoped `SECURITY DEFINER` RPCs. |
| 4 | `src/services/orderService.ts` (`create_order`) | Client computed order prices/totals and masked DB insert failures by faking local success (`SC-TEMP` ID). | Moved pricing and validation to `create_order` PostgreSQL RPC; UI surfaces genuine error banner and never fakes order success. |
| 5 | `src/services/orderService.ts` -> `16_database_triggers.sql` | Polling `fetchOrders` executed `UPDATE tables` side-effects inside a read call. | Replaced read-time mutation with `tg_sync_table_occupancy` trigger on `orders` and Supabase Realtime subscriptions. |
| 6 | `src/utils/orderUtils.ts` | Duplicated phone normalization logic, UTC vs IST mismatch in `generateOrderId`, and hardcoded WhatsApp fallback phone number. | Unified `normalizeIndianPhone`, fixed IST local date formatting, and removed hardcoded WhatsApp fallback (`getWhatsAppUrl` uses cafe-specific `whatsapp_number` only). |
| 7 | `src/services/salesReportService.ts` | Eagerly imported `exceljs` + `jspdf` (~1.5 MB) into customer bundle; lacked formula sanitization; PDF summary overlay broke on multi-page exports. | Switched Excel/PDF dependencies to dynamic `import()`, added `sanitizeExcelCell()`, and fixed `summaryTop` calculation using `doc.getCurrentPageInfo().pageNumber`. |
| 8 | `src/hooks/useCart.ts`, `src/utils/customerUtils.ts` | Single global `localStorage` keys caused cross-cafe/cross-table cart & customer collisions. | Keyed customer profile by `cafeId` and cart by `(cafeId, tableId)`. |
| 9 | `src/customer/RewardsPage.tsx` | Hardcoded Suto Cafe Visit 1–5 copy and social handles in JSX. | Replaced with dynamic rendering from cafe-specific `reward_activities` records. |
| 10 | `src/customer/MenuPage.tsx` | `readyOrdersToShow` / shown-ready tracking used array state edge cases. | Used `useRef` tracking + cleaned ready modal deduplication. |
| 11 | `src/hooks/useTable.ts` + `07_cafe_tables_and_qr_codes.sql` | Fixed 10-table cap (`?table=1..10`) without per-cafe or revocable tokens. | Replaced with unlimited quota-checked `cafe_tables` + unique revocable `qr_codes` routed via `/menu/:cafePublicCode/:tableToken`. |
