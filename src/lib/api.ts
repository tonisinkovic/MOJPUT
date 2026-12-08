import { API_BASE_URL } from "@/config/apiBase";
import { isLocalhostBrowser, localGuestHeaders } from "@/lib/adventLocalTest";

/**
 * Projekt nema strictNullChecks, pa `if (!res.success)` ne sužava uniju — zato i ApiOk nosi
 * opcionalne `message`/`code`, a server uz `data` često šalje i druga polja na vrhu (npr. `liked`).
 */
export type ApiOk<T> = {
  success: true;
  data?: T;
  user?: T;
  message?: string;
  code?: string;
  [extra: string]: unknown;
};
export type ApiErr = { success: false; message: string; code?: string };
export type ApiResponse<T> = ApiOk<T> | ApiErr;

const API_FETCH_TIMEOUT_MS = 22_000;
/** Jedan pokušaj pokriva buđenje Rendera. Drugi zahtjev nakon prekida samo produži čekanje. */
const API_WAKE_TIMEOUT_MS = 45_000;
const API_HEALTH_TIMEOUT_MS = API_WAKE_TIMEOUT_MS;
const API_SESSION_CHECK_TIMEOUT_MS = 8_000;

let lastHealthPingAt = 0;
const HEALTH_PING_COOLDOWN_MS = 45_000;

const AUTH_TOKEN_KEY = "mojput_bearer_token";
const LAST_LOGIN_EMAIL_KEY = "mojput_last_account_email";

export function getStoredLastLoginEmail(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const t = localStorage.getItem(LAST_LOGIN_EMAIL_KEY)?.trim().toLowerCase();
    return t || null;
  } catch {
    return null;
  }
}

/** Zadnji uspješno korišten email (bez lozinke) — predispunjavanje stranice za prijavu. */
export function setStoredLastLoginEmail(email: string | null): void {
  if (typeof window === "undefined") return;
  try {
    const n = email?.trim().toLowerCase();
    if (n) localStorage.setItem(LAST_LOGIN_EMAIL_KEY, n);
    else localStorage.removeItem(LAST_LOGIN_EMAIL_KEY);
  } catch {
    /* ignore */
  }
}

export function getStoredAuthToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredAuthToken(token: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (token) localStorage.setItem(AUTH_TOKEN_KEY, token);
    else localStorage.removeItem(AUTH_TOKEN_KEY);
  } catch {
    /* ignore */
  }
}

function withAuthHeaders(headers: Record<string, string>, reqPath = ""): Record<string, string> {
  const guest = localGuestHeaders();
  const localAdvent = reqPath.startsWith("/api/advent") && isLocalhostBrowser();
  if (localAdvent) return { ...headers, ...guest };
  const t = getStoredAuthToken();
  if (t) return { ...headers, ...guest, Authorization: `Bearer ${t}` };
  return { ...headers, ...guest };
}

/** Ne briši spremljeni JWT na 401 od prijave (pogrešna lozinka itd.). */
function shouldClearStoredTokenOn401(reqPath: string): boolean {
  const skip = ["/api/auth/login", "/api/auth/register", "/api/auth/google", "/api/schools/login"];
  return !skip.some((p) => reqPath.startsWith(p));
}

function messageFromJson(json: unknown): string {
  if (json && typeof json === "object" && "message" in json) {
    const m = (json as { message?: unknown }).message;
    return typeof m === "string" ? m.trim() : "";
  }
  return "";
}

function codeFromJson(json: unknown): string | undefined {
  if (json && typeof json === "object" && "code" in json) {
    const c = (json as { code?: unknown }).code;
    return typeof c === "string" ? c : undefined;
  }
  return undefined;
}

function formatHttpError(res: Response, json: unknown, rawText: string, reqPath: string): string {
  const fromApi = messageFromJson(json);
  if (fromApi) return fromApi;
  if (!res.ok && rawText && !rawText.trim().startsWith("{")) {
    const base =
      `Greška (${res.status}). Odgovor nije JSON (obično HTML) — API poziv vjerojatno ne stiže do Node backenda. ` +
      `U produkciji VITE_API_URL pri buildu mora biti puni URL API-ja (npr. https://mojput.onrender.com), ne samo adresa statičkog frontenda. ` +
      `Lokalno pokreni npm run dev:full (Vite + server.cjs).`;
    if (res.status === 404 && reqPath.startsWith("/api/auth/")) {
      return (
        base +
        ` Za novije rute (npr. zaboravljena lozinka) napravi redeploy API-ja ako je već ispravan URL.`
      );
    }
    return base;
  }
  return `Greška (${res.status}).`;
}

async function parseJson<T>(res: Response, reqPath: string): Promise<ApiResponse<T>> {
  const text = await res.text();
  let json: unknown = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    return {
      success: false,
      message: formatHttpError(res, {}, text, reqPath),
    };
  }
  if (!res.ok) {
    const localAdvent = reqPath.startsWith("/api/advent") && isLocalhostBrowser();
    if (res.status === 401 && shouldClearStoredTokenOn401(reqPath) && !localAdvent) {
      setStoredAuthToken(null);
    }
    const msg = formatHttpError(res, json, text, reqPath);
    const code = codeFromJson(json);
    const errBody = json as Record<string, unknown>;
    const data = errBody?.data;
    return {
      success: false,
      message: msg,
      code,
      ...(data !== undefined ? { data: data as T } : {}),
    };
  }
  const body = json as Record<string, unknown>;
  if (body && typeof body === "object" && body.success === undefined && ("user" in body || "data" in body)) {
    return { ...body, success: true } as ApiResponse<T>;
  }
  return json as ApiResponse<T>;
}

function isAbortError(err: unknown): boolean {
  return (
    (err instanceof DOMException && err.name === "AbortError") ||
    (err instanceof Error && err.name === "AbortError")
  );
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs = API_FETCH_TIMEOUT_MS): Promise<Response> {
  const waitMs = timeoutMs ?? API_FETCH_TIMEOUT_MS;
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), waitMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    window.clearTimeout(timeoutId);
  }
}

/** U produkciji jedan duži rok. Brz odgovor i dalje stigne odmah; nema drugog kruga koji zatrpa server. */
async function fetchApi(url: string, init: RequestInit, timeoutMs = API_FETCH_TIMEOUT_MS): Promise<Response> {
  const requested = timeoutMs ?? API_FETCH_TIMEOUT_MS;
  const waitMs = import.meta.env.DEV ? requested : Math.max(requested, API_WAKE_TIMEOUT_MS);
  return fetchWithTimeout(url, init, waitMs);
}

function networkErrorMessage(err: unknown): string {
  if (isAbortError(err)) {
    return "API ne odgovara na vrijeme. Pričekaj trenutak i pokušaj ponovno.";
  }
  return "Server nije dostupan. Provjeri je li API pokrenut (mojput.onrender.com).";
}

const inflightGet = new Map<string, Promise<ApiResponse<unknown>>>();

export async function apiGet<T>(url: string, options?: { timeoutMs?: number }): Promise<ApiResponse<T>> {
  const existing = inflightGet.get(url);
  if (existing) return existing as Promise<ApiResponse<T>>;
  const request = (async (): Promise<ApiResponse<T>> => {
    try {
      const res = await fetchApi(
        `${API_BASE_URL}${url}`,
        {
          method: "GET",
          credentials: "include",
          headers: withAuthHeaders({ Accept: "application/json" }, url),
        },
        options?.timeoutMs,
      );
      return parseJson<T>(res, url);
    } catch (err) {
      return { success: false, message: networkErrorMessage(err), code: "NETWORK_ERROR" };
    }
  })();
  inflightGet.set(url, request);
  try {
    return await request;
  } finally {
    if (inflightGet.get(url) === request) inflightGet.delete(url);
  }
}

export async function apiPost<T>(
  url: string,
  body: unknown,
  options?: { timeoutMs?: number },
): Promise<ApiResponse<T>> {
  try {
    const res = await fetchApi(
      `${API_BASE_URL}${url}`,
      {
        method: "POST",
        credentials: "include",
        headers: withAuthHeaders({
          "Content-Type": "application/json",
          Accept: "application/json",
        }, url),
        body: JSON.stringify(body),
      },
      options?.timeoutMs,
    );
    return parseJson<T>(res, url);
  } catch (err) {
    return { success: false, message: networkErrorMessage(err), code: "NETWORK_ERROR" };
  }
}

/**
 * Kviz POST bez CORS preflighta: text/plain + __token u bodyju (bez Authorization headera).
 * Na Render free tieru OPTIONS inače često traje 3–10 s po odgovoru.
 */
export async function apiPostAdventFast<T>(
  url: string,
  body: unknown,
  options?: { timeoutMs?: number },
): Promise<ApiResponse<T>> {
  if (import.meta.env.DEV) {
    return apiPost<T>(url, body, options);
  }
  try {
    const token = getStoredAuthToken();
    const payload =
      token && body && typeof body === "object" && !Array.isArray(body)
        ? { ...(body as Record<string, unknown>), __token: token }
        : body;
    const res = await fetchWithTimeout(
      `${API_BASE_URL}${url}`,
      {
        method: "POST",
        credentials: "omit",
        headers: {
          "Content-Type": "text/plain;charset=UTF-8",
          Accept: "application/json",
        },
        body: JSON.stringify(payload ?? {}),
      },
      options?.timeoutMs ?? 18_000,
    );
    return parseJson<T>(res, url);
  } catch (err) {
    return { success: false, message: networkErrorMessage(err), code: "NETWORK_ERROR" };
  }
}

export async function apiPatch<T>(url: string, body: unknown): Promise<ApiResponse<T>> {
  try {
    const res = await fetchApi(`${API_BASE_URL}${url}`, {
      method: "PATCH",
      credentials: "include",
      headers: withAuthHeaders({
        "Content-Type": "application/json",
        Accept: "application/json",
      }, url),
      body: JSON.stringify(body),
    });
    return parseJson<T>(res, url);
  } catch (err) {
    return { success: false, message: networkErrorMessage(err), code: "NETWORK_ERROR" };
  }
}

export async function apiPut<T>(url: string, body: unknown): Promise<ApiResponse<T>> {
  try {
    const res = await fetchApi(`${API_BASE_URL}${url}`, {
      method: "PUT",
      credentials: "include",
      headers: withAuthHeaders({
        "Content-Type": "application/json",
        Accept: "application/json",
      }, url),
      body: JSON.stringify(body),
    });
    return parseJson<T>(res, url);
  } catch (err) {
    return { success: false, message: networkErrorMessage(err), code: "NETWORK_ERROR" };
  }
}

/** Probudi Render API (free tier „spava”) — ne blokira UI. */
export function warmupApiHealth(force = false): void {
  if (import.meta.env.DEV) return;
  const now = Date.now();
  if (!force && now - lastHealthPingAt < HEALTH_PING_COOLDOWN_MS) return;
  lastHealthPingAt = now;
  void fetchApi(
    `${API_BASE_URL}/api/health`,
    { method: "GET", credentials: "omit" },
    API_HEALTH_TIMEOUT_MS,
  ).catch(() => {
    /* tiho — sljedeći auth poziv pokušat će ponovno */
  });
}

let lastAdventWarmAt = 0;
const ADVENT_WARM_COOLDOWN_MS = 4_000;

/**
 * Probudi Render + Postgres (za razliku od /api/health koji ne dira bazu).
 * Tijekom kviza sprječava 5–10 s „hladni” answer.
 */
export function warmupAdventDb(force = false): void {
  if (import.meta.env.DEV) return;
  const now = Date.now();
  if (!force && now - lastAdventWarmAt < ADVENT_WARM_COOLDOWN_MS) return;
  lastAdventWarmAt = now;
  void fetchApi(
    `${API_BASE_URL}/api/advent/warm`,
    { method: "GET", credentials: "omit" },
    API_HEALTH_TIMEOUT_MS,
  ).catch(() => {
    /* tiho */
  });
}

export async function apiDelete<T>(url: string): Promise<ApiResponse<T>> {
  try {
    const res = await fetchApi(`${API_BASE_URL}${url}`, {
      method: "DELETE",
      credentials: "include",
      headers: withAuthHeaders({ Accept: "application/json" }, url),
    });
    return parseJson<T>(res, url);
  } catch (err) {
    return { success: false, message: networkErrorMessage(err), code: "NETWORK_ERROR" };
  }
}

export { API_SESSION_CHECK_TIMEOUT_MS };
