import type { Stamp } from "./lesson";

const KEY = "majestic.v1.";

export function progress(ids: readonly string[]): Map<string, Stamp> {
  const stamps = new Map<string, Stamp>();
  for (const id of ids) {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY + id) ?? "null") as Partial<Stamp> | null;
      if (typeof saved?.spoken === "boolean" && typeof saved.recalled === "boolean") stamps.set(id, saved as Stamp);
    } catch {
      // A private window keeps the path only while it is open.
    }
  }
  return stamps;
}

export function save(stamps: Map<string, Stamp>, id: string, stamp: Stamp) {
  stamps.set(id, stamp);
  try {
    localStorage.setItem(KEY + id, JSON.stringify(stamp));
  } catch {
    // This visit still works.
  }
}
