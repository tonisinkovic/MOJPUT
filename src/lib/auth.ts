import {
  apiGet,
  apiPost,
  API_SESSION_CHECK_TIMEOUT_MS,
  setStoredAuthToken,
  setStoredLastLoginEmail,
  type ApiResponse,
} from "@/lib/api";
import { claimAdventReferralAfterAuth } from "@/lib/adventLeagueReferral";

export const AUTH_CHANGED = "mojput-auth-changed";

/** Pozovi nakon prijave/odjave da Navbar i ostale komponente osvježe korisnika. */
export function notifyAuthChanged(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(AUTH_CHANGED));
  }
}

export type UserTypeId = "srednjoskolac" | "student" | "profesor" | "roditelj";

export type AuthUser = {
  id: number;
  username: string;
  email: string;
  created_at: string;
  email_verified?: number;
  /** Samo za račune navedene u ADMIN_EMAILS na serveru. */
  is_admin?: boolean;
  user_type?: UserTypeId | string;
  last_login_at?: string | null;
  school?: {
    id?: number;
    slug: string;
    high_school_id: string;
    must_change_password: boolean;
    is_active: boolean;
  };
};

export type AdminStats = {
  users_total: number;
  users_verified: number;
  pending_registrations: number;
  site_feedback: number;
  forum_conversations: number;
  forum_messages: number;
  forum_likes: number;
  registrations_last_7_days: number;
};

/** Izvadi korisnika iz odgovora /api/auth/me (ili login) kad je success. */
export function userFromAuthMe(res: ApiResponse<{ user: AuthUser }>): AuthUser | null {
  if (!res.success) return null;
  const r = res as unknown as { user?: AuthUser; data?: { user?: AuthUser } };
  return r.user ?? r.data?.user ?? null;
}

export async function authMe(): Promise<ApiResponse<{ user: AuthUser }>> {
  return apiGet<{ user: AuthUser }>("/api/auth/me", { timeoutMs: API_SESSION_CHECK_TIMEOUT_MS });
}

function rememberAuthResponse(
  res: ApiResponse<{ user: AuthUser; token?: string }>,
  fallbackEmail?: string,
): void {
  if (!res.success) return;
  const t = typeof (res as { token?: string }).token === "string" ? (res as { token?: string }).token : "";
  if (t) setStoredAuthToken(t);
  const fromUser = String((res as unknown as { user?: AuthUser }).user?.email || "").trim().toLowerCase();
  const em = fromUser || String(fallbackEmail || "").trim().toLowerCase();
  if (em) setStoredLastLoginEmail(em);
  notifyAuthChanged();
}

export async function authLogin(params: {
  email: string;
  password: string;
}): Promise<ApiResponse<{ user: AuthUser; token?: string }>> {
  const res = await apiPost<{ user: AuthUser; token?: string }>("/api/auth/login", params);
  rememberAuthResponse(res, params.email);
  return res;
}

/** Javni Web client. Gumb ostaje vidljiv i kad API privremeno ne vrati GOOGLE_CLIENT_ID. */
export const GOOGLE_CLIENT_ID_FALLBACK =
  "1011175154993-kusntf0jalavbpvsqmbcmvgi9j421q5t.apps.googleusercontent.com";

export async function authGoogleClientId(): Promise<string> {
  try {
    const res = await apiGet<{ clientId?: string | null }>("/api/auth/google/config");
    const id = (res as { clientId?: string | null }).clientId;
    if (res.success && typeof id === "string" && id.trim()) return id.trim();
  } catch {
    /* API trenutno ne odgovara — javni client ID i dalje pokazuje gumb. */
  }
  return GOOGLE_CLIENT_ID_FALLBACK;
}

export async function authGoogle(
  credential: string,
  extra?: { user_type?: string; username?: string },
): Promise<ApiResponse<{ user: AuthUser; token?: string; created?: boolean }>> {
  const res = await apiPost<{ user: AuthUser; token?: string; created?: boolean }>("/api/auth/google", {
    credential,
    user_type: extra?.user_type,
    username: extra?.username,
  });
  rememberAuthResponse(res);
  return res;
}

export async function authRegister(params: {
  username: string;
  email: string;
  password: string;
  user_type?: UserTypeId | string;
}): Promise<
    ApiResponse<{
      user?: AuthUser;
      email?: string;
      verification_required?: boolean;
      email_preview_url?: string;
      code?: "email_already_registered" | "pending_verification" | string;
    }>
  > {
  return apiPost<{
    user?: AuthUser;
    email?: string;
    verification_required?: boolean;
    email_preview_url?: string;
    code?: "email_already_registered" | "pending_verification" | string;
  }>(
    "/api/auth/register",
    params,
  );
}

/** `rememberAccountEmail` — nakon odjave ostaje predispunjen email na /prijava (bez lozinke). */
export async function authLogout(rememberAccountEmail?: string | null): Promise<ApiResponse<unknown>> {
  const res = await apiPost<unknown>("/api/auth/logout", {});
  setStoredAuthToken(null);
  const em = String(rememberAccountEmail || "").trim().toLowerCase();
  if (em) setStoredLastLoginEmail(em);
  if (res.success) notifyAuthChanged();
  return res;
}

export async function authVerifyCode(params: { email: string; code: string }): Promise<ApiResponse<unknown>> {
  return apiPost<unknown>("/api/auth/verify-code", params);
}

export async function authResendVerification(email: string): Promise<ApiResponse<unknown>> {
  return apiPost<unknown>("/api/auth/resend-verification", { email });
}

export async function authForgotPassword(
  email: string,
  extra?: { username?: string },
): Promise<ApiResponse<{ message?: string; email_preview_url?: string }>> {
  return apiPost<{ message?: string; email_preview_url?: string }>("/api/auth/forgot-password", {
    email,
    username: extra?.username,
  });
}

export async function authResetPassword(params: {
  token: string;
  password: string;
}): Promise<ApiResponse<{ message?: string }>> {
  return apiPost<{ message?: string }>("/api/auth/reset-password", params);
}

export async function fetchAdminStats(): Promise<ApiResponse<unknown>> {
  return apiGet<unknown>("/api/admin/stats");
}

