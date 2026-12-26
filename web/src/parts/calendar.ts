/** One entry for the calendar of the player: a link for Google Calendar, or a file for all the others. Nothing is sent from here. */
export interface Entry {
  title: string;
  details: string;
  url?: string;
  from: Date;
  minutes: number;
}

const two = (n: number) => String(n).padStart(2, "0");
const stamp = (t: Date) => `${t.getUTCFullYear()}${two(t.getUTCMonth() + 1)}${two(t.getUTCDate())}T${two(t.getUTCHours())}${two(t.getUTCMinutes())}00Z`;
const until = (e: Entry) => new Date(e.from.getTime() + e.minutes * 60_000);

export const googleEntry = (e: Entry) =>
  `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: "TEMPLATE", text: e.title, dates: `${stamp(e.from)}/${stamp(until(e))}`, details: e.details })}`;

/** In a calendar file a comma, a semicolon and a backslash in a text need a backslash. */
const plain = (text: string) => text.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");

export const entryFile = (e: Entry, now = new Date()) =>
  [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Survive India//EN", "BEGIN:VEVENT", `UID:${stamp(e.from)}@survive.kelashik.in`, `DTSTAMP:${stamp(now)}`,
    `DTSTART:${stamp(e.from)}`, `DTEND:${stamp(until(e))}`, `SUMMARY:${plain(e.title)}`, `DESCRIPTION:${plain(e.details)}`, ...(e.url ? [`URL:${e.url}`] : []),
    "BEGIN:VALARM", "TRIGGER:PT0M", "ACTION:DISPLAY", `DESCRIPTION:${plain(e.title)}`, "END:VALARM", "END:VEVENT", "END:VCALENDAR", "",
  ].join("\r\n");

export function saveEntry(e: Entry, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([entryFile(e)], { type: "text/calendar" }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}
