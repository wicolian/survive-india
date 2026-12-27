/** The two questions of a first visit: what do you speak, and which city? Shared by the front page and the game. */
const kept = (key: string): unknown => JSON.parse(localStorage.getItem(`street.${key}`) ?? "null");

/** Only somebody who has picked nothing yet, and who did not follow a link to one line or one page, is asked. */
export function asksFirst(at: { search: string; hash: string } = location): boolean {
  if (at.hash || /[?&](line|watch|ride|key)\b/.test(at.search)) return false;
  try {
    return !["ui", "scene", "first"].some(kept);
  } catch {
    return false; // Nothing can be kept here, so the question would come back each time.
  }
}

export function keep(key: "ui" | "scene" | "first", value: unknown): void {
  try {
    localStorage.setItem(`street.${key}`, JSON.stringify(value));
  } catch { /* Private mode: it is asked again next time. */ }
}

/** The city of the last ride, for the next visit. */
export function lastScene(): string | null {
  try {
    const id = kept("scene");
    return typeof id === "string" ? id : null;
  } catch {
    return null;
  }
}
