# Dynamic Table & QR Code Management Guide (`Cafora`)

## 1. Design Goals

Replaces the original app's fixed `?table=1..10` numeric routing with unlimited per-cafe dynamic tables and cryptographically random, revocable QR tokens:

```
https://<your-domain>/menu/<cafe_public_code>/<qr_token>
```

Example: `https://cafora.example.com/menu/suto-dharampeth/tok_...`

---

## 2. Database & Token Lifecycle (`07_cafe_tables_and_qr_codes.sql`, `15_database_functions.sql`)

- **`cafe_tables`:** Each cafe manages its own table numbers (`table_number`), custom display labels (`table_name`, e.g., `"Patio 4"`, `"VIP Booth"`), seating capacity, `status` (`Available` / `Occupied` / `Inactive`), and `is_active`.
- **Quota Enforcement (`16_database_triggers.sql`):** `trg_cafe_tables_enforce_quota` prevents adding active tables past `LEAST(cafes.max_tables, franchise_models.max_tables_per_cafe)`.
- **`qr_codes`:** Stores unique `qr_token`, incrementing `qr_version`, `is_active`, `scan_count`, `last_scanned_at`, and `revoked_at`. A partial unique index ensures at most one active QR token exists per `table_id`.

---

## 3. Admin Workflows (`TablesAndQRTab.tsx`, `QRCodesPage.tsx`, `TableQRCard.tsx`)

1. **Create Table:** Cafe Admin clicks **Add Table** -> calls `create_cafe_table` RPC -> creates the `cafe_tables` row and automatically mints active QR token `v1`.
2. **Edit / Toggle Table Status:** Rename tables, change capacity, or mark `Available` / `Occupied` / `Inactive` (`tg_sync_table_occupancy` also automates occupancy from live orders).
3. **Regenerate QR Token (`regenerate_table_qr`):** Immediately revokes the old printed token (`is_active = FALSE`) and generates a fresh `qr_token` at `qr_version + 1`. Old stickers stop working cleanly (`InvalidTable` screen).
4. **Revoke QR (`revoke_table_qr`):** Disables a lost/damaged table QR immediately until a replacement token is generated.
5. **Archive / Delete Table (`archive_cafe_table`):**
   - If the table currently has `Pending`, `Preparing`, `Ready`, or `Served` orders, the RPC refuses by default and warns the admin (`active_orders_count`) unless `p_force = TRUE` is confirmed.
   - Historical `orders` preserve `table_number` as a snapshot and set `table_id = NULL`, protecting sales reports from breaking.
6. **Print & Download (`/cafe/qr`):** Uses `TableQRCard.tsx` (`qrcode.react`) to render branded cards (cafe logo/name, `qr_card_headline`, `qr_card_subtext`, version pill) and export PNG or print full A4 sheets.
