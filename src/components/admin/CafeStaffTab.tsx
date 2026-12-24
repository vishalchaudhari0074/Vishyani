import { useState, useEffect, useCallback } from "react";
import {
  fetchCafeMembers,
  removeStaffMember,
  updateStaffMemberPermissions,
} from "../../services/cafeSettingsService";
import { invokeUserProvisioning } from "../../services/authService";
import { ConfirmModal } from "../ui/ConfirmModal";
import { useToast } from "../ui/ToastProvider";
import type { CafeStaffMember, StaffPermissions } from "../../types/saas";

interface Props {
  cafeId: string;
}

const DEFAULT_PERMS: StaffPermissions = {
  orders: true,
  menu: false,
  tables: true,
  qr: false,
  rewards: false,
  reports: false,
  settings: false,
  staff: false,
};

const PERMISSION_KEYS: { key: keyof StaffPermissions; label: string }[] = [
  { key: "orders", label: "Live Orders & History" },
  { key: "menu", label: "Menu & Categories" },
  { key: "tables", label: "Tables Status" },
  { key: "qr", label: "QR Generation & Revoke" },
  { key: "rewards", label: "Loyalty Rewards" },
  { key: "reports", label: "Sales Reports" },
  { key: "settings", label: "Cafe Settings" },
  { key: "staff", label: "Staff Management" },
];

export function CafeStaffTab({ cafeId }: Props) {
  const [members, setMembers] = useState<CafeStaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [perms, setPerms] = useState<StaffPermissions>(DEFAULT_PERMS);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [resetTarget, setResetTarget] = useState<CafeStaffMember | null>(null);
  const [resetPassword, setResetPassword] = useState("");
  const [removeTarget, setRemoveTarget] = useState<CafeStaffMember | null>(null);
  const toast = useToast();

  const loadMembers = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchCafeMembers(cafeId);
      setMembers(list);
    } catch (err) {
      setFeedback({ type: "error", message: err instanceof Error ? err.message : "Failed to load staff." });
    } finally {
      setLoading(false);
    }
  }, [cafeId]);

  useEffect(() => {
    loadMembers();
  }, [loadMembers]);

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    const res = await invokeUserProvisioning({
      action: "create_staff",
      cafeId,
      email,
      password,
      fullName,
      permissions: perms as unknown as Record<string, boolean>,
    });
    setBusy(false);
    if (!res.success) {
      setFeedback({ type: "error", message: res.error || "Could not create staff user." });
      return;
    }
    setIsAddOpen(false);
    setEmail("");
    setFullName("");
    setPassword("");
    setPerms(DEFAULT_PERMS);
    setFeedback({ type: "success", message: `Staff account created for ${res.email}.` });
    await loadMembers();
  };

  const togglePermission = async (member: CafeStaffMember, key: keyof StaffPermissions) => {
    const updated: StaffPermissions = {
      ...member.permissions,
      [key]: !member.permissions?.[key],
    };
    const res = await updateStaffMemberPermissions(member.id, cafeId, updated, member.is_active);
    if (!res.success) {
      setFeedback({ type: "error", message: res.error || "Failed to update permission." });
    } else {
      await loadMembers();
    }
  };

  const toggleActive = async (member: CafeStaffMember) => {
    const res = await updateStaffMemberPermissions(member.id, cafeId, member.permissions, !member.is_active);
    if (!res.success) {
      setFeedback({ type: "error", message: res.error || "Failed to update staff status." });
    } else {
      await loadMembers();
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div>
          <h2 className="font-display text-lg font-bold text-navy">Cafe Staff & Granular Permissions</h2>
          <p className="text-xs text-slate-500">
            Assign staff accounts and restrict access per module. Enforced in PostgreSQL RLS.
          </p>
        </div>
        <button
          onClick={() => setIsAddOpen(true)}
          className="rounded-xl bg-navy px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
        >
          + Add Staff Member
        </button>
      </div>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-semibold ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          {feedback.message}
        </div>
      )}

      {loading ? (
        <div className="py-12 text-center text-xs font-semibold text-slate-400">Loading staff accounts...</div>
      ) : (
        <div className="grid gap-4">
          {members.map((m) => (
            <div key={m.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-navy">{m.profile?.full_name || "Staff"}</span>
                    <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[10px] font-bold uppercase text-blueink">
                      {m.role}
                    </span>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                        m.is_active ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800"
                      }`}
                    >
                      {m.is_active ? "Active" : "Disabled"}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500">{m.profile?.email}</div>
                </div>
                {m.role === "staff" && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setResetTarget(m);
                        setResetPassword("");
                      }}
                      className="min-h-[36px] rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-bold text-blueink hover:bg-blue-100"
                    >
                      Reset Password
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleActive(m)}
                      className="min-h-[36px] rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                    >
                      {m.is_active ? "Disable Access" : "Enable Access"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setRemoveTarget(m)}
                      className="min-h-[36px] rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100"
                    >
                      Remove
                    </button>
                  </div>
                )}
              </div>

              {m.role === "staff" && (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 border-t border-slate-100 pt-3">
                  {PERMISSION_KEYS.map((pk) => {
                    const enabled = Boolean(m.permissions?.[pk.key]);
                    return (
                      <label
                        key={pk.key}
                        className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs cursor-pointer ${
                          enabled
                            ? "border-emerald-200 bg-emerald-50/70 text-emerald-900 font-semibold"
                            : "border-slate-200 bg-slate-50 text-slate-500"
                        }`}
                      >
                        <span>{pk.label}</span>
                        <input
                          type="checkbox"
                          checked={enabled}
                          onChange={() => togglePermission(m, pk.key)}
                          className="h-4 w-4"
                        />
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {isAddOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={handleCreateStaff} className="w-full max-w-md rounded-2xl bg-white p-5 space-y-3 shadow-xl">
            <h3 className="font-display text-lg font-bold text-navy">Add Cafe Staff Member</h3>
            <input
              type="text"
              required
              placeholder="Full Name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
            />
            <input
              type="email"
              required
              placeholder="Staff Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
            />
            <input
              type="password"
              required
              minLength={8}
              placeholder="Temporary Password (min 8 chars)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-2 pt-1">
              {PERMISSION_KEYS.map((pk) => (
                <label key={pk.key} className="flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={Boolean(perms[pk.key])}
                    onChange={(e) => setPerms((prev) => ({ ...prev, [pk.key]: e.target.checked }))}
                  />
                  <span>{pk.label}</span>
                </label>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setIsAddOpen(false)} className="rounded-xl border px-4 py-2 text-xs font-bold">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="rounded-xl bg-blueink px-4 py-2 text-xs font-bold text-white disabled:opacity-50">
                {busy ? "Creating..." : "Create Staff"}
              </button>
            </div>
          </form>
        </div>
      )}

      {resetTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setFeedback(null);
              const res = await invokeUserProvisioning({
                action: "reset_user_password",
                cafeId,
                targetUserId: resetTarget.user_id,
                password: resetPassword,
              });
              setBusy(false);
              if (!res.success) {
                setFeedback({ type: "error", message: res.error || "Could not reset password." });
                toast.error(res.error || "Could not reset password.");
                return;
              }
              const emailLabel = resetTarget.profile?.email || "staff member";
              setResetTarget(null);
              setResetPassword("");
              setFeedback({ type: "success", message: `Password updated for ${emailLabel}.` });
              toast.success(`Password updated for ${emailLabel}.`);
            }}
            className="w-full max-w-md rounded-2xl bg-white p-5 space-y-3 shadow-xl"
          >
            <h3 className="font-display text-lg font-bold text-navy">Reset Staff Password</h3>
            <p className="text-xs text-slate-500">
              Set a new temporary password for <strong>{resetTarget.profile?.email}</strong>.
            </p>
            <input
              type="password"
              required
              minLength={8}
              placeholder="New Password (min 8 chars)"
              value={resetPassword}
              onChange={(e) => setResetPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="rounded-xl border px-4 py-2 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-xl bg-blueink px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
              >
                {busy ? "Updating..." : "Update Password"}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(removeTarget)}
        title="Remove Staff Member"
        message={`Remove ${removeTarget?.profile?.full_name || "this staff member"} (${removeTarget?.profile?.email || ""}) from this cafe? They will immediately lose access.`}
        confirmLabel="Remove Staff"
        destructive={true}
        loading={busy}
        onConfirm={async () => {
          if (!removeTarget) return;
          setBusy(true);
          const res = await removeStaffMember(removeTarget.id, cafeId);
          setBusy(false);
          const removedEmail = removeTarget.profile?.email || "staff member";
          setRemoveTarget(null);
          if (!res.success) {
            setFeedback({ type: "error", message: res.error || "Failed to remove staff member." });
            toast.error(res.error || "Failed to remove staff member.");
            return;
          }
          setFeedback({ type: "success", message: `Removed ${removedEmail} from this cafe.` });
          toast.success(`Removed ${removedEmail} from this cafe.`);
          await loadMembers();
        }}
        onCancel={() => setRemoveTarget(null)}
      />
    </div>
  );
}
