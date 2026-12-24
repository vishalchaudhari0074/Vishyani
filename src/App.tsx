import { lazy, Suspense, useState, useEffect, useCallback } from "react";
import { useTableRoute } from "./hooks/useTable";
import { useQrMenuContext } from "./hooks/useMenuData";
import { MenuPage } from "./customer/MenuPage";
import { InvalidTable } from "./components/InvalidTable";
import { fetchMyAuthContext, updateCurrentUserPassword, logoutAdmin } from "./services/authService";
import { CaforaLogo } from "./components/brand/CaforaLogo";
import { SeoHead } from "./components/seo/SeoHead";
import { ToastProvider } from "./components/ui/ToastProvider";
import { LandingPage } from "./pages/public/LandingPage";
import { NotFoundPage } from "./pages/public/NotFoundPage";
import { supabase } from "./services/supabaseClient";
import type { AuthContextResponse } from "./types/saas";

const AdminLoginPage = lazy(() =>
  import("./pages/admin/AdminLoginPage").then((m) => ({ default: m.AdminLoginPage }))
);
const MasterDashboardPage = lazy(() =>
  import("./pages/master/MasterDashboardPage").then((m) => ({ default: m.MasterDashboardPage }))
);
const FranchiseDashboardPage = lazy(() =>
  import("./pages/franchise/FranchiseDashboardPage").then((m) => ({ default: m.FranchiseDashboardPage }))
);
const AdminDashboardPage = lazy(() =>
  import("./pages/admin/AdminDashboardPage").then((m) => ({ default: m.AdminDashboardPage }))
);
const QRCodesPage = lazy(() =>
  import("./pages/admin/QRCodesPage").then((m) => ({ default: m.QRCodesPage }))
);

function getDefaultRouteForRole(ctx: AuthContextResponse): string {
  if (ctx.is_master_admin || ctx.primary_role === "master_admin") return "/master";
  if (ctx.primary_role === "franchise_admin") return "/franchise";
  return "/cafe";
}

function PageLoader({ label = "Loading..." }: { label?: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 text-xs font-bold text-slate-400">
      {label}
    </div>
  );
}

function PermissionDenied({ message, onBack }: { message: string; onBack: () => void }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6 text-center">
      <div className="max-w-md rounded-2xl border border-rose-200 bg-white p-6 shadow-sm space-y-3">
        <div className="text-3xl">🔒</div>
        <h2 className="font-display text-lg font-bold text-navy">Access Denied</h2>
        <p className="text-xs text-slate-500">{message}</p>
        <button
          onClick={onBack}
          className="rounded-xl bg-navy px-4 py-2 text-xs font-bold text-white"
        >
          Go to My Workspace
        </button>
      </div>
    </div>
  );
}

function isKnownPortalPath(path: string): boolean {
  return (
    path === "/login" ||
    path === "/qr" ||
    path === "/cafe/qr" ||
    path === "/cafe" ||
    path.startsWith("/cafe/") ||
    path === "/admin" ||
    path.startsWith("/admin/") ||
    path === "/master" ||
    path.startsWith("/master/") ||
    path === "/franchise" ||
    path.startsWith("/franchise/")
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AppRoutes />
    </ToastProvider>
  );
}

function AppRoutes() {
  const { qrRoute } = useTableRoute();
  const [pathname, setPathname] = useState(() => window.location.pathname);
  const [authContext, setAuthContext] = useState<AuthContextResponse | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  const [newPassword, setNewPassword] = useState("");
  const [resetMsg, setResetMsg] = useState<string | null>(null);

  const navigate = useCallback((to: string) => {
    if (window.location.pathname !== to) {
      window.history.pushState({}, "", to);
      setPathname(to);
    }
  }, []);

  const refreshAuth = useCallback(async () => {
    const ctx = await fetchMyAuthContext();
    setAuthContext(ctx);
    setAuthLoading(false);
  }, []);

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname);
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    // Public QR route and unauthenticated marketing landing page do not block on admin session checks
    if (qrRoute || pathname.startsWith("/menu")) {
      setAuthLoading(false);
      return;
    }

    refreshAuth();
    if (!supabase) return;

    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") {
        navigate("/reset-password");
      } else if (event === "SIGNED_OUT") {
        setAuthContext({ authenticated: false });
      } else if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED") {
        refreshAuth();
      }
    });

    return () => {
      sub.subscription.unsubscribe();
    };
  }, [qrRoute, pathname, refreshAuth, navigate]);

  // 1. PUBLIC CUSTOMER QR ROUTE (/menu/:cafePublicCode/:tableToken)
  if (qrRoute) {
    return <CustomerQrShell cafePublicCode={qrRoute.cafePublicCode} tableToken={qrRoute.tableToken} onAdminClick={() => navigate("/login")} onHomeClick={() => navigate("/")} />;
  }

  if (pathname.startsWith("/menu")) {
    return (
      <div className="app-shell flex min-h-screen flex-col">
        <SeoHead
          title="Table QR Unavailable — Vishyani"
          description="Scan an active table QR code to access the cafe menu."
          robots="noindex, nofollow"
        />
        <InvalidTable onAdminClick={() => navigate("/login")} onHomeClick={() => navigate("/")} />
      </div>
    );
  }

  // 2. PASSWORD RESET RECOVERY ROUTE
  if (pathname === "/reset-password") {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-gradient-to-br from-[#091124] via-[#132043] to-[#1b2b57] p-4">
        <SeoHead
          title="Reset Password — Vishyani"
          description="Set a new password for your Vishyani account."
          robots="noindex, nofollow"
        />
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const res = await updateCurrentUserPassword(newPassword);
            if (res.success) {
              setResetMsg("Password updated! Redirecting to sign in...");
              await logoutAdmin();
              try {
                sessionStorage.setItem("cafora_portal_intro_seen", "1");
              } catch {
                // ignore
              }
              setTimeout(() => navigate("/login"), 1200);
            } else {
              setResetMsg(res.error || "Could not update password.");
            }
          }}
          className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-7 shadow-2xl space-y-4"
        >
          <CaforaLogo size="sm" variant="dark" subtitle="Password Recovery" onClick={() => navigate("/")} />
          <div>
            <h1 className="font-display text-2xl font-bold text-navy">Set New Password</h1>
            <p className="mt-1 text-xs text-slate-500">
              Choose a strong password (minimum 8 characters) for your Vishyani account.
            </p>
          </div>
          {resetMsg && <div className="rounded-xl bg-blue-50 p-3 text-xs font-semibold text-blueink">{resetMsg}</div>}
          <input
            type="password"
            required
            minLength={8}
            placeholder="New password (min 8 chars)"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-blueink focus:outline-none focus:ring-4 focus:ring-blueink/10"
          />
          <button
            type="submit"
            className="w-full rounded-xl bg-gradient-to-r from-[#132043] to-[#2f5fde] py-3 text-xs font-bold text-white shadow-md hover:opacity-95"
          >
            Update Password
          </button>
        </form>
      </div>
    );
  }

  // 3. PUBLIC LANDING PAGE & CUSTOM 404 (before auth gate so crawlers/visitors see instant content)
  if (!authContext?.authenticated && pathname === "/") {
    return <LandingPage onSignIn={() => navigate("/login")} onNavigate={navigate} />;
  }

  if (pathname !== "/" && !isKnownPortalPath(pathname)) {
    return <NotFoundPage onGoHome={() => navigate("/")} onGoLogin={() => navigate("/login")} />;
  }

  // 4. AUTHENTICATED ADMIN PORTALS
  if (authLoading) {
    return (
      <>
        <SeoHead title="Signing In — Vishyani" robots="noindex, nofollow" />
        <PageLoader label="Verifying secure session..." />
      </>
    );
  }

  if (!authContext?.authenticated) {
    return (
      <>
        <SeoHead
          title="Sign In — Vishyani Admin & Staff Portal"
          description="Sign in to your Vishyani Master, Franchise, Cafe Admin, or Staff workspace."
          robots="noindex, follow"
        />
        <Suspense fallback={<PageLoader label="Loading Sign-In..." />}>
          <AdminLoginPage
            onHomeClick={() => navigate("/")}
            onLoginSuccess={(ctx) => {
              setAuthContext(ctx);
              navigate(getDefaultRouteForRole(ctx));
            }}
          />
        </Suspense>
      </>
    );
  }

  const defaultRoute = getDefaultRouteForRole(authContext);
  const effectivePath = pathname === "/" || pathname === "/login" ? defaultRoute : pathname;

  if (effectivePath.startsWith("/master")) {
    if (!authContext.is_master_admin) {
      return (
        <PermissionDenied
          message="Only Level 1 Master Administrators can access the platform master console."
          onBack={() => navigate(defaultRoute)}
        />
      );
    }
    return (
      <>
        <SeoHead title="Master Console — Vishyani" robots="noindex, nofollow" />
        <Suspense fallback={<PageLoader label="Loading Master Console..." />}>
          <MasterDashboardPage
            authContext={authContext}
            onLoggedOut={() => {
              setAuthContext({ authenticated: false });
              navigate("/login");
            }}
          />
        </Suspense>
      </>
    );
  }

  if (effectivePath.startsWith("/franchise")) {
    if (authContext.primary_role !== "franchise_admin") {
      return (
        <PermissionDenied
          message="Only Franchise Administrators can access the Franchise Dashboard."
          onBack={() => navigate(defaultRoute)}
        />
      );
    }
    return (
      <>
        <SeoHead title="Franchise Dashboard — Vishyani" robots="noindex, nofollow" />
        <Suspense fallback={<PageLoader label="Loading Franchise Dashboard..." />}>
          <FranchiseDashboardPage
            authContext={authContext}
            onRefreshAuth={refreshAuth}
            onLoggedOut={() => {
              setAuthContext({ authenticated: false });
              navigate("/login");
            }}
          />
        </Suspense>
      </>
    );
  }

  if (effectivePath === "/qr" || effectivePath === "/cafe/qr") {
    const cafeCtx = authContext.cafes?.[0];
    const canManageQr = Boolean(
      cafeCtx && (cafeCtx.role === "cafe_admin" || cafeCtx.permissions?.qr)
    );
    if (!cafeCtx || !canManageQr) {
      return (
        <PermissionDenied
          message="You do not have permission to manage QR codes for this cafe."
          onBack={() => navigate(defaultRoute)}
        />
      );
    }
    return (
      <>
        <SeoHead title="Table QR Codes — Vishyani" robots="noindex, nofollow" />
        <Suspense fallback={<PageLoader label="Loading QR Manager..." />}>
          <QRCodesPage
            cafeId={cafeCtx.cafe_id}
            canManageQr={canManageQr}
            onBackToDashboard={() => navigate("/cafe")}
          />
        </Suspense>
      </>
    );
  }

  // Default /cafe or /admin route for Level 3 Cafe Admin / Staff
  if (!authContext.cafes || authContext.cafes.length === 0) {
    return (
      <PermissionDenied
        message="You are not assigned to an active cafe."
        onBack={() => navigate(defaultRoute)}
      />
    );
  }

  return (
    <>
      <SeoHead title="Cafe Dashboard — Vishyani" robots="noindex, nofollow" />
      <Suspense fallback={<PageLoader label="Loading Cafe Dashboard..." />}>
        <AdminDashboardPage
          authContext={authContext}
          onRefreshAuth={refreshAuth}
          onLoggedOut={() => {
            setAuthContext({ authenticated: false });
            navigate("/login");
          }}
          onOpenQRCodes={() => navigate("/cafe/qr")}
        />
      </Suspense>
    </>
  );
}

function CustomerQrShell({
  cafePublicCode,
  tableToken,
  onAdminClick,
  onHomeClick,
}: {
  cafePublicCode: string;
  tableToken: string;
  onAdminClick: () => void;
  onHomeClick: () => void;
}) {
  const { context, loading } = useQrMenuContext(cafePublicCode, tableToken);

  if (loading) {
    return (
      <div className="app-shell flex min-h-screen items-center justify-center bg-paper text-xs font-semibold text-slate-500">
        <SeoHead title="Loading Menu — Vishyani" robots="noindex, nofollow" />
        Loading cafe menu...
      </div>
    );
  }

  if (!context || !context.valid || !context.cafe || !context.table) {
    return (
      <div className="app-shell flex min-h-screen flex-col">
        <SeoHead title="Table QR Unavailable — Cafora" robots="noindex, nofollow" />
        <InvalidTable reason={context?.reason} onAdminClick={onAdminClick} onHomeClick={onHomeClick} />
      </div>
    );
  }

  return <MenuPage resolvedContext={context} />;
}
