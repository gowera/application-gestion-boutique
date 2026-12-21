import { Capacitor } from "@capacitor/core";

const KEY = "conetec:offline-unlocked";
const PROFILE_KEY = "conetec:offline-profile";
const PERSISTENT_PROFILE_KEY = "conetec:offline-profile:persistent";

export type OfflineProfile = { userId: string; email: string; roles: string[]; validatedAt?: string };

export function setOfflineUnlocked(profile: OfflineProfile): void {
  sessionStorage.setItem(KEY, "1");
  sessionStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  localStorage.setItem(`conetec:roles:${profile.userId}`, JSON.stringify(profile.roles));
  if (Capacitor.isNativePlatform()) {
    localStorage.setItem(PERSISTENT_PROFILE_KEY, JSON.stringify(profile));
  }
}

export function clearOfflineUnlocked(): void {
  sessionStorage.removeItem(KEY);
  sessionStorage.removeItem(PROFILE_KEY);
  localStorage.removeItem(PERSISTENT_PROFILE_KEY);
}

export function getOfflineProfile(): OfflineProfile | null {
  if (typeof window === "undefined") return null;
  const sessionProfile = sessionStorage.getItem(KEY) === "1"
    ? sessionStorage.getItem(PROFILE_KEY)
    : null;
  const storedProfile = sessionProfile
    ?? (Capacitor.isNativePlatform() ? localStorage.getItem(PERSISTENT_PROFILE_KEY) : null);
  try { return JSON.parse(storedProfile ?? "null") as OfflineProfile | null; } catch { return null; }
}

export function isOfflineUnlocked(): boolean {
  return Boolean(getOfflineProfile());
}