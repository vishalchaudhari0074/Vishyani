# 13 — Architecture Diagrams

All 9 diagrams below reflect the **actual implemented code** in `src/` and `supabase/schema.sql`.

---

## 1. Overall System Architecture

```mermaid
flowchart TB
    subgraph Client["Browser Runtime (React 18 + TypeScript + Vite SPA)"]
        Router["App.tsx Custom URL Router"]
        CustomerUI["Customer Modules (MenuPage, OrdersPage, RewardsPage, AccountPage)"]
        AdminUI["Admin Modules (AdminDashboardPage, QRCodesPage, RewardsAdminTab, SalesReportTab)"]
        Services["Client Service Layer (auth, menu, order, reward, salesReport)"]
        Storage["Web Storage (sessionStorage + localStorage)"]
        Export["Client Export Engines (ExcelJS, jsPDF, qrcode.react)"]
        Audio["HTML5 Audio (alarm_classic.mp3)"]
    end

    subgraph Supabase["Supabase BaaS"]
        Auth["Supabase Auth (GoTrue)"]
        PostgREST["Supabase PostgREST API"]
        PG[("PostgreSQL 11 Tables (public schema)")]
    end

    subgraph External["External Services"]
        WA["WhatsApp Click-to-Chat (wa.me)"]
        Social["Google Review & Instagram"]
        Fonts["Google Fonts CDN"]
    end

    Router --> CustomerUI
    Router --> AdminUI
    CustomerUI --> Services
    AdminUI --> Services
    AdminUI --> Export
    AdminUI --> Audio
    Services <--> Storage
    Services <-->|"HTTPS + anon key"| Auth
    Services <-->|"4s Polling & CRUD (HTTPS)"| PostgREST
    PostgREST <--> PG
    CustomerUI -->|"window.open"| WA
    CustomerUI -->|"window.open"| Social
    Client --> Fonts
```

---

## 2. Frontend Component Architecture

```mermaid
flowchart TD
    Main["main.tsx"] --> App["App.tsx"]
    App -->|"view=menu & table=1..10"| MenuPage["MenuPage.tsx"]
    App -->|"view=menu & invalid /menu or ?table="| InvalidTable["InvalidTable.tsx"]
    App -->|"!authed"| AdminLogin["AdminLoginPage.tsx"]
    App -->|"authed & view=admin or /"| AdminDash["AdminDashboardPage.tsx"]
    App -->|"authed & view=qr"| QRCodes["QRCodesPage.tsx"]

    MenuPage --> Header["Header.tsx"]
    MenuPage --> CatNav["CategoryNav.tsx"]
    MenuPage --> FoodCard["FoodCard.tsx"]
    MenuPage --> CartBar["CartBar.tsx"]
    MenuPage --> CartDrawer["CartDrawer.tsx"]
    MenuPage --> CustForm["CustomerInfoForm.tsx"]
    MenuPage --> ReviewModal["OrderReviewModal.tsx"]
    MenuPage --> Confirm["OrderConfirmation.tsx"]
    MenuPage --> OrdersPage["OrdersPage.tsx"]
    MenuPage --> RewardsPage["RewardsPage.tsx"]
    MenuPage --> AccountPage["AccountPage.tsx"]
    MenuPage --> ReadyModal["CustomerReadyModal.tsx"]
    MenuPage --> BottomNav["CustomerBottomNav.tsx"]

    AdminDash --> NotifPanel["NotificationPanel.tsx"]
    AdminDash --> NewOrdModal["NewOrderModal.tsx"]
    AdminDash --> OrdDetModal["OrderDetailsModal.tsx"]
    AdminDash --> MenuModal["MenuItemEditorModal.tsx"]
    AdminDash --> CatModal["CategoryEditorModal.tsx"]
    AdminDash --> RewardsAdmin["RewardsAdminTab.tsx"]
    AdminDash --> SalesTab["SalesReportTab.tsx"]

    QRCodes --> TableQRCard["TableQRCard.tsx"]
```

---

## 3. Backend (BaaS + Client Service Layer) Architecture

```mermaid
flowchart LR
    subgraph BrowserServices["Browser Service Modules (No Custom Server)"]
        SC["supabaseClient.ts"]
        AS["authService.ts"]
        MS["menuService.ts"]
        OS["orderService.ts"]
        RS["rewardService.ts"]
        SRS["salesReportService.ts"]
    end

    subgraph Fallbacks["Browser Persistence"]
        SS["sessionStorage (admin session, cart)"]
        LS["localStorage (menu, orders, rewards, notifs)"]
    end

    subgraph SupabaseCloud["Supabase Managed Cloud"]
        GoTrue["GoTrue Auth"]
        REST["PostgREST (/rest/v1/*)"]
        DB[("PostgreSQL (public.*)")]
    end

    AS --> SC
    MS --> SC
    OS --> SC
    RS --> SC
    SRS --> SC
    SRS --> OS

    AS <--> SS
    MS <--> LS
    OS <--> LS
    RS <--> LS

    SC --> GoTrue
    SC --> REST
    REST --> DB
```

---

## 4. Database ER Diagram

```mermaid
erDiagram
    categories ||--o{ menu_items : "contains"
    orders ||--o{ order_items : "has lines"
    menu_items ||--o{ order_items : "linked to"
    rewards ||--o{ reward_activities : "has steps"
    rewards ||--o{ customer_rewards : "tracks"
    rewards ||--o{ reward_verification_requests : "claims"
    rewards ||--o{ reward_stamp_history : "history"
    rewards ||--o{ reward_redemptions : "redemptions"
    reward_verification_requests ||--o{ reward_stamp_history : "creates"

    categories {
        uuid id PK
        text name UK
        text icon
        int display_order
    }
    menu_items {
        uuid id PK
        uuid category_id FK
        text name
        decimal price
        boolean is_veg
        boolean is_available
    }
    tables {
        uuid id PK
        int table_number UK
        text status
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
    }
    customer_rewards {
        uuid id PK
        text customer_phone UK
        uuid reward_id FK
        int current_visit_count
        int current_stamp_count
        int cycle_number
        text status
    }
    reward_verification_requests {
        uuid id PK
        text customer_phone
        uuid reward_id FK
        text order_id
        int visit_number
        int cycle_number
        text request_status
    }
    reward_stamp_history {
        uuid id PK
        text customer_phone
        uuid reward_id FK
        uuid request_id FK
        int visit_number
        int stamp_number
        text action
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

## 5. API Request Lifecycle (Order Submission Example)

```mermaid
sequenceDiagram
    actor Customer
    participant UI as MenuPage / OrderReviewModal
    participant LS as localStorage
    participant OS as orderService.saveOrder
    participant PG as Supabase PostgREST
    participant WA as WhatsApp (wa.me)

    Customer->>UI: Click "Send Order on WhatsApp"
    UI->>UI: Guard isSubmittingRef + generateOrderId()
    UI->>OS: saveOrder(newOrder)
    OS->>LS: Save to suto_cafe_orders_history
    OS->>PG: POST /rest/v1/orders
    alt Duplicate order_number (23505)
        PG-->>OS: Error 23505
        OS->>PG: Retry POST /orders with -XXX suffix
        OS->>LS: Sync updated orderId
    end
    PG-->>OS: Return order UUID
    OS->>PG: POST /rest/v1/order_items
    OS->>PG: PATCH /rest/v1/tables (status="Occupied")
    OS-->>UI: return true
    UI->>WA: window.open("https://wa.me/...")
    UI->>Customer: Render OrderConfirmation & clear cart
```

---

## 6. Authentication Flow

```mermaid
flowchart TD
    Start["Visit /admin, /qr, or /"] --> CheckSS{"isAuthenticated()? (sessionStorage key exists)"}
    CheckSS -->|"Yes (No JWT check)"| RenderAdmin["Render AdminDashboardPage / QRCodesPage"]
    CheckSS -->|"No"| RenderLogin["Render AdminLoginPage"]
    RenderLogin --> Submit["Submit email + password"]
    Submit --> TrySupa{"isSupabaseConfigured?"}
    TrySupa -->|"Yes"| GoTrue["supabase.auth.signInWithPassword()"]
    GoTrue -->|"Success"| SetSS["Write suto_cafe_admin_session to sessionStorage"]
    GoTrue -->|"Error / Exception"| FallbackCheck{"email=='admin@sutocafe.com' & pass==fallback OR pass==fallback?"}
    TrySupa -->|"No"| FallbackCheck
    FallbackCheck -->|"Match"| SetSS
    FallbackCheck -->|"Mismatch"| Err["Show 'Invalid email or password.'"]
    SetSS --> RenderAdmin
```

---

## 7. Customer Ordering & Tracking Workflow

```mermaid
flowchart LR
    Scan["Scan QR (/menu?table=N)"] --> Valid{"1 <= N <= 10?"}
    Valid -->|"No"| Inv["InvalidTable (1-10 Picker)"]
    Valid -->|"Yes"| Browse["Browse Menu & Add to Cart (useCart)"]
    Browse --> Drawer["Open CartDrawer"]
    Drawer --> CustInfo["Enter Name & 10-Digit Phone (CustomerInfoForm)"]
    CustInfo --> Review["OrderReviewModal"]
    Review --> Submit["saveOrder() + Open WhatsApp"]
    Submit --> Confirm["OrderConfirmation"]
    Confirm --> Track["OrdersPage (4s Polling)"]
    Track -->|"status == Ready"| ReadyPopup["CustomerReadyModal Pickup Alert"]
```

---

## 8. Admin Order Management Workflow

```mermaid
flowchart TD
    Poll["4s Poll: loadAllData()"] --> Fetch["fetchOrders() + fetchAllRewardRequests()"]
    Fetch --> Diff["Diff against previousOrdersRef (Today only)"]
    Diff -->|"New Order"| QueueModal["Queue NewOrderModal + Start MP3 Alarm Loop"]
    Diff -->|"Status Change / Reward Req"| Notif["Add to NotificationPanel + localStorage"]
    QueueModal -->|"Accept"| StatusAcc["updateOrderStatus('Accepted')"]
    QueueModal -->|"Cancel"| StatusCan["updateOrderStatus('Cancelled')"]
    StatusAcc --> Details["OrderDetailsModal: Preparing -> Ready -> Completed"]
    Details --> SyncTbl["Recompute tables.status (Occupied vs Available)"]
```

---

## 9. Frontend-Backend-Database Dependency Diagram

```mermaid
flowchart LR
    MenuPage["MenuPage.tsx"] --> useMenuData["useMenuData.ts"] --> menuService["menuService.ts"] --> DB_Menu[("categories, menu_items")]
    MenuPage --> orderService["orderService.ts"] --> DB_Ord[("orders, order_items, tables")]
    RewardsPage["RewardsPage.tsx"] --> rewardService["rewardService.ts"] --> DB_Rew[("rewards, reward_activities, customer_rewards, reward_verification_requests, reward_stamp_history, reward_redemptions")]
    AdminDash["AdminDashboardPage.tsx"] --> menuService
    AdminDash --> orderService
    AdminDash --> rewardService
    AdminDash --> authService["authService.ts"] --> GoTrue[("Supabase Auth")]
    SalesTab["SalesReportTab.tsx"] --> salesSvc["salesReportService.ts"] --> DB_Ord
    RewardsAdmin["RewardsAdminTab.tsx"] --> rewardService
```
