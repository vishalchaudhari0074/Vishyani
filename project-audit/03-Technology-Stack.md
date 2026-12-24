# 03 — Technology Stack Analysis

All versions below are verified directly from `package.json`, `package-lock.json`, configuration files, and local runtime inspection (`node -v`, `npm -v`).

---

## 1. Frontend Technology Stack

| Layer | Technology | `package.json` Range | Exact Installed Version (`package-lock.json`) | Usage in Project |
|---|---|---|---|---|
| **Language** | TypeScript | `^5.5.3` | `5.9.3` | Strict mode (`strict: true`, `noUnusedLocals`, `noUnusedParameters`) |
| **UI Library** | React | `^18.3.1` | `18.3.1` | Functional components + React Hooks (`useState`, `useEffect`, `useMemo`, `useCallback`, `useRef`) |
| **DOM Renderer** | React DOM | `^18.3.1` | `18.3.1` | `ReactDOM.createRoot` with `React.StrictMode` (`src/main.tsx`) |
| **Build Tool / Dev Server** | Vite | `^5.3.1` | `5.4.21` | Bundling, HMR dev server, static asset handling (`vite.config.ts`) |
| **React Vite Plugin** | `@vitejs/plugin-react` | `^4.3.1` | `4.7.0` | JSX transform & Fast Refresh |
| **Styling Framework** | Tailwind CSS | `^3.4.4` | `3.4.19` | Utility-first CSS + custom theme tokens (`navy`, `paper`, `gold`, `blueink`, `veg`, `Oswald`/`Inter`) |
| **CSS Post-Processor** | PostCSS / Autoprefixer | `^8.4.39` / `^10.4.19` | `8.5.28` / `10.6.1` | CSS compilation pipeline (`postcss.config.js`) |
| **Routing** | Custom URL/State Router | N/A | Native Browser APIs | `window.location.pathname`, `URLSearchParams`, `window.history.pushState`/`replaceState`, `popstate` (`App.tsx`, `useTable.ts`) — *No `react-router-dom`* |
| **State Management** | React Local State + Browser Storage | N/A | Native React + Web Storage | Component state + `sessionStorage` (cart, admin session) + `localStorage` (customer profile, offline caches, admin notifications) |
| **Form & Validation** | Controlled React Forms + Custom Regex | N/A | Custom | `isValidIndianPhone`, `isValidCustomerName`, inline checks in `MenuItemEditorModal`, `CategoryEditorModal`, `RewardsPage` — *No Formik/React Hook Form/Zod* |
| **QR Code Generation** | `qrcode.react` | `^4.2.0` | `4.2.0` | `QRCodeSVG` (display/print) & `QRCodeCanvas` (512px PNG download) in `TableQRCard.tsx` |
| **Excel Export** | `exceljs` | `^4.4.0` | `4.4.0` | Generates formatted `.xlsx` daily sales report in `salesReportService.ts` |
| **PDF Export** | `jspdf` + `jspdf-autotable` | `^4.2.1` / `^5.0.8` | `4.2.1` / `5.0.8` | Generates landscape A4 sales report PDF (`salesReportService.ts`); pulls `html2canvas` & `dompurify` transitively |
| **Typography** | Google Fonts CDN | N/A | External CSS | `Oswald` (display) & `Inter` (body) loaded in `index.html` |
| **Audio Alerts** | HTML5 `Audio` API | N/A | Native Browser API | Looping `alarm_classic.mp3` in `AdminDashboardPage.tsx` |
| **Messaging Integration** | WhatsApp Click-to-Chat | N/A | `https://wa.me/...` | Zero-cost deep link formatting order summary in `orderUtils.ts` |
| **Package Manager** | npm | N/A | `11.13.0` (Node `v24.17.0` observed) | `package-lock.json` lockfile v3 |

---

## 2. Backend Architecture (Serverless BaaS)

**There is no separate backend server** (no Express, NestJS, Django, FastAPI, Spring Boot, or Supabase Edge Functions in this codebase).

Instead, the project uses a **2-tier Frontend + Supabase BaaS architecture**:
- **API Client:** `@supabase/supabase-js` (`^2.116.0`, installed `2.116.0`) initialized in `src/services/supabaseClient.ts`.
- **Database API:** Direct frontend queries to **Supabase PostgREST** over HTTPS (`supabase.from("<table>").select/insert/update/upsert/delete`).
- **Authentication:** `supabase.auth.signInWithPassword` and `supabase.auth.signOut` in `src/services/authService.ts`, paired with a hardcoded client-side demo fallback and `sessionStorage` session flag.
- **Business Logic Location:** All validation, order number generation, table occupancy synchronization, reward stamp calculation, and sales reporting live in `src/services/*.ts` and `src/utils/*.ts` running in the user's browser.
- **Realtime Mechanism:** **None.** Neither Supabase Realtime WebSockets nor SSE are used; live synchronization relies exclusively on **4-second `setInterval` HTTP polling** in `MenuPage.tsx`, `RewardsPage.tsx`, `AdminDashboardPage.tsx`, and `RewardsAdminTab.tsx`.

---

## 3. Database & Schema Management

| Aspect | Implementation | Source Evidence |
|---|---|---|
| **Database Engine** | PostgreSQL (managed via Supabase Free Tier) | `supabase/schema.sql`, `.env.example` |
| **Schema Management** | Manual SQL scripts (no Supabase CLI `migrations/` folder or Prisma/Drizzle ORM) | `supabase/schema.sql`, `supabase/update_menu_and_categories.sql` |
| **UUID Extension** | `pgcrypto` (`gen_random_uuid()`) | `supabase/schema.sql:5` |
| **Tables Defined** | 11 tables in `public` schema (`categories`, `menu_items`, `tables`, `orders`, `order_items`, `rewards`, `reward_activities`, `customer_rewards`, `reward_verification_requests`, `reward_stamp_history`, `reward_redemptions`) | `supabase/schema.sql:8-136` |
| **Security Layer** | Row Level Security enabled on all 11 tables, currently configured with permissive `USING (true)` / `WITH CHECK (true)` policies | `supabase/schema.sql:139-249` |
| **Storage / Edge Functions** | None used (`image_url` accepts external `http://`/`https://` URLs as plain text) | `MenuItemEditorModal.tsx:52-64`, `menuService.ts:298-308` |
