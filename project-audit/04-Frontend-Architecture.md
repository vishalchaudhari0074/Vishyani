# 04 — Frontend Architecture Deep Analysis

## 1. Application Entry Point & Initialization

1. `index.html` mounts `<div id="root">` and loads `/src/main.tsx` plus Google Fonts (`Oswald`, `Inter`).
2. `src/main.tsx` wraps `<App />` in `<React.StrictMode>` and imports `src/index.css` (Tailwind base/components/utilities, `.app-shell` 480px mobile column, and `@media print` rules for QR cards).
3. `src/App.tsx` initializes:
   - `useTable()` (`src/hooks/useTable.ts`) to parse `?table=` (`1` through `cafeConfig.totalTables` = `10`).
   - `view` state (`"menu" | "qr" | "admin"`) derived from `window.location.pathname` (`/qr`, `/admin`) or `window.location.search` (`page=qr`, `page=admin`).
   - `authed` state initialized synchronously from `isAuthenticated()` (`sessionStorage.getItem("suto_cafe_admin_session") !== null`).
   - A `popstate` listener to sync `view` on browser back/forward navigation.

---

## 2. Routing Structure & Page Hierarchy

The application uses **custom URL inspection + React conditional rendering** rather than a routing library:

| URL Pattern | `view` State | `table` State | Rendered Component | Notes |
|---|---|---|---|---|
| `/qr` or `?page=qr` | `"qr"` | Ignored | `AdminLoginPage` (if `!authed`) or `QRCodesPage` | Admin-gated QR print/download manager |
| `/admin` or `?page=admin` | `"admin"` | Ignored | `AdminLoginPage` (if `!authed`) or `AdminDashboardPage` | Admin portal |
| `/?table=1..10` or `/menu?table=1..10` | `"menu"` | `1..10` | `MenuPage` | Main customer QR ordering shell |
| `/menu` (no table) or `/?table=0/99/abc` | `"menu"` | `null` | `InvalidTable` inside `.app-shell` | Shows 1–10 demo table buttons & Staff Portal link |
| `/` (root, no `?table=` param) | `"menu"` | `null` | `AdminLoginPage` (if `!authed`) or `AdminDashboardPage` | `App.tsx:85-98` routes bare `/` directly to Admin |

> [!NOTE]
> **Documentation Discrepancy:** `SUTO_CAFE_FULL_TEST_PLAN.md` (BUG-001) claims opening `/` without `?table=` renders `InvalidTable`. However, `src/App.tsx:69-98` explicitly checks `if (hasTableParam || isMenuPath)` for `InvalidTable`, and intentionally falls through to `AdminLoginPage` / `AdminDashboardPage` at root `/`.

---

## 3. Complete Frontend Component Inventory

### A. Customer Pages (`src/customer/`)

| Component | File | Purpose | Key Props | Key State | Core Functions / Effects | Dependencies |
|---|---|---|---|---|---|---|
| `MenuPage` | `src/customer/MenuPage.tsx` | Primary customer container hosting Menu, Orders, Account, Rewards tabs, checkout flow & polling | `table: number` | `activeTab`, `activeCategoryId`, `checkoutStep`, `customerInfo`, `completedOrder`, `customerOrders`, `ordersLoading`, `popupReadyOrder`, `notifiedOrderIds`, `isSubmitting` | `scrollToCategory`, scroll-spy `useEffect`, 4s `loadCustomerOrders` polling, `handleSendWhatsAppOrder`, `handleNewOrder` | `useMenuData`, `useCart`, `orderService`, `orderUtils`, `customerUtils`, all customer subcomponents |
| `OrdersPage` | `src/customer/OrdersPage.tsx` | Displays active orders with 5-stage progress bar & completed/cancelled order history | `orders`, `tableNumber`, `loading`, `onGoToMenu`, `onRefresh` | None (presentational) | `getStageIndex(status)` | `cafeConfig`, `types` |
| `RewardsPage` | `src/customer/RewardsPage.tsx` | Digital 5-stamp loyalty card, visit tasks, phone registration, claim submission & history | `customerInfo`, `tableNumber`, `onGoToMenu`, `onGoToOrders`, `onSaveCustomerInfo` | `campaign`, `activities`, `rewardProfile`, `activeRequest`, `stampHistory`, `allRequests`, `loading`, `cycleBanner`, `todayDateStr`, `phoneInput`, `nameInput`, `isSubmittingClaim`, `claimFeedback` | 4s `loadData` polling, 5s midnight rollover check, `handleSavePhoneProfile`, `handleOpenSocialLink`, `handleSubmitClaim` | `rewardService`, `orderService`, `dateUtils` |
| `AccountPage` | `src/customer/AccountPage.tsx` | Displays stored customer name, phone, table session & quick links | `customerInfo`, `tableNumber`, `onGoToMenu`, `onGoToOrders`, `onGoToRewards` | None | Pure render | `cafeConfig`, `types` |

### B. Customer & Shared UI Components (`src/components/`)

| Component | File | Purpose | Props | State | Depends On / Used By |
|---|---|---|---|---|---|
| `Header` | `src/components/Header.tsx` | Sticky navy header with brand name, tagline & gold table pill | `table: number` | None | Used by `MenuPage` |
| `CategoryNav` | `src/components/CategoryNav.tsx` | Sticky horizontal scrollable category pills; auto-centers active pill | `categories`, `activeCategoryId`, `onSelect` | `itemRefs` ref | Used by `MenuPage` |
| `FoodCard` | `src/components/FoodCard.tsx` | Menu item card with veg indicator, price, availability badge & `+`/`-` stepper | `item`, `icon`, `quantity`, `onAdd`, `onIncrement`, `onDecrement` | None | Used by `MenuPage` |
| `CartBar` | `src/components/CartBar.tsx` | Fixed bottom floating cart summary bar (hidden when `totalItems === 0`) | `totalItems`, `subtotal`, `onOpen`, `hasBottomNav` | None | Used by `MenuPage` |
| `CartDrawer` | `src/components/CartDrawer.tsx` | Bottom-sheet drawer listing cart lines, qty steppers & subtotal | `lines`, `subtotal`, `onIncrement`, `onDecrement`, `onClose`, `onContinue` | None | Used by `MenuPage` |
| `CustomerInfoForm` | `src/components/CustomerInfoForm.tsx` | Bottom-sheet checkout form capturing & validating customer name & 10-digit Indian mobile | `tableNumber`, `initialInfo`, `onProceed`, `onBack` | `name`, `phone`, `errors` | `orderUtils`, `customerUtils`; used by `MenuPage` |
| `OrderReviewModal` | `src/components/OrderReviewModal.tsx` | Pre-submission review showing customer info, items, total & WhatsApp dispatch CTA | `tableNumber`, `customer`, `lines`, `subtotal`, `totalAmount`, `orderId`, `isSubmitting`, `onConfirmSendWhatsApp`, `onEditOrder`, `onEditCustomer` | None | Used by `MenuPage` |
| `OrderConfirmation` | `src/components/OrderConfirmation.tsx` | Post-order receipt with WhatsApp re-open link & "Place Another Order" CTA | `order`, `onNewOrder` | None | `orderUtils`, `cafeConfig`; used by `MenuPage` |
| `InvalidTable` | `src/components/InvalidTable.tsx` | Fallback screen when table param is invalid/missing; 1–10 demo picker & admin link | `onPickForTesting`, `onAdminClick` | None | `cafeConfig`; used by `App.tsx` |
| `CustomerBottomNav` | `src/components/customer/CustomerBottomNav.tsx` | Fixed 4-tab bar (`Menu`, `Orders` with badge, `Account`, `Rewards` with unused ping prop) | `activeTab`, `onTabChange`, `activeOrdersCount`, `hasPendingRewardRequest` | None | Used by `MenuPage` |
| `CustomerReadyModal` | `src/components/customer/CustomerReadyModal.tsx` | Pickup notification modal when an order reaches `"Ready"` status | `readyOrder`, `onDismiss`, `onViewOrder` | None | Used by `MenuPage` |
| `TableQRCard` | `src/components/TableQRCard.tsx` | Renders printable QR card (`QRCodeSVG`) + hidden 512px `QRCodeCanvas` for PNG export | `tableNumber`, `baseUrl` | `canvasRef` | `qrcode.react`, `cafeConfig`; used by `QRCodesPage` |

### C. Admin Pages & Components (`src/pages/admin/`, `src/components/admin/`)

| Component | File | Purpose | Key Props | Key State & Responsibilities |
|---|---|---|---|---|
| `AdminLoginPage` | `src/pages/admin/AdminLoginPage.tsx` | Email/password authentication form | `onLoginSuccess`, `onBackToCustomerView` (unused) | `email`, `password`, `error`, `loading`; calls `loginAdmin()` |
| `AdminDashboardPage` | `src/pages/admin/AdminDashboardPage.tsx` | 7-tab admin console (`dashboard`, `orders`, `menu`, `tables`, `history`, `rewards`, `sales_report`), 4s polling, diffing notification engine, looping MP3 alarm, midnight rollover | `onLogout`, `onOpenQRCodes` | `activeTab`, `orders`, `menuItems`, `categories`, `notifications`, `pendingNewOrderModalQueue`, `selectedOrder`, `editingMenuItem`, `editingCategory`, `history*` filters |
| `QRCodesPage` | `src/pages/admin/QRCodesPage.tsx` | Printable A4 grid of 10 `TableQRCard`s with base URL input & table filter | `onBackToMenu` | `baseUrl`, `selectedTableFilter` |
| `NewOrderModal` | `src/components/admin/NewOrderModal.tsx` | Alert modal for newly arrived orders with Accept/Cancel CTAs & queue count badge | `order`, `onAccept`, `onCancel`, `pendingCount` | Presentational; alarm audio controlled by `AdminDashboardPage` |
| `NotificationPanel` | `src/components/admin/NotificationPanel.tsx` | Slide-over log of `new_order`, `status_change`, and `reward_request` events | `notifications`, `onClose`, `onClearAll`, `onClearNotification`, `onSelectOrder`, `onSelectRewardTab` | Presentational |
| `OrderDetailsModal` | `src/components/admin/OrderDetailsModal.tsx` | Full order breakdown with status transition buttons (`Accepted`..`Cancelled`) & Delete | `order`, `onUpdateStatus`, `onDeleteOrder`, `onClose` | Presentational |
| `CategoryEditorModal` | `src/components/admin/CategoryEditorModal.tsx` | Bottom-sheet modal to create/edit/delete menu categories with emoji picker | `categories`, `initialCategory`, `linkedItemCount`, `onSave`, `onDelete`, `onClose` | `name`, `icon`, `sortOrder`, `error`, `isSubmitting` |
| `MenuItemEditorModal` | `src/components/admin/MenuItemEditorModal.tsx` | Bottom-sheet modal to create/edit/delete menu items with veg/availability toggles | `categories`, `existingItems`, `initialItem`, `onSave`, `onDelete`, `onClose` | `name`, `categoryId`, `description`, `price`, `imageUrl`, `isVeg`, `isAvailable`, `error`, `isSubmitting` |
| `RewardsAdminTab` | `src/components/admin/RewardsAdminTab.tsx` | 3-subtab rewards console (Verification Requests CRUD, Campaign & Activity Rules CRUD, Customer Profile Lookup/Redeem/CRUD) | `onRequestUpdated` | 25+ state variables, 4s polling, 5s midnight rollover, 6 embedded inline modals |
| `SalesReportTab` | `src/components/admin/SalesReportTab.tsx` | Date-mode selector (`today`/`single`/`range`), KPI summary cards, expandable 6-col table, Excel/PDF triggers | None | `filterMode`, `singleDate`, `fromDate`, `toDate`, `activeFilter`, `rows`, `summary`, `loading`, `isExporting*`, `expandedRowSrNo` |

---

## 4. Frontend Data Flow

```text
User Interaction (Tap "+ Add" / Submit Order / Approve Stamp / Filter Sales)
  -> React Component (MenuPage / RewardsPage / AdminDashboardPage / SalesReportTab)
    -> Hook or State Update (useCart -> sessionStorage; local React state)
      -> Service Function (orderService / menuService / rewardService / salesReportService)
        -> Optimistic/Fallback Write to localStorage (if applicable)
        -> Supabase PostgREST HTTPS Call via supabaseClient
      <- Normalized Domain Model Returned (or localStorage fallback on error)
    <- React State Updated (+ 4s polling sync across tabs/devices)
  <- UI Re-renders (+ optional window.open WhatsApp URL or Blob file download)
```

---

## 5. UI & UX Audit

| Audit Dimension | Observation & Evidence |
|---|---|
| **Responsive Design (Mobile & Desktop)** | Customer UI uses `.app-shell` (`max-w-[480px]`, centered phone column in `src/index.css:17-19`) which works cleanly on mobile and stays readable on desktop. Admin UI uses `max-w-6xl` responsive grids (`grid-cols-2 sm:grid-cols-4`, `overflow-x-auto` tables/tabs). |
| **Navigation Consistency** | Customer uses a consistent 4-tab `CustomerBottomNav`. Admin uses a sticky header with 7 tabs + separate `/qr` page. *Minor inconsistency:* `InvalidTable` has a "Staff / Admin Portal" link, whereas `AdminLoginPage` accepts `onBackToCustomerView` in `Props` but never renders a back button. |
| **Loading, Empty & Error States** | Good loading/empty states in `OrdersPage`, `SalesReportTab`, `RewardsAdminTab`, `AdminDashboardPage` (`menuFeedback`, `errorMessage`). *Gap:* `MenuPage` silently swallows `saveOrder()` failures (`MenuPage.tsx:168`) and shows `OrderConfirmation` even if Supabase insert failed. |
| **Form Validation** | `CustomerInfoForm` validates name (2–50 chars, alpha check, rejects `<tag>`) and 10-digit Indian mobile (`[6-9]\d{9}`). `CategoryEditorModal` and `MenuItemEditorModal` validate lengths, price > 0, URL protocol (`http`/`https`), and duplicates. *Gap:* `RewardsPage.tsx:119` & `RewardsAdminTab.tsx:323,494` only check `clean.length < 10` (allowing invalid prefixes like `1111111111`) and use native `window.alert()`/`window.confirm()`. |
| **Accessibility** | Some `aria-label`s exist (`FoodCard`, `CartDrawer`, `CustomerInfoForm`, `OrderReviewModal`), and `htmlFor`/`id` bindings exist in `CustomerInfoForm`, `AdminLoginPage`, `QRCodesPage`, `SalesReportTab`. *Gaps:* Many `<label>` elements in `CategoryEditorModal`, `MenuItemEditorModal`, `RewardsPage`, and `RewardsAdminTab` lack `htmlFor`/`id`; modals lack `role="dialog"`, `aria-modal="true"`, focus trapping, and `Escape`-key dismissal; emoji-only buttons (`✏️`, `🗑️`) rely on `title` rather than `aria-label`. |
| **UI Consistency & Tailwind Classes** | Several components use non-existent Tailwind v3 classes (`backdrop-blur-xs`, `shadow-xs`, `xs:inline` in `AdminDashboardPage.tsx:727`, `CustomerReadyModal.tsx:14`, `OrdersPage.tsx:240`) that are ignored by Tailwind 3.4 because they are not defined in `tailwind.config.js`. |
| **Code Organization Issues** | `AdminDashboardPage.tsx` (1,519 lines) and `RewardsAdminTab.tsx` (1,767 lines) embed multiple sub-views and 6+ inline modals instead of extracting child components. |
