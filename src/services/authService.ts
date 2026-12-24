import { supabase, isSupabaseConfigured } from "./supabaseClient";
import { apiRequest, isSpringBackendEnabled } from "./apiClient";
import type { AuthContextResponse } from "../types/saas";

export interface LoginResult {
  success: boolean;
  context?: AuthContextResponse;
  error?: string;
}

/**
 * Authenticates exclusively against Supabase Auth and resolves the caller's
 * verified database role and tenant memberships via get_my_auth_context().
 * No hardcoded passwords or client-side session fallbacks exist.
 */
export async function loginWithEmailPassword(email: string, password: string): Promise<LoginResult> {
  if (!isSupabaseConfigured || !supabase) {
    return {
      success: false,
      error: "Supabase is not configured. Please set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY for your new Supabase project.",
    };
  }

  const trimmedEmail = email.trim().toLowerCase();
  if (!trimmedEmail || !password) {
    return { success: false, error: "Please enter both email and password." };
  }

  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: trimmedEmail,
      password,
    });

    if (error || !data.user) {
      return { success: false, error: error?.message || "Invalid email or password." };
    }

    const ctx = await fetchMyAuthContext();
    if (!ctx.authenticated) {
      await supabase.auth.signOut().catch(() => {});
      return {
        success: false,
        error: ctx.error || "Your account does not have an active administrative assignment.",
      };
    }

    return { success: true, context: ctx };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Authentication failed.",
    };
  }
}

export async function fetchMyAuthContext(): Promise<AuthContextResponse> {
  if (!isSupabaseConfigured || !supabase) {
    return { authenticated: false, error: "Supabase not configured" };
  }

  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session) {
    return { authenticated: false };
  }

  if (isSpringBackendEnabled) {
    const res = await apiRequest<AuthContextResponse>("/auth/me");
    if (!res.ok || !res.data) {
      return {
        authenticated: false,
        error: res.error || "Could not verify user authorization context.",
      };
    }
    return res.data;
  }

  const { data, error } = await supabase.rpc("get_my_auth_context");
  if (error || !data) {
    return {
      authenticated: false,
      error: error?.message || "Could not verify user authorization context.",
    };
  }

  return data as AuthContextResponse;
}

export async function sendPasswordResetEmail(email: string): Promise<{ success: boolean; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: "Supabase is not configured." };
  }
  const trimmed = email.trim().toLowerCase();
  if (!trimmed) {
    return { success: false, error: "Please enter your email address." };
  }

  const { error } = await supabase.auth.resetPasswordForEmail(trimmed, {
    redirectTo: `${window.location.origin}/reset-password`,
  });

  if (error) {
    return { success: false, error: error.message };
  }
  return { success: true };
}

export async function updateCurrentUserPassword(newPassword: string): Promise<{ success: boolean; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: "Supabase is not configured." };
  }
  if (newPassword.length < 8) {
    return { success: false, error: "Password must be at least 8 characters." };
  }
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) {
    return { success: false, error: error.message };
  }
  return { success: true };
}

export async function logoutAdmin(): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    await supabase.auth.signOut().catch(() => {});
  }
}

export async function invokeUserProvisioning(payload: {
  action:
    | "create_franchise_admin"
    | "create_cafe_admin"
    | "create_staff"
    | "reset_user_password"
    | "set_user_active"
    | "trigger_password_reset_email";
  email?: string;
  password?: string;
  fullName?: string;
  phone?: string;
  franchiseId?: string;
  cafeId?: string;
  targetUserId?: string;
  isActive?: boolean;
  suspendedReason?: string;
  permissions?: Record<string, boolean>;
  redirectTo?: string;
}): Promise<{ success: boolean; userId?: string; email?: string; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: "Supabase is not configured." };
  }

  if (isSpringBackendEnabled) {
    const res = await apiRequest<{ success: boolean; userId?: string; email?: string; error?: string }>(
      "/provisioning",
      { method: "POST", body: payload }
    );
    if (!res.ok || !res.data) {
      return { success: false, error: res.error || "User provisioning request failed." };
    }
    return res.data;
  }

  const { data, error } = await supabase.functions.invoke("admin-provision-user", {
    body: payload,
  });

  if (error) {
    return { success: false, error: error.message || "User provisioning request failed." };
  }

  return (data as { success: boolean; userId?: string; email?: string; error?: string }) || {
    success: false,
    error: "Empty response from provisioning function.",
  };
}
