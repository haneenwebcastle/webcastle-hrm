/**
 * Deterministic date/time formatting for anything that can render on the server.
 *
 * Why this exists: `new Date(x).toLocaleDateString()` with no locale argument
 * resolves the locale from the RUNTIME. On the server that's Node's ICU default;
 * in the browser it's the user's locale. They disagree — the same instant
 * rendered as "21/08/2026" during SSR and "21/8/2026" after hydration — and
 * React responds by throwing away the whole subtree and re-rendering it.
 *
 * That's not a cosmetic warning. It means the server HTML for that branch is
 * discarded, and in a table it can flash or reorder. It also fills the console
 * with noise that hides real errors, which is how it went unnoticed here.
 *
 * So the locale is PINNED. en-GB gives the day/month/year order these tenants
 * expect (matching the Indian convention) and, critically, produces the same
 * string on both sides of hydration.
 *
 * Use these instead of the bare `toLocale*` methods in any component that is not
 * strictly client-only. If you genuinely want the viewer's own locale, that value
 * cannot be rendered during SSR at all — read it after mount.
 */

/** Pinned so server and client agree. Not the user's locale, deliberately — see above. */
const LOCALE = "en-GB";

const toDate = (value: string | number | Date): Date | null => {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

/** "21/08/2026". Returns the fallback for an unparseable value rather than "Invalid Date". */
export const formatDate = (value: string | number | Date | null | undefined, fallback = "—"): string => {
  if (value === null || value === undefined) return fallback;
  const date = toDate(value);
  return date ? date.toLocaleDateString(LOCALE) : fallback;
};

/** "21/08/2026, 14:23". */
export const formatDateTime = (
  value: string | number | Date | null | undefined,
  fallback = "—"
): string => {
  if (value === null || value === undefined) return fallback;
  const date = toDate(value);
  if (!date) return fallback;
  return date.toLocaleString(LOCALE, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
};

/** "14:23". */
export const formatTime = (value: string | number | Date | null | undefined, fallback = "—"): string => {
  if (value === null || value === undefined) return fallback;
  const date = toDate(value);
  if (!date) return fallback;
  return date.toLocaleTimeString(LOCALE, { hour: "2-digit", minute: "2-digit", hour12: false });
};

/** "21 Aug 2026" — for places where the month name reads better than digits. */
export const formatDateLong = (
  value: string | number | Date | null | undefined,
  fallback = "—"
): string => {
  if (value === null || value === undefined) return fallback;
  const date = toDate(value);
  if (!date) return fallback;
  return date.toLocaleDateString(LOCALE, { day: "numeric", month: "short", year: "numeric" });
};
