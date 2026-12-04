/**
 * Javni Node API (Render). U dev: "" → Vite proxy na 127.0.0.1:3000.
 * Zadana vrijednost kad build nema VITE_API_URL (npr. stari CI) — mora odgovarati deployanom Render servisu.
 */
export const DEFAULT_PRODUCTION_API = "https://mojput.onrender.com";

/** mojput.com je statični frontend. /api tamo vraća HTML, pa Google prijava nikad ne stigne do Nodea. */
export function resolveProductionApiBase(configured: string | undefined): string {
  const value = String(configured || "").trim().replace(/\/$/, "");
  if (!value) return DEFAULT_PRODUCTION_API;
  try {
    const host = new URL(value).hostname.toLowerCase();
    if (host === "mojput.com" || host === "www.mojput.com") return DEFAULT_PRODUCTION_API;
  } catch {
    return DEFAULT_PRODUCTION_API;
  }
  return value;
}

export const API_BASE_URL = import.meta.env.DEV
  ? ""
  : resolveProductionApiBase(import.meta.env.VITE_API_URL);
