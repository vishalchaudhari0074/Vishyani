import { useState, useEffect } from "react";
import { loginWithEmailPassword, sendPasswordResetEmail } from "../../services/authService";
import { CaforaLogo } from "../../components/brand/CaforaLogo";
import { WelcomeScreen } from "../../components/customer/WelcomeScreen";
import type { AuthContextResponse, CustomerWelcomeConfig } from "../../types/saas";

interface Props {
  onLoginSuccess: (ctx: AuthContextResponse) => void;
  onHomeClick?: () => void;
}

const INTRO_STORAGE_KEY = "cafora_portal_intro_seen";
const REMEMBER_EMAIL_STORAGE_KEY = "cafora_remembered_email";

const PORTAL_INTRO_CONFIG: CustomerWelcomeConfig = {
  enabled: true,
  heading: "Welcome to Vishyani",
  subtitle: "Multi-Franchise · Multi-Cafe · QR Commerce",
  message: "Smart QR table ordering, live kitchen operations, and unified franchise control.",
  primaryColor: "#132043",
  secondaryColor: "#1b2b57",
  backgroundColor: "#091124",
  accentColor: "#2f5fde",
  highlightColor: "#f4b400",
  fontPreference: "display",
  animationStyle: "floating_elements",
  durationSeconds: 2.0,
};

function CaforaEmblemSvg() {
  return (
    <svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" className="h-14 w-14" aria-hidden="true">
      <path d="M17 11C17 8.5 19.5 7.5 19.5 5" stroke="#f4b400" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M24 10C24 7.5 26.5 6.5 26.5 4" stroke="#f4b400" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M31 11C31 8.5 33.5 7.5 33.5 5" stroke="#f4b400" strokeWidth="2.4" strokeLinecap="round" />
      <path
        d="M11 17H34V27C34 33.0751 29.0751 38 23 38H22C15.9249 38 11 33.0751 11 27V17Z"
        fill="white"
        fillOpacity="0.96"
      />
      <path
        d="M34 19.5H36.5C39.2614 19.5 41.5 21.7386 41.5 24.5C41.5 27.2614 39.2614 29.5 36.5 29.5H33.5"
        stroke="white"
        strokeOpacity="0.95"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <rect x="17" y="22" width="4" height="4" rx="1" fill="#132043" />
      <rect x="24" y="22" width="4" height="4" rx="1" fill="#2f5fde" />
      <rect x="17" y="29" width="4" height="4" rx="1" fill="#2f5fde" />
      <rect x="24" y="29" width="4" height="4" rx="1" fill="#f4b400" />
      <path d="M9 42H37" stroke="#f4b400" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

export function AdminLoginPage({ onLoginSuccess, onHomeClick }: Props) {
  const [showIntro, setShowIntro] = useState<boolean>(() => {
    try {
      return !sessionStorage.getItem(INTRO_STORAGE_KEY);
    } catch {
      return false;
    }
  });

  const [email, setEmail] = useState<string>(() => {
    try {
      return localStorage.getItem(REMEMBER_EMAIL_STORAGE_KEY) || "";
    } catch {
      return "";
    }
  });
  const [rememberEmail, setRememberEmail] = useState<boolean>(() => {
    try {
      return Boolean(localStorage.getItem(REMEMBER_EMAIL_STORAGE_KEY));
    } catch {
      return false;
    }
  });

  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [mode, setMode] = useState<"login" | "forgot">("login");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [introKey, setIntroKey] = useState(0);

  useEffect(() => {
    try {
      if (!showIntro) {
        sessionStorage.setItem(INTRO_STORAGE_KEY, "1");
      }
    } catch {
      // ignore storage errors
    }
  }, [showIntro]);

  const finishIntro = () => {
    try {
      sessionStorage.setItem(INTRO_STORAGE_KEY, "1");
    } catch {
      // ignore
    }
    setShowIntro(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);

    try {
      if (mode === "forgot") {
        const res = await sendPasswordResetEmail(email);
        if (res.success) {
          setInfo("Password reset link sent if an account exists for that email.");
        } else {
          setError(res.error || "Could not send password reset email.");
        }
        return;
      }

      const cleanEmail = email.trim().toLowerCase();
      try {
        if (rememberEmail && cleanEmail) {
          localStorage.setItem(REMEMBER_EMAIL_STORAGE_KEY, cleanEmail);
        } else {
          localStorage.removeItem(REMEMBER_EMAIL_STORAGE_KEY);
        }
      } catch {
        // ignore storage errors
      }

      const res = await loginWithEmailPassword(email, password);
      if (res.success && res.context) {
        try {
          sessionStorage.setItem(INTRO_STORAGE_KEY, "1");
        } catch {
          // ignore
        }
        onLoginSuccess(res.context);
      } else {
        setError(res.error || "Invalid credentials.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-[100dvh] w-full overflow-x-hidden bg-paper text-slate-800">
      {/* Step 1: Reusable Cafora Welcome Intro */}
      {showIntro && (
        <WelcomeScreen
          key={introKey}
          cafeName="Vishyani"
          badgeText="VISHYANI PLATFORM"
          ctaLabel="Continue to Sign In →"
          customLogoNode={<CaforaEmblemSvg />}
          welcome={PORTAL_INTRO_CONFIG}
          onComplete={finishIntro}
        />
      )}

      {/* Step 2: Redesigned Split-Screen SaaS Login Experience */}
      <div className="grid min-h-[100dvh] lg:grid-cols-12">
        {/* LEFT SECTION — Cafora Branding & Interactive Visual Experience */}
        <section
          aria-label="Vishyani Platform Showcase"
          className="relative hidden lg:flex lg:col-span-6 xl:col-span-7 flex-col justify-between overflow-hidden px-10 py-10 text-white"
          style={{
            background: "linear-gradient(135deg, #091124 0%, #132043 45%, #1b2b57 100%)",
            backgroundSize: "200% 200%",
            animation: "caforaGradientShift 12s ease infinite",
          }}
        >
          {/* Subtle Ambient Orbs & Radial Glows */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            <span
              className="login-animate absolute -top-20 -left-16 h-80 w-80 rounded-full blur-3xl opacity-30"
              style={{
                background: "radial-gradient(circle, #2f5fde 0%, transparent 70%)",
                animation: "caforaFloatParticle 7s ease-in-out infinite",
              }}
            />
            <span
              className="login-animate absolute -bottom-24 right-8 h-96 w-96 rounded-full blur-3xl opacity-25"
              style={{
                background: "radial-gradient(circle, #f4b400 0%, transparent 70%)",
                animation: "caforaFloatParticle 9s ease-in-out 1s infinite",
              }}
            />
            <div
              className="absolute inset-0 opacity-[0.06]"
              style={{
                backgroundImage:
                  "radial-gradient(circle at 1px 1px, rgba(255,255,255,0.85) 1px, transparent 0)",
                backgroundSize: "28px 28px",
              }}
            />
          </div>

          {/* Top Bar: Brand Identity */}
          <div
            className="login-animate relative z-10 flex items-center justify-between"
            style={{ animation: "caforaFadeInUp 0.55s ease-out both" }}
          >
            <CaforaLogo
              size="lg"
              variant="light"
              subtitle="Multi-Franchise Hospitality Operating System"
              onClick={onHomeClick}
            />
          </div>

          {/* Center Hero Statement & Interactive Cafe Illustration Composition */}
          <div className="relative z-10 my-auto max-w-xl space-y-7 py-8">
            <div
              className="login-animate space-y-4"
              style={{ animation: "caforaFadeInUp 0.65s ease-out 0.1s both" }}
            >
              <div className="inline-flex items-center gap-2 rounded-full border border-gold/30 bg-gold/10 px-3.5 py-1 text-xs font-bold tracking-wide text-gold">
                <span className="h-2 w-2 rounded-full bg-gold animate-pulse" />
                <span>Unified QR Ordering, Kitchen & Franchise Control</span>
              </div>

              <h1 className="font-display text-4xl xl:text-5xl font-black uppercase tracking-tight leading-[1.08] text-white">
                Everything Your Cafe Needs.{" "}
                <span className="text-gold">All in One Place.</span>
              </h1>

              <p className="text-sm xl:text-base leading-relaxed text-blue-100/80 max-w-lg">
                Manage your cafes, franchises, staff, orders, and business operations with one intelligent platform.
              </p>
            </div>

            {/* Interactive Multi-Tier Visual Composition Card */}
            <div
              className="login-float relative rounded-3xl border border-white/15 bg-white/[0.07] p-5 backdrop-blur-xl shadow-2xl"
              style={{ animation: "caforaFloatSlow 5.5s ease-in-out infinite" }}
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gold text-sm font-black text-navy">
                    ☕
                  </span>
                  <div>
                    <div className="text-xs font-bold text-white">Live Hospitality Command</div>
                    <div className="text-[11px] text-blue-200/70">Real-time multi-tenant isolation</div>
                  </div>
                </div>
                <span className="rounded-full bg-emerald-400/20 border border-emerald-400/30 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300">
                  ● Synced Live
                </span>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-3">
                <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-3">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-blue-200/70">Dynamic QR</div>
                  <div className="mt-1 font-display text-lg font-bold text-white">Unlimited</div>
                  <div className="text-[10px] text-gold">Token Secured</div>
                </div>
                <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-3">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-blue-200/70">Hierarchy</div>
                  <div className="mt-1 font-display text-lg font-bold text-white">3 Tiers</div>
                  <div className="text-[10px] text-emerald-300">Master · Fran · Cafe</div>
                </div>
                <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-3">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-blue-200/70">Experience</div>
                  <div className="mt-1 font-display text-lg font-bold text-white">Custom</div>
                  <div className="text-[10px] text-blue-200">Per-Cafe Themes</div>
                </div>
              </div>

              {/* Floating Micro Cafe Order Toast */}
              <div className="mt-3 flex items-center justify-between rounded-2xl border border-gold/25 bg-[#091124]/60 px-3.5 py-2.5 text-xs">
                <div className="flex items-center gap-2.5">
                  <span className="text-base">🍽️</span>
                  <div>
                    <span className="font-bold text-white">Table 04</span>
                    <span className="text-blue-200/75"> • Artisan Latte & Croissant</span>
                  </div>
                </div>
                <span className="rounded-lg bg-blueink px-2 py-0.5 text-[10px] font-bold text-white">
                  Preparing
                </span>
              </div>
            </div>
          </div>

          {/* Bottom Role Strip */}
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-4 text-[11px] text-blue-100/70">
            <span>Built for Master Admins, Franchises, Cafe Owners & Staff</span>
            <span className="font-mono text-gold/90">Vishyani Platform</span>
          </div>
        </section>

        {/* RIGHT SECTION — Elevated Login & Forgot Password Experience */}
        <main className="relative flex lg:col-span-6 xl:col-span-5 flex-col justify-between px-4 py-6 sm:px-8 sm:py-8">
          {/* Subtle Top Ambient Accent */}
          <div className="pointer-events-none absolute top-0 right-0 h-64 w-64 rounded-full bg-blueink/5 blur-3xl" />

          {/* Top Bar: Mobile Branding + Replay Intro Trigger */}
          <div className="relative z-10 mx-auto flex w-full max-w-[440px] items-center justify-between">
            <div className="lg:hidden">
              <CaforaLogo size="sm" variant="dark" subtitle="SaaS Portal" onClick={onHomeClick} />
            </div>
            <div className="hidden lg:block text-xs font-semibold text-slate-400">
              Enterprise Access Portal
            </div>

            <button
              type="button"
              onClick={() => {
                setIntroKey((k) => k + 1);
                setShowIntro(true);
              }}
              className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-bold text-slate-600 shadow-sm hover:border-blueink/40 hover:text-blueink transition-colors"
            >
              <span>✨</span>
              <span>Replay Intro</span>
            </button>
          </div>

          {/* Centered Login / Forgot Password Card */}
          <div className="relative z-10 mx-auto my-auto w-full max-w-[440px] py-6">
            {/* Mobile Hero Summary */}
            <div className="mb-5 rounded-2xl bg-gradient-to-r from-[#132043] to-[#1b2b57] p-4 text-white shadow-md lg:hidden">
              <div className="text-[10px] font-bold uppercase tracking-wider text-gold">
                Vishyani Multi-Franchise SaaS
              </div>
              <p className="mt-1 text-xs text-blue-100/85">
                Everything your cafe needs — QR ordering, live kitchen alerts, and franchise control.
              </p>
            </div>

            <div
              key={mode}
              className="login-animate rounded-3xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-[0_20px_60px_-15px_rgba(19,32,67,0.12)]"
              style={{ animation: "caforaFadeInUp 0.45s cubic-bezier(0.22, 1, 0.36, 1) both" }}
            >
              <div className="mb-6">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 border border-blue-100 px-3 py-1 text-[11px] font-bold text-blueink">
                  <span>{mode === "login" ? "🔐 Secure Sign In" : "🔑 Account Recovery"}</span>
                </div>

                <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-navy">
                  {mode === "login" ? "Welcome Back!" : "Forgot Password?"}
                </h2>

                <p className="mt-1.5 text-sm text-slate-500">
                  {mode === "login"
                    ? "Sign in to your Vishyani account and manage your business."
                    : "Enter your account email to receive a secure password reset link."}
                </p>

                {mode === "login" && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {["Master Admin", "Franchise", "Cafe Owner", "Staff"].map((roleBadge) => (
                      <span
                        key={roleBadge}
                        className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600"
                      >
                        {roleBadge}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                {error && (
                  <div
                    role="alert"
                    className="login-animate flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs font-semibold text-rose-700"
                    style={{ animation: "caforaFadeInUp 0.25s ease-out both" }}
                  >
                    <span className="mt-0.5 text-sm">⚠️</span>
                    <span>{error}</span>
                  </div>
                )}

                {info && (
                  <div
                    role="status"
                    className="login-animate flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-xs font-semibold text-emerald-700"
                    style={{ animation: "caforaFadeInUp 0.25s ease-out both" }}
                  >
                    <span className="mt-0.5 text-sm">✅</span>
                    <span>{info}</span>
                  </div>
                )}

                <div className="group">
                  <label
                    htmlFor="admin-email"
                    className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500 transition-colors group-focus-within:text-blueink"
                  >
                    Account Email
                  </label>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 transition-colors group-focus-within:text-blueink">
                      <svg viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4" aria-hidden="true">
                        <path d="M3 4a2 2 0 00-2 2v1.161l8.441 4.221a1.25 1.25 0 001.118 0L19 7.162V6a2 2 0 00-2-2H3z" />
                        <path d="M19 8.839l-7.77 3.885a2.75 2.75 0 01-2.46 0L1 8.839V14a2 2 0 002 2h14a2 2 0 002-2V8.839z" />
                      </svg>
                    </span>
                    <input
                      id="admin-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@yourdomain.com"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-3 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 transition-all focus:border-blueink focus:bg-white focus:outline-none focus:ring-4 focus:ring-blueink/10"
                    />
                  </div>
                </div>

                {mode === "login" && (
                  <div className="group">
                    <label
                      htmlFor="admin-pass"
                      className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500 transition-colors group-focus-within:text-blueink"
                    >
                      Password
                    </label>
                    <div className="relative">
                      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 transition-colors group-focus-within:text-blueink">
                        <svg viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4" aria-hidden="true">
                          <path
                            fillRule="evenodd"
                            d="M10 1a4.5 4.5 0 00-4.5 4.5V9H5a2 2 0 00-2 2v6a2 2 0 002 2h10a2 2 0 002-2v-6a2 2 0 00-2-2h-.5V5.5A4.5 4.5 0 0010 1zm3 8V5.5a3 3 0 10-6 0V9h6z"
                            clipRule="evenodd"
                          />
                        </svg>
                      </span>
                      <input
                        id="admin-pass"
                        type={showPassword ? "text" : "password"}
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter your password"
                        className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-3 pl-10 pr-12 text-sm text-slate-900 placeholder:text-slate-400 transition-all focus:border-blueink focus:bg-white focus:outline-none focus:ring-4 focus:ring-blueink/10"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg px-2 py-1 text-xs font-bold text-slate-500 hover:bg-slate-100 hover:text-navy transition-colors"
                      >
                        {showPassword ? "Hide" : "Show"}
                      </button>
                    </div>
                  </div>
                )}

                {mode === "login" && (
                  <div className="flex items-center justify-between pt-0.5">
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={rememberEmail}
                        onChange={(e) => setRememberEmail(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-blueink focus:ring-blueink"
                      />
                      <span>Remember my email</span>
                    </label>

                    <button
                      type="button"
                      onClick={() => {
                        setMode("forgot");
                        setError(null);
                        setInfo(null);
                      }}
                      className="text-xs font-bold text-blueink hover:underline"
                    >
                      Forgot password?
                    </button>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="group relative flex w-full items-center justify-center gap-2 overflow-hidden rounded-xl bg-gradient-to-r from-[#132043] via-[#1b2b57] to-[#2f5fde] py-3.5 text-sm font-bold text-white shadow-[0_12px_25px_-8px_rgba(47,95,222,0.5)] transition-all hover:shadow-[0_16px_30px_-8px_rgba(47,95,222,0.6)] active:scale-[0.985] disabled:opacity-60"
                >
                  {loading && (
                    <span
                      aria-hidden="true"
                      className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white"
                    />
                  )}
                  <span>
                    {loading
                      ? mode === "login"
                        ? "Signing in securely..."
                        : "Sending reset link..."
                      : mode === "login"
                        ? "Sign In to Vishyani"
                        : "Send Reset Link"}
                  </span>
                </button>

                {mode === "forgot" && (
                  <div className="pt-1 text-center">
                    <button
                      type="button"
                      onClick={() => {
                        setMode("login");
                        setError(null);
                        setInfo(null);
                      }}
                      className="inline-flex items-center gap-1 text-xs font-bold text-blueink hover:underline"
                    >
                      ← Back to Sign In
                    </button>
                  </div>
                )}
              </form>
            </div>
          </div>

          {/* Footer Security Assurance */}
          <div className="relative z-10 mx-auto w-full max-w-[440px] text-center text-[11px] text-slate-400">
            Protected by Supabase Authentication & Multi-Tenant Role Security
          </div>
        </main>
      </div>
    </div>
  );
}
