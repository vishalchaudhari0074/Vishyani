# Role & Permission Matrix (`Cafora`)

## 1. Platform Roles (`public.app_role`)

| Capability / Area | Customer (Anon QR) | `staff` | `cafe_admin` | `franchise_admin` | `master_admin` |
|---|---|---|---|---|---|
| Browse menu, cart, checkout on active QR | Yes (`resolve_qr_menu_context`, `create_order`) | N/A | N/A | N/A | N/A |
| Access `/master` portal | No | No | No | No | Yes |
| Create/update/suspend Franchises & Models | No | No | No | No | Yes |
| Provision `franchise_admin` accounts | No | No | No | No | Yes |
| View global non-PII analytics | No | No | No | No | Yes (`get_master_dashboard_analytics`) |
| Access `/franchise` portal | No | No | No | Own franchise only | Yes (any) |
| Create/edit/archive Cafes in franchise | No | No | No | Own franchise (`max_cafes` capped) | Yes |
| Provision `cafe_admin` accounts | No | No | No | Own franchise only | Yes |
| Enable cafe feature module | No | No | No | Only if enabled in Franchise Model & `feature_overrides` | Yes |
| Access `/cafe` portal | No | Assigned cafe only | Assigned cafe only | Any cafe in own franchise | Yes |
| View/manage Orders (`update_order_status`) | Own order tracking (`get_customer_orders`) | Requires `permissions.orders` & module `order_management` | Yes | Yes (within franchise) | Yes |
| Manage Menu & Categories CRUD | Read-only via RPC | Requires `permissions.menu` & module `menu_management` | Yes | Yes | Yes |
| Manage Dynamic Tables | No | Requires `permissions.tables` | Yes (`max_tables` capped) | Yes | Yes |
| Generate/Revoke/Print Table QRs (`/cafe/qr`) | No | Requires `permissions.qr` | Yes | Yes | Yes |
| Approve/Reject/Redeem Rewards | Submit own claims (`submit_reward_claim`) | Requires `permissions.rewards` & module `rewards` | Yes | Yes | Yes |
| View Sales Reports & Excel/PDF Exports | No | Requires `permissions.reports` & module `sales_reports` | Yes | Yes | Yes |
| Update Cafe Settings / Branding / WhatsApp | No | Requires `permissions.settings` | Yes | Yes | Yes |
| Provision/Edit Cafe Staff Permissions | No | Requires `permissions.staff` & module `staff_management` | Yes | Yes | Yes |

---

## 2. Staff Fine-Grained Permission Flags (`cafe_members.permissions` / `StaffPermissions`)

Defined in `src/types/saas.ts` and persisted in PostgreSQL `cafe_members.permissions`:
- `orders`: Live orders queue, status transitions, new manual order creation.
- `menu`: Categories & menu item CRUD, image uploads.
- `tables`: Table CRUD, table status controls.
- `qr`: Tokenized QR generation, revocation, and `/cafe/qr` A4 print access.
- `rewards`: Loyalty campaign editing, claim approval/rejection, reward redemption.
- `reports`: Order history & date-range Sales Report with Excel/PDF exports.
- `settings`: Cafe branding, WhatsApp configuration, opening hours, alarm sound settings.
- `staff`: Creating/suspending `staff` members and editing their `StaffPermissions` (requires `staff_management` module enabled on cafe/franchise model).

---

## 3. Franchise Model Feature Enforcement (`plan_features`)

Default seeded feature modules (`20_seed_master_admin_setup.sql`):
- `basic` (`max_cafes=1`, `max_tables_per_cafe=10`): `qr_ordering`, `menu_management`, `order_management`
- `standard` (`max_cafes=3`, `max_tables_per_cafe=20`): Basic + `rewards`, `sales_reports`, `advanced_qr_customization`
- `premium` (`max_cafes=10`, `max_tables_per_cafe=40`): Standard + `advanced_analytics`, `multi_cafe_reporting`, `staff_management`
- `enterprise` (`max_cafes=100`, `max_tables_per_cafe=150`): Premium + `custom_integrations`

Both backend helper `public.has_cafe_feature(p_cafe_id, p_module_key)` and Franchise UI/service (`saveCafe` in `franchiseService.ts`) intersect cafe toggles against the franchise's effective model entitlements so disabled modules cannot be escalated by lower tiers.
