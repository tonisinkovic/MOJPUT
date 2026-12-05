import { notifyAuthChanged, userFromAuthMe, type AuthUser } from "@/lib/auth";
import { updateProfile } from "@/lib/profileApi";

export const ADVENT_DISPLAY_NAME_CHANGED = "advent-display-name-changed";
export const ADVENT_DISPLAY_NAME_MAX = 40;

export function normalizeDisplayName(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

export function displayNameError(value: string): string {
  const name = normalizeDisplayName(value);
  if (name.length < 2) return "Ime treba imati barem 2 znaka.";
  if (name.length > ADVENT_DISPLAY_NAME_MAX) return `Ime može imati najviše ${ADVENT_DISPLAY_NAME_MAX} znakova.`;
  return "";
}

export async function saveDisplayName(
  value: string,
): Promise<{ ok: true; user: AuthUser } | { ok: false; message: string }> {
  const name = normalizeDisplayName(value);
  const error = displayNameError(name);
  if (error) return { ok: false, message: error };
  const res = await updateProfile({ username: name });
  if (!res.success) return { ok: false, message: res.message || "Ime nije spremljeno." };
  const user = userFromAuthMe(res);
  if (!user) return { ok: false, message: "Ime nije spremljeno." };
  notifyAuthChanged();
  window.dispatchEvent(new CustomEvent(ADVENT_DISPLAY_NAME_CHANGED));
  return { ok: true, user };
}
