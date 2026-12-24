    # 15 — Project Health and Risk Assessment

    ## 1. Category Health Scores (0–100)

    | Category | Score | Justification (Evidence-Based) |
    |---|---:|---|
    | **Architecture** | **58 / 100** | Clean separation into `customer/`, `pages/admin/`, `components/`, `hooks/`, `services/`, `types/`, and `utils/`. Penalized because there is no server-side boundary (Edge Functions/RPCs), `App.tsx` lacks lazy routing, and `fetchOrders` mixes writes into reads. |
    | **Frontend** | **68 / 100** | Polished mobile-first QR menu, smooth checkout flow, printable QR cards, and rich admin tabs. Penalized for monolithic components (`AdminDashboardPage.tsx` 1,519 LOC, `RewardsAdminTab.tsx` 1,767 LOC), hardcoded Visit 1–3 UI in `RewardsPage.tsx`, and invalid Tailwind v3 utility classes (`shadow-xs`, `backdrop-blur-xs`, `xs:inline`). |
    | **Backend (BaaS Layer)** | **42 / 100** | Services cleanly abstract Supabase queries and local fallbacks, but all business rules, price totals, and multi-table mutations run untrusted in the browser without transactions or server verification, and several functions swallow DB errors returning `true`. |
    | **Database** | **55 / 100** | Well-structured 11-table relational schema (`schema.sql`) with UUID PKs, `UNIQUE` constraints, and `order_items` price snapshots. Penalized heavily for `USING (true)` RLS on all tables, 0 secondary indexes, 0 `CHECK` constraints, destructive `DELETE` statements inside `schema.sql`, and no CLI migrations. |
    | **Security** | **22 / 100** | Critical exposure: full public CRUD RLS on all 11 tables, hardcoded admin fallback password in client JS accepting any email, `sessionStorage`-only route guard, client-trusted order totals, and live-looking Supabase key in `.env.example`. |
    | **Performance** | **48 / 100** | Vite builds fast (`8.52s`), and `MenuPage` scroll-spy uses `rAF` + `passive: true`. Penalized heavily for the `2.01 MB` unsplit JS bundle served to mobile QR customers and aggressive 4-second full-table polling (`select("*")`) + synchronous `localStorage` serialization. |
    | **Maintainability** | **56 / 100** | Strict TypeScript (`0` errors) and clear interfaces (`types/index.ts`, `types/rewards.ts`) help significantly. Penalized for 1,300–1,700 line monoliths, 4x duplicated phone normalization, 3x duplicated order mapping, stale `README.md`, and dead props/artifacts. |
    | **Testing** | **25 / 100** | Manual QA report (`SUTO_CAFE_FULL_TEST_PLAN.md`) shows thoughtful functional verification, but **0 automated tests** exist, no test runner is installed, and the manual doc has already drifted from `App.tsx` and `useCart.ts`. |
    | **Deployment** | **66 / 100** | Clean `tsc -b && vite build`, SPA rewrites configured for both Vercel (`vercel.json`) and Netlify (`public/_redirects`), `.env.local` gitignored. Penalized for committed Supabase key in `.env.example`, no CI/CD workflow, and no ESLint check. |
    | **Reliability** | **62 / 100** | Offline `localStorage` cache fallback and `23505` duplicate `order_number` retry prevent total crashes. Penalized for non-atomic multi-table writes (`orders`+`order_items`, rewards approval/redemption), UTC/local midnight date mismatches, and PDF multi-page summary positioning bug. |
    | **Overall Health** | **50 / 100** | Strong functional prototype/MVP; requires security hardening and bundle/polling optimization before untrusted public production traffic. |

    ---

    ## 2. Consolidated Risk Register

    | ID | Risk | Severity | Location | Potential Impact |
    |---|---|---|---|---|
    | **R-01** | Public `USING (true)` CRUD RLS on all 11 tables | **Critical** | `supabase/schema.sql:199-249` | Full unauthenticated DB read/write/delete & PII leak |
    | **R-02** | Hardcoded admin password & `sessionStorage` auth check | **Critical** | `src/services/authService.ts:19-53` | Trivial admin panel takeover & password extraction from JS bundle |
    | **R-03** | Client-computed order prices & totals | **High** | `MenuPage.tsx:155-165`, `orderService.ts:82-137` | Price manipulation / ₹1 fraudulent orders |
    | **R-04** | Non-atomic 3-table reward approval & redemption | **High** | `rewardService.ts:610-769,832-946` | Duplicate stamps or corrupted cycle state on concurrent/partial failures |
    | **R-05** | `2.01 MB` unsplit main JS bundle on customer QR route | **High** | `App.tsx:5-7`, `salesReportService.ts:1-3` | Slow mobile load times on cellular cafe networks |
    | **R-06** | Unbounded 4s full-table polling (`orders`, `order_items`) | **Medium** | `AdminDashboardPage.tsx:378`, `orderService.ts:167-180` | High Supabase egress, DB load, and `localStorage` quota exhaustion over time |
    | **R-07** | Hardcoded Visit 1–3 UI ignoring DB `reward_activities` | **Medium** | `RewardsPage.tsx:431-594` | Admin edits to Visit 1–3 tasks/URLs silently fail to reach customers |
    | **R-08** | UTC vs Local timezone mismatch in Order IDs & Reward date filters | **Medium** | `orderUtils.ts:31`, `rewardService.ts:1321,1334`, `RewardsAdminTab.tsx:163` | Wrong date prefix (`SC-YYYYMMDD`) & off-by-one day filtering between 00:00–05:30 IST |
    | **R-09** | `clearAllOrders` wipes all historical orders from Today tab | **Medium** | `orderService.ts:476-493`, `AdminDashboardPage.tsx:908-914` | Accidental deletion of entire sales history |
    | **R-10** | PDF summary Y-position bug after `doc.addPage()` & `SalesReportTab` guard | **Medium** | `salesReportService.ts:527-531`, `SalesReportTab.tsx:99,114` | Corrupted PDF summary layout on multi-page exports |
    | **R-11** | Zero automated tests or linter | **Medium** | `package.json` | Silent regressions during future feature work |

    ---

    ## 3. Prioritized Remediation Roadmap

    1. **P0 (Immediate — Security):** Remove hardcoded fallback password in `authService.ts`, require Supabase Auth JWT sessions, lock down RLS policies in `supabase/schema.sql`, and move order creation + reward verification/approval/redemption into PostgreSQL `SECURITY DEFINER` RPCs (or Edge Functions). Rotate exposed Supabase keys if needed after RLS hardening.
    2. **P1 (Short-Term — Performance & Correctness):** Add `React.lazy()` code-splitting in `App.tsx` and dynamic imports for `ExcelJS`/`jsPDF`; add missing PostgreSQL indexes in `supabase/schema.sql`; fix UTC/local date mismatches in `orderUtils.ts` and `rewardService.ts`; fix `RewardsPage.tsx` to render dynamic `reward_activities`; fix `SalesReportTab.tsx` / `salesReportService.ts` PDF page-break bug.
    3. **P2 (Medium-Term — Maintainability & Reliability):** Replace 4s full-table polling with date-scoped queries or Supabase Realtime; stop mutating `tables` inside `fetchOrders()`; decompose `AdminDashboardPage.tsx` and `RewardsAdminTab.tsx`; deduplicate phone/order-mapping utilities; remove `Audio/alarm_classic.mp3` and empty `src\{components,...}` directory.
    4. **P3 (Ongoing — Quality):** Add Vitest unit tests for `orderUtils`, `dateUtils`, `salesReportService`, and `rewardService`, add ESLint, and update `README.md`.
