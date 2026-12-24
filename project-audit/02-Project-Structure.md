# 02 — Project Structure & File Inventory

## 1. Workspace Root Identification

- **Repository / Workspace Root:** `c:\Users\visha\Downloads\suto-cafe-phase1-source\frontend`
- **Parent Folder (`c:\Users\visha\Downloads\suto-cafe-phase1-source`):** Contains only `frontend/`. There is no separate `backend/` directory.
- **Total Inspected Project Files:** 51 tracked/source/config/asset files (excluding `node_modules/`, `.git/`, and `dist/`).

---

## 2. Complete Project Directory Tree

```text
frontend/
├── .env.example                                  # Env template (contains real-looking Supabase URL/anon key)
├── .env.local                                    # Local env overrides (gitignored; keys verified present)
├── .gitignore                                    # Ignores node_modules, dist, .env*, *.log
├── index.html                                    # Vite HTML shell; loads Google Fonts (Oswald, Inter)
├── package.json                                  # NPM manifest (suto-cafe-frontend v0.1.0)
├── package-lock.json                             # Exact dependency lockfile (143 KB)
├── postcss.config.js                             # PostCSS config (tailwindcss + autoprefixer)
├── README.md                                     # Outdated Phase-1-only documentation
├── SUTO_CAFE_FULL_TEST_PLAN.md                   # Manual QA master test matrix & bug log (341 lines)
├── tailwind.config.js                            # Tailwind theme (navy, paper, gold, blueink, veg)
├── tsconfig.app.json                             # Strict TS config for src/
├── tsconfig.app.tsbuildinfo                      # Incremental TS build cache
├── tsconfig.json                                 # Root TS project references
├── tsconfig.node.json                            # TS config for vite.config.ts
├── tsconfig.node.tsbuildinfo                     # Incremental TS build cache
├── vercel.json                                   # Vercel SPA rewrite rule (/* -> /index.html)
├── vite.config.ts                                # Vite config (@vitejs/plugin-react)
├── Audio/
│   └── alarm_classic.mp3                         # Duplicate audio file (not served by Vite)
├── public/
│   ├── _redirects                                # Netlify SPA fallback rewrite
│   └── Audio/
│       └── alarm_classic.mp3                     # Public static fallback audio for new-order alarm
├── supabase/
│   ├── schema.sql                                # Full 11-table PostgreSQL DDL, RLS policies & seed data
│   └── update_menu_and_categories.sql            # Non-destructive menu/category migration script
├── dist/                                         # Pre-built production bundle output (gitignored)
└── src/
    ├── App.tsx                                   # Root router & auth/table view switcher
    ├── index.css                                 # Tailwind directives, .app-shell, @media print QR styles
    ├── main.tsx                                  # React 18 StrictMode root mount
    ├── vite-env.d.ts                             # Vite env typing (ImportMetaEnv)
    ├── {components,customer,admin,hooks,services,types,data,layouts,pages,utils}/  # Empty accidental dir
    ├── assets/
    │   └── alarm_classic.mp3                     # Bundled audio asset imported by AdminDashboardPage
    ├── components/
    │   ├── CartBar.tsx                           # Floating bottom cart summary bar
    │   ├── CartDrawer.tsx                        # Slide-up cart editor drawer
    │   ├── CategoryNav.tsx                       # Sticky horizontal category pill bar
    │   ├── CustomerInfoForm.tsx                  # Checkout customer name & 10-digit phone modal
    │   ├── FoodCard.tsx                          # Individual menu item card with veg badge & qty stepper
    │   ├── Header.tsx                            # Customer sticky header with cafe name & table badge
    │   ├── InvalidTable.tsx                      # Invalid/missing table screen with 1-10 table picker
    │   ├── OrderConfirmation.tsx                 # Post-order success receipt & WhatsApp fallback link
    │   ├── OrderReviewModal.tsx                  # Pre-submit order review & WhatsApp dispatch modal
    │   ├── TableQRCard.tsx                       # Printable/downloadable QR card (SVG + hidden Canvas)
    │   ├── admin/
    │   │   ├── CategoryEditorModal.tsx           # Add/edit/delete menu category modal
    │   │   ├── MenuItemEditorModal.tsx           # Add/edit/delete menu item modal
    │   │   ├── NewOrderModal.tsx                 # Live incoming order popup modal (with alarm loop)
    │   │   ├── NotificationPanel.tsx             # Slide-over notification drawer (orders + rewards)
    │   │   ├── OrderDetailsModal.tsx             # Order inspection & status progression modal
    │   │   ├── RewardsAdminTab.tsx               # Rewards verification, campaign config & customer CRUD
    │   │   └── SalesReportTab.tsx                # Date-filtered sales analytics & Excel/PDF export UI
    │   └── customer/
    │       ├── CustomerBottomNav.tsx             # Fixed 4-tab customer bottom navigation bar
    │       └── CustomerReadyModal.tsx            # Popup alert when an active order becomes "Ready"
    ├── customer/
    │   ├── AccountPage.tsx                       # Customer profile & active table session summary
    │   ├── MenuPage.tsx                          # Main customer shell (Menu, checkout, 4s order polling)
    │   ├── OrdersPage.tsx                        # Active order 5-stage tracker & past order history
    │   └── RewardsPage.tsx                       # 5-stamp loyalty card, activities & claim submission
    ├── data/
    │   ├── cafeConfig.ts                         # Branding, currency, table count (10), WhatsApp fallback
    │   └── menuData.ts                           # Static fallback menu (17 categories, 75 items)
    ├── hooks/
    │   ├── useCart.ts                            # Table-scoped cart state persisted in sessionStorage
    │   ├── useMenuData.ts                        # Async menu/category loader with local fallback
    │   └── useTable.ts                           # URL ?table= parser, validator (1..10) & demo setter
    ├── pages/
    │   └── admin/
    │       ├── AdminDashboardPage.tsx            # Master admin SPA (7 tabs, polling, alarms, midnight reset)
    │       ├── AdminLoginPage.tsx                # Admin email/password login form
    │       └── QRCodesPage.tsx                   # Printable 10-table QR manager
    ├── services/
    │   ├── authService.ts                        # Admin auth (Supabase Auth + hardcoded demo fallback)
    │   ├── menuService.ts                        # Categories & menu items CRUD (Supabase + localStorage)
    │   ├── orderService.ts                       # Orders CRUD, customer polling & table status sync
    │   ├── rewardService.ts                      # Rewards campaign, claims, approvals, redemptions CRUD
    │   ├── salesReportService.ts                 # Sales aggregation, ExcelJS (.xlsx) & jsPDF (.pdf) export
    │   └── supabaseClient.ts                     # Supabase client singleton & configuration check
    ├── types/
    │   ├── index.ts                              # Core domain interfaces (Menu, Cart, Order, SalesReport)
    │   └── rewards.ts                            # Rewards domain interfaces & status union types
    └── utils/
        ├── customerUtils.ts                      # localStorage customer profile get/save
        ├── dateUtils.ts                          # Local YYYY-MM-DD formatting & order date extraction
        └── orderUtils.ts                         # Phone/name validation, Order ID gen & WhatsApp formatting
```

---

## 3. Classification of Project Files

### A. Core Application Files
| File | Purpose & Responsibility | Main Exports / Functions | Dependencies | Connections | Importance |
|---|---|---|---|---|---|
| `src/main.tsx` | Application bootstrap & React root mount | `ReactDOM.createRoot` | `react`, `react-dom/client`, `App`, `index.css` | Entry point referenced by `index.html` | Critical |
| `src/App.tsx` | Client-side route dispatcher (`/` `/admin` `/qr` `/menu` `?table=`) & auth gate | `App` | `useTable`, `isAuthenticated`, `MenuPage`, `InvalidTable`, `AdminLoginPage`, `AdminDashboardPage`, `QRCodesPage` | Top-level orchestrator for all views | Critical |
| `src/types/index.ts` | Shared TypeScript types for Menu, Cart, Orders, Sales Reports | `Category`, `MenuItem`, `CartState`, `CartLine`, `CustomerInfo`, `OrderStatus`, `OrderDetails`, `CheckoutStep`, `DateFilterOptions`, `SalesReportSummary`, `SalesReportRow` | `./rewards` | Imported across all layers | High |
| `src/types/rewards.ts` | TypeScript interfaces for the loyalty rewards domain | `RewardActivityType`, `RewardRequestStatus`, `RewardStatus`, `RewardCampaign`, `RewardActivity`, `CustomerRewardState`, `RewardVerificationRequest`, `RewardStampHistory`, `RewardRedemption` | None | Imported by `rewardService.ts`, `RewardsPage.tsx`, `RewardsAdminTab.tsx` | High |
| `src/data/cafeConfig.ts` | Central non-secret cafe configuration | `cafeConfig` | `import.meta.env.VITE_WHATSAPP_NUMBER` | Used by UI, `useTable`, `orderUtils`, `salesReportService` | High |
| `src/data/menuData.ts` | Static seed/fallback menu (17 categories, 75 items) | `CATEGORIES`, `MENU_ITEMS` | `../types` | Fallback for `useMenuData`, `useCart`, `menuService` | High |

### B. Business Logic Files (Services, Hooks, Utilities)
| File | Purpose & Responsibility | Main Exports | Dependencies | Connections | Importance |
|---|---|---|---|---|---|
| `src/services/supabaseClient.ts` | Initializes Supabase JS client singleton | `supabase`, `isSupabaseConfigured` | `@supabase/supabase-js` | Used by all service modules | Critical |
| `src/services/authService.ts` | Admin authentication & session persistence | `getAdminUser`, `isAuthenticated`, `loginAdmin`, `logoutAdmin` | `supabaseClient` | Used by `App`, `AdminLoginPage`, `AdminDashboardPage` | Critical |
| `src/services/menuService.ts` | Category & menu item CRUD + validation + localStorage cache | `fetchCategories`, `saveCategory`, `deleteCategory`, `fetchMenuItems`, `saveMenuItem`, `deleteMenuItem` | `supabaseClient`, `menuData` | Used by `useMenuData`, `AdminDashboardPage` | High |
| `src/services/orderService.ts` | Order creation, duplicate retry, fetching, status updates, table sync, deletion | `saveOrder`, `fetchOrders`, `fetchCustomerOrders`, `updateOrderStatus`, `deleteOrder`, `clearAllOrders` | `supabaseClient`, `types` | Used by `MenuPage`, `RewardsPage`, `AdminDashboardPage`, `salesReportService` | Critical |
| `src/services/rewardService.ts` | Full loyalty campaign, claims, approvals, rejections, redemptions & CRUD | `normalizePhone`, `fetchActiveRewardCampaign`, `saveRewardCampaign`, `fetchCustomerRewardProfile`, `submitRewardVerificationRequest`, `fetchAllRewardRequests`, `approveRewardRequest`, `rejectRewardRequest`, `redeemReward`, `fetchAllCustomerProfiles`, `saveCustomerRewardProfile`, `deleteCustomerRewardProfile`, `deleteStampHistoryItem`, `updateRewardRequest`, `deleteRewardRequest`, `saveRewardActivity`, `deleteRewardActivity`, `clearRewardRequestsByDate` | `supabaseClient`, `types` | Used by `RewardsPage`, `RewardsAdminTab`, `AdminDashboardPage` | High |
| `src/services/salesReportService.ts` | Date-bounded sales aggregation + ExcelJS/jsPDF generators | `formatOrderItemsString`, `fetchSalesReportData`, `formatCurrency`, `formatPdfCurrency`, `exportToExcel`, `exportToPDF` | `exceljs`, `jspdf`, `jspdf-autotable`, `supabaseClient`, `orderService`, `dateUtils`, `cafeConfig` | Used by `SalesReportTab` | High |
| `src/hooks/useTable.ts` | Parses/validates `?table=1..10` from URL & listens to `popstate` | `useTable` | `cafeConfig` | Used by `App.tsx` | High |
| `src/hooks/useMenuData.ts` | Fetches categories & items on mount with static initial state | `useMenuData` | `menuService`, `menuData` | Used by `MenuPage.tsx` | High |
| `src/hooks/useCart.ts` | Table-scoped cart state in `sessionStorage` + totals math | `useCart` | `menuData`, `types` | Used by `MenuPage.tsx` | High |
| `src/utils/customerUtils.ts` | Customer profile persistence in `localStorage` | `getLocalCustomerProfile`, `saveLocalCustomerProfile` | `types` | Used by `MenuPage`, `CustomerInfoForm` | Medium |
| `src/utils/dateUtils.ts` | Local date string helpers & order date extraction | `getTodayDateString`, `getYesterdayDateString`, `getOrderDateString`, `formatFriendlyDate`, `formatOrderDateTime` | `types` | Used by `AdminDashboardPage`, `RewardsPage`, `RewardsAdminTab`, `SalesReportTab`, `salesReportService` | High |
| `src/utils/orderUtils.ts` | Input validators, Order ID generator, WhatsApp text & `wa.me` URL builder | `isValidIndianPhone`, `isValidCustomerName`, `generateOrderId`, `formatWhatsAppOrderMessage`, `getWhatsAppUrl` | `cafeConfig`, `types` | Used by `MenuPage`, `CustomerInfoForm`, `OrderConfirmation` | High |

### C. UI Files (Customer & Admin Pages/Components)
- **Customer Pages:** `src/customer/MenuPage.tsx`, `src/customer/OrdersPage.tsx`, `src/customer/RewardsPage.tsx`, `src/customer/AccountPage.tsx`
- **Customer Components:** `src/components/Header.tsx`, `src/components/CategoryNav.tsx`, `src/components/FoodCard.tsx`, `src/components/CartBar.tsx`, `src/components/CartDrawer.tsx`, `src/components/CustomerInfoForm.tsx`, `src/components/OrderReviewModal.tsx`, `src/components/OrderConfirmation.tsx`, `src/components/InvalidTable.tsx`, `src/components/customer/CustomerBottomNav.tsx`, `src/components/customer/CustomerReadyModal.tsx`
- **Admin Pages:** `src/pages/admin/AdminLoginPage.tsx`, `src/pages/admin/AdminDashboardPage.tsx`, `src/pages/admin/QRCodesPage.tsx`
- **Admin & QR Components:** `src/components/TableQRCard.tsx`, `src/components/admin/CategoryEditorModal.tsx`, `src/components/admin/MenuItemEditorModal.tsx`, `src/components/admin/NewOrderModal.tsx`, `src/components/admin/NotificationPanel.tsx`, `src/components/admin/OrderDetailsModal.tsx`, `src/components/admin/RewardsAdminTab.tsx`, `src/components/admin/SalesReportTab.tsx`
- **Styles:** `src/index.css`

### D. Configuration Files
- `package.json`, `package-lock.json`, `vite.config.ts`, `tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json`, `tailwind.config.js`, `postcss.config.js`, `vercel.json`, `public/_redirects`, `index.html`, `.env.example`, `.env.local`, `.gitignore`, `src/vite-env.d.ts`

### E. Database Files
- `supabase/schema.sql` — 11-table PostgreSQL DDL, RLS enablement, permissive policies, and seed data (10 tables, 14 categories, 62 menu items, 1 default reward campaign, 4 reward activities).
- `supabase/update_menu_and_categories.sql` — Non-destructive migration adding 3 categories (`Smoothie`, `Wrap & Rolls`, `Momos (Half)`), 13 menu items, and updating 3 tea prices from ₹20 to ₹25.

### F. Testing & Documentation Files
- `SUTO_CAFE_FULL_TEST_PLAN.md` — Manual QA test suite & bug log (341 lines). No automated test scripts (`*.test.*`, `*.spec.*`) exist in the repository.
- `README.md` — Stale Phase-1 documentation.

### G. Supporting & Asset Files
- `src/assets/alarm_classic.mp3` (76.90 KB; imported by `AdminDashboardPage.tsx` and bundled by Vite).
- `public/Audio/alarm_classic.mp3` (76.90 KB; fallback URL `/Audio/alarm_classic.mp3` in `AdminDashboardPage.tsx:124`).

### H. Unused, Duplicate, or Potentially Redundant Files
| Artifact | Reason Flagged | Evidence |
|---|---|---|
| `src\{components,customer,admin,hooks,services,types,data,layouts,pages,utils}` | Empty literal directory created by unexpanded brace syntax in Windows CMD/PowerShell | Verified empty via `Get-ChildItem -LiteralPath ...` |
| `Audio/alarm_classic.mp3` | Unreferenced top-level copy of the MP3 file; Vite neither imports nor serves files from root `Audio/` | Identical SHA-256 (`B23DB94A...`) to `public/Audio/alarm_classic.mp3` and `src/assets/alarm_classic.mp3` |
| `public/Audio/alarm_classic.mp3` | Redundant runtime fallback when `src/assets/alarm_classic.mp3` is already bundled via ES import | `AdminDashboardPage.tsx:16,124` (`alarmSound \|\| "/Audio/alarm_classic.mp3"`) |
| `tsconfig.app.tsbuildinfo`, `tsconfig.node.tsbuildinfo` | Incremental TypeScript build cache files untracked/not in `.gitignore` | Present in root directory |
| `README.md` | Outdated documentation claiming Phases 2–5 are "Not yet built" | `README.md:15-19` contradicts implemented codebase |
