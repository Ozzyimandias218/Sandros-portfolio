/**
 * Formatting helpers for Tbilisi local time and safe config URL handling.
 */

const TBILISI_TIME_FORMATTER = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Tbilisi',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

const TBILISI_SHORT_FORMATTER = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Tbilisi',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

/** Returns current wall-clock time in Tbilisi (HH:MM:SS or HH:MM). */
export function formatTbilisiTime(date: Date, includeSeconds = true): string {
  return includeSeconds
    ? TBILISI_TIME_FORMATTER.format(date)
    : TBILISI_SHORT_FORMATTER.format(date);
}

/**
 * Detects unedited placeholder tokens like YOUR_LINKEDIN_URL or empty links
 * so clicks can surface a clear inline hint instead of opening a broken URL.
 */
export function isPlaceholderUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed || trimmed === '#') return true;
  if (/^YOUR_[A-Z0-9_]+$/i.test(trimmed)) return true;
  return !/^(https?:\/\/|mailto:)/i.test(trimmed);
}
