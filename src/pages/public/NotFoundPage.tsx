import { CaforaLogo } from "../../components/brand/CaforaLogo";
import { SeoHead } from "../../components/seo/SeoHead";

interface Props {
  onGoHome: () => void;
  onGoLogin: () => void;
}

export function NotFoundPage({ onGoHome, onGoLogin }: Props) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-paper px-4 py-12 text-center">
      <SeoHead
        title="Page Not Found — Vishyani"
        description="The requested page could not be found."
        robots="noindex, nofollow"
      />
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 shadow-sm space-y-5">
        <div className="flex justify-center">
          <CaforaLogo size="sm" variant="dark" onClick={onGoHome} />
        </div>
        <div className="font-display text-6xl font-black text-navy">404</div>
        <div className="space-y-1.5">
          <h1 className="font-display text-xl font-bold text-navy">Page Not Found</h1>
          <p className="text-xs leading-relaxed text-slate-500">
            The page you are looking for does not exist or may have moved. If you are a guest,
            please scan the active QR code on your cafe table.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
          <button
            type="button"
            onClick={onGoHome}
            className="rounded-xl bg-navy px-5 py-2.5 text-xs font-bold text-white hover:opacity-95"
          >
            Go to Home
          </button>
          <button
            type="button"
            onClick={onGoLogin}
            className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            Sign In Portal
          </button>
        </div>
      </div>
      <div className="mt-6 text-[11px] text-slate-400">
        © {new Date().getFullYear()} Vishyani
      </div>
    </div>
  );
}
