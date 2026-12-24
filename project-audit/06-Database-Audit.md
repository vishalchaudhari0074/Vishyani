# 06 — Complete Database Architecture Audit

## 1. Evidence & Verification Boundaries

| Source Category | Status | Scope Covered |
|---|---|---|
| **Local SQL Scripts** | Verified | `supabase/schema.sql` (424 lines) and `supabase/update_menu_and_categories.sql` (140 lines) |
| **Local Frontend Code** | Verified | `src/services/*.ts` (`supabaseClient.ts`, `menuService.ts`, `orderService.ts`, `rewardService.ts`, `salesReportService.ts`) |
| **Live Supabase PostgreSQL State** | **Unverified** | Direct live database inspection/queries were **not** executed during this read-only audit. Whether `update_menu_and_categories.sql` was run or whether manual edits were made in the Supabase Dashboard cannot be confirmed from local files alone. |

---

## 2. Database Technology & Configuration

- **Database:** PostgreSQL (Supabase managed platform, `public` schema).
- **UUID Generation:** `pgcrypto` extension (`gen_random_uuid()`).
- **Client Library:** `@supabase/supabase-js` `2.116.0` initialized in `src/services/supabaseClient.ts`.
- **Migrations:** Managed via ad-hoc SQL files in `supabase/`, not via Supabase CLI migration timestamps (`supabase/migrations/` does not exist).

---

## 3. Complete Table-by-Table Schema Documentation (`supabase/schema.sql`)

### 3.1 `public.categories`
- **Purpose:** Menu categories displayed in customer `CategoryNav` and admin Menu Management.

| Column | Data Type | Key / Constraints | Nullable | Default |
|---|---|---|---|---|
| `id` | `UUID` | `PRIMARY KEY` | NO | `gen_random_uuid()` |
| `name` | `TEXT` | `NOT NULL`, `UNIQUE` | NO | — |
| `icon` | `TEXT` | `NOT NULL` | NO | `'🍽️'` |
| `display_order` | `INT` | — | YES | `0` |
| `created_at` | `TIMESTAMPTZ` | — | YES | `NOW()` |

### 3.2 `public.menu_items`
- **Purpose:** Cafe food & beverage items linked to categories.

| Column | Data Type | Key / Constraints | Nullable | Default |
|---|---|---|---|---|
| `id` | `UUID` | `PRIMARY KEY` | NO | `gen_random_uuid()` |
| `category_id` | `UUID` | `FK -> public.categories(id) ON DELETE CASCADE` | YES | — |
| `name` | `TEXT` | `NOT NULL` | NO | — |
| `description` | `TEXT` | — | YES | — |
| `price` | `DECIMAL(10, 2)` | `NOT NULL` | NO | — |
| `image_url` | `TEXT` | — | YES | — |
| `is_veg` | `BOOLEAN` | — | YES | `TRUE` |
| `is_available` | `BOOLEAN` | — | YES | `TRUE` |
| `created_at` | `TIMESTAMPTZ` | — | YES | `NOW()` |

### 3.3 `public.tables`
- **Purpose:** Physical cafe tables (1–10) and their occupancy status.

| Column | Data Type | Key / Constraints | Nullable | Default |
|---|---|---|---|---|
| `id` | `UUID` | `PRIMARY KEY` | NO | `gen_random_uuid()` |
| `table_number` | `INT` | `NOT NULL`, `UNIQUE` | NO | — |
| `status` | `TEXT` | — | YES | `'Available'` |
| `created_at` | `TIMESTAMPTZ` | — | YES | `NOW()` |

### 3.4 `public.orders`
- **Purpose:** Customer QR orders (header record).

| Column | Data Type | Key / Constraints | Nullable | Default |
|---|---|---|---|---|
| `id` | `UUID` | `PRIMARY KEY` | NO | `gen_random_uuid()` |
| `order_number` | `TEXT` | `NOT NULL`, `UNIQUE` | NO | — |
| `table_number` | `INT` | `NOT NULL` | NO | — |
| `customer_name` | `TEXT` | `NOT NULL` | NO | — |
| `customer_phone` | `TEXT` | `NOT NULL` | NO | — |
| `total_amount` | `DECIMAL(10, 2)` | `NOT NULL` | NO | — |
| `status` | `TEXT` | — | YES | `'New'` |
| `created_at` | `TIMESTAMPTZ` | — | YES | `NOW()` |

### 3.5 `public.order_items`
- **Purpose:** Line items belonging to an order (denormalizes `item_name` and `unit_price` for historical accuracy).

| Column | Data Type | Key / Constraints | Nullable | Default |
|---|---|---|---|---|
| `id` | `UUID` | `PRIMARY KEY` | NO | `gen_random_uuid()` |
| `order_id` | `UUID` | `FK -> public.orders(id) ON DELETE CASCADE` | YES | — |
| `menu_item_id` | `UUID` | `FK -> public.menu_items(id) ON DELETE SET NULL` | YES | — |
| `item_name` | `TEXT` | `NOT NULL` | NO | — |
| `unit_price` | `DECIMAL(10, 2)` | `NOT NULL` | NO | — |
| `quantity` | `INT` | `NOT NULL` | NO | — |
| `subtotal` | `DECIMAL(10, 2)` | `NOT NULL` | NO | — |

### 3.6 `public.rewards`
- **Purpose:** Loyalty campaign definition (default: 5 visits -> Free Thick Cold Coffee).

| Column | Data Type | Key / Constraints | Nullable | Default |
|---|---|---|---|---|
| `id` | `UUID` | `PRIMARY KEY` | NO | `gen_random_uuid()` |
| `name` | `TEXT` | `NOT NULL` | NO | `'Free Thick Cold Coffee'` |
| `description` | `TEXT` | — | YES | `'Get one free Thick Cold Coffee...'` |
| `required_visits` | `INT` | `NOT NULL` | NO | `5` |
| `expiry_date` | `TIMESTAMPTZ` | — | YES | `'2026-12-31 23:59:59+05:30'` |
| `is_active` | `BOOLEAN` | — | YES | `TRUE` |
| `created_at` | `TIMESTAMPTZ` | — | YES | `NOW()` |
| `updated_at` | `TIMESTAMPTZ` | — | YES | `NOW()` |

### 3.7 `public.reward_activities`
- **Purpose:** Per-visit activity rules tied to a reward campaign.

| Column | Data Type | Key / Constraints | Nullable | Default |
|---|---|---|---|---|
| `id` | `UUID` | `PRIMARY KEY` | NO | `gen_random_uuid()` |
| `reward_id` | `UUID` | `FK -> public.rewards(id) ON DELETE CASCADE`, `UNIQUE(reward_id, visit_number)` | YES | — |
| `visit_number` | `INT` | `NOT NULL`, `UNIQUE(reward_id, visit_number)` | NO | — |
| `activity_type` | `TEXT` | `NOT NULL` | NO | — |
| `title` | `TEXT` | `NOT NULL` | NO | — |
| `description` | `TEXT` | — | YES | — |
| `external_url` | `TEXT` | — | YES | — |
| `is_active` | `BOOLEAN` | — | YES | `TRUE` |
| `created_at` | `TIMESTAMPTZ` | — | YES | `NOW()` |
| `updated_at` | `TIMESTAMPTZ` | — | YES | `NOW()` |

### 3.8 `public.customer_rewards`
- **Purpose:** Current loyalty cycle, stamp/visit count, and unlock status per customer phone.

| Column | Data Type | Key / Constraints | Nullable | Default |
|---|---|---|---|---|
| `id` | `UUID` | `PRIMARY KEY` | NO | `gen_random_uuid()` |
| `customer_phone` | `TEXT` | `NOT NULL`, `UNIQUE` | NO | — |
| `customer_name` | `TEXT` | — | YES | — |
| `reward_id` | `UUID` | `FK -> public.rewards(id) ON DELETE SET NULL` | YES | — |
| `current_visit_count` | `INT` | — | YES | `0` |
| `current_stamp_count` | `INT` | — | YES | `0` |
| `cycle_number` | `INT` | — | YES | `1` |
| `status` | `TEXT` | — | YES | `'ACTIVE'` |
| `created_at` | `TIMESTAMPTZ` | — | YES | `NOW()` |
| `updated_at` | `TIMESTAMPTZ` | — | YES | `NOW()` |

### 3.9 `public.reward_verification_requests`
- **Purpose:** Pending/approved/rejected customer claims for visit stamps.

| Column | Data Type | Key / Constraints | Nullable | Default |
|---|---|---|---|---|
| `id` | `UUID` | `PRIMARY KEY` | NO | `gen_random_uuid()` |
| `customer_phone` | `TEXT` | `NOT NULL` | NO | — |
| `customer_name` | `TEXT` | — | YES | — |
| `reward_id` | `UUID` | `FK -> public.rewards(id) ON DELETE SET NULL` | YES | — |
| `order_id` | `TEXT` | No FK (stores `orders.order_number` text) | YES | — |
| `visit_number` | `INT` | `NOT NULL` | NO | — |
| `cycle_number` | `INT` | `NOT NULL` | NO | `1` |
| `activity_type` | `TEXT` | `NOT NULL` | NO | — |
| `request_status` | `TEXT` | — | YES | `'PENDING'` |
| `rejection_reason` | `TEXT` | — | YES | — |
| `submitted_at` | `TIMESTAMPTZ` | — | YES | `NOW()` |
| `verified_at` | `TIMESTAMPTZ` | — | YES | — |
| `verified_by` | `TEXT` | — | YES | — |

### 3.10 `public.reward_stamp_history`
- **Purpose:** Audit trail of stamp awards, reward unlocks, and redemptions.

| Column | Data Type | Key / Constraints | Nullable | Default |
|---|---|---|---|---|
| `id` | `UUID` | `PRIMARY KEY` | NO | `gen_random_uuid()` |
| `customer_phone` | `TEXT` | `NOT NULL` | NO | — |
| `reward_id` | `UUID` | `FK -> public.rewards(id) ON DELETE SET NULL` | YES | — |
| `order_id` | `TEXT` | No FK (text reference) | YES | — |
| `request_id` | `UUID` | `FK -> public.reward_verification_requests(id) ON DELETE SET NULL` | YES | — |
| `visit_number` | `INT` | `NOT NULL` | NO | — |
| `stamp_number` | `INT` | `NOT NULL` | NO | — |
| `cycle_number` | `INT` | `NOT NULL` | NO | `1` |
| `action` | `TEXT` | `NOT NULL` | NO | `'STAMP_AWARDED'` |
| `approved_by` | `TEXT` | — | YES | — |
| `created_at` | `TIMESTAMPTZ` | — | YES | `NOW()` |

### 3.11 `public.reward_redemptions`
- **Purpose:** Records completed reward redemptions per customer and cycle.

| Column | Data Type | Key / Constraints | Nullable | Default |
|---|---|---|---|---|
| `id` | `UUID` | `PRIMARY KEY` | NO | `gen_random_uuid()` |
| `customer_phone` | `TEXT` | `NOT NULL` | NO | — |
| `reward_id` | `UUID` | `FK -> public.rewards(id) ON DELETE SET NULL` | YES | — |
| `cycle_number` | `INT` | `NOT NULL` | NO | `1` |
| `redeemed_at` | `TIMESTAMPTZ` | — | YES | `NOW()` |
| `redeemed_by` | `TEXT` | — | YES | — |

---

## 4. Relationship Analysis & Entity-Relationship Diagram

- **One-to-Many:**
  - `categories (1) -> menu_items (N)` (`ON DELETE CASCADE`)
  - `orders (1) -> order_items (N)` (`ON DELETE CASCADE`)
  - `menu_items (1) -> order_items (N)` (`ON DELETE SET NULL`)
  - `rewards (1) -> reward_activities (N)` (`ON DELETE CASCADE`)
  - `rewards (1) -> customer_rewards (N)` (`ON DELETE SET NULL`)
  - `rewards (1) -> reward_verification_requests (N)` (`ON DELETE SET NULL`)
  - `rewards (1) -> reward_stamp_history (N)` (`ON DELETE SET NULL`)
  - `rewards (1) -> reward_redemptions (N)` (`ON DELETE SET NULL`)
  - `reward_verification_requests (1) -> reward_stamp_history (N)` (`ON DELETE SET NULL`)
- **Logical (Unenforced) Links:**
  - `orders.table_number` <-> `tables.table_number` (no FK).
  - `reward_verification_requests.order_id` & `reward_stamp_history.order_id` <-> `orders.order_number` (no FK).
  - `orders.customer_phone` <-> `customer_rewards.customer_phone` (no shared `customers` table).

```mermaid
erDiagram
    categories ||--o{ menu_items : "has items"
    orders ||--o{ order_items : "contains"
    menu_items ||--o{ order_items : "referenced by"
    rewards ||--o{ reward_activities : "defines steps"
    rewards ||--o{ customer_rewards : "tracks progress"
    rewards ||--o{ reward_verification_requests : "receives claims"
    rewards ||--o{ reward_stamp_history : "logs stamps"
    rewards ||--o{ reward_redemptions : "logs redemptions"
    reward_verification_requests ||--o{ reward_stamp_history : "verified into"

    categories {
        uuid id PK
        text name UK
        text icon
        int display_order
        timestamptz created_at
    }
    menu_items {
        uuid id PK
        uuid category_id FK
        text name
        text description
        decimal price
        text image_url
        boolean is_veg
        boolean is_available
        timestamptz created_at
    }
    tables {
        uuid id PK
        int table_number UK
        text status
        timestamptz created_at
    }
    orders {
        uuid id PK
        text order_number UK
        int table_number
        text customer_name
        text customer_phone
        decimal total_amount
        text status
        timestamptz created_at
    }
    order_items {
        uuid id PK
        uuid order_id FK
        uuid menu_item_id FK
        text item_name
        decimal unit_price
        int quantity
        decimal subtotal
    }
    rewards {
        uuid id PK
        text name
        text description
        int required_visits
        timestamptz expiry_date
        boolean is_active
    }
    reward_activities {
        uuid id PK
        uuid reward_id FK
        int visit_number
        text activity_type
        text title
        text external_url
        boolean is_active
    }
    customer_rewards {
        uuid id PK
        text customer_phone UK
        text customer_name
        uuid reward_id FK
        int current_visit_count
        int current_stamp_count
        int cycle_number
        text status
    }
    reward_verification_requests {
        uuid id PK
        text customer_phone
        text customer_name
        uuid reward_id FK
        text order_id
        int visit_number
        int cycle_number
        text activity_type
        text request_status
        text rejection_reason
        timestamptz submitted_at
        timestamptz verified_at
    }
    reward_stamp_history {
        uuid id PK
        text customer_phone
        uuid reward_id FK
        text order_id
        uuid request_id FK
        int visit_number
        int stamp_number
        int cycle_number
        text action
        timestamptz created_at
    }
    reward_redemptions {
        uuid id PK
        text customer_phone
        uuid reward_id FK
        int cycle_number
        timestamptz redeemed_at
    }
```

---

## 5. Database Quality & Supabase-Specific Audit

### 5.1 Missing Indexes (Performance Risk)
Only Primary Key and `UNIQUE` constraint indexes exist (`categories.name`, `tables.table_number`, `orders.order_number`, `reward_activities(reward_id, visit_number)`, `customer_rewards.customer_phone`). **There are zero explicit `CREATE INDEX` statements** in `schema.sql`:
- Missing index on `orders(created_at)` (queried by `fetchOrders`, `salesReportService` date range).
- Missing index on `orders(customer_phone)` (queried every 4s by `fetchCustomerOrders`, plus `.ilike.%phone%` forces a sequential scan).
- Missing index on `orders(table_number, status)` (queried in `updateOrderStatus` & `deleteOrder`).
- Missing index on `order_items(order_id)` (queried via `.in("order_id", ...)`).
- Missing index on `menu_items(category_id)`.
- Missing indexes on `reward_verification_requests(customer_phone)`, `(request_status)`, and `(submitted_at)`.
- Missing index on `reward_stamp_history(customer_phone)`.

### 5.2 Missing Constraints & Integrity Risks
- **No `CHECK` Constraints:** `menu_items.price > 0`, `order_items.quantity > 0`, `orders.total_amount >= 0`, `orders.status IN (...)`, `tables.status IN (...)`, `reward_verification_requests.request_status IN (...)`, `customer_rewards.status IN (...)` are not enforced in PostgreSQL.
- **Dangerous `ON DELETE CASCADE` on `menu_items.category_id` (`schema.sql:19`):** Deleting a category at the DB level cascades and deletes all its `menu_items`. `menuService.ts:195-225` prevents this in app logic, but direct SQL/PostgREST calls could wipe menu items.
- **Destructive Seed Block in `schema.sql:258-260`:** `DELETE FROM public.order_items; DELETE FROM public.menu_items; DELETE FROM public.categories;` is included in `schema.sql`. Re-running `schema.sql` on a populated database wipes all historical `order_items` and resets menu UUIDs! (`update_menu_and_categories.sql` was created later to be non-destructive.)
- **Schema Drift Between `schema.sql` and `menuData.ts`:** `schema.sql` seeds 14 categories (`Burger` singular, `Brownie Burst with Icecream`), whereas `menuData.ts` has 17 categories (`Burgers` plural, `Brownie Burst with Ice Cream`) and `update_menu_and_categories.sql` adds the remaining 3 categories + 13 items.
- **No Database Functions, Triggers, Storage Buckets, or Realtime Publications:** None are defined in `schema.sql` or used by `src/`.

### 5.3 Supabase RLS & Permissions Audit
- **RLS Enabled:** Yes, `ALTER TABLE ... ENABLE ROW LEVEL SECURITY` on all 11 tables (`schema.sql:139-149`).
- **Policies:** 40+ policies (`schema.sql:199-249`) grant `FOR SELECT USING (true)`, `FOR INSERT WITH CHECK (true)`, `FOR UPDATE USING (true) WITH CHECK (true)`, and `FOR DELETE USING (true)` to `public` (both `anon` and `authenticated` roles).
- **Effective Security:** **Zero protection.** Any unauthenticated client using the `anon` key has unrestricted CRUD access to every table.
