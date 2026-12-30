/* format -- how the ocean says a weight, a count and an age out loud. */
export function fmtBytes(n) {
  if (n < 1024) return n + " B";
  const u = ["KB", "MB", "GB", "TB"]; let i = -1, v = n;
  while (v >= 1024 && i < 3) { v /= 1024; i++; }
  return (v < 10 ? v.toFixed(1) : Math.round(v)) + " " + u[i];
}
export const fmtCount = n => n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1) + "k" : String(n);

const ago = (n, w) => n + " " + w + (n === 1 ? "" : "s") + " ago";
export function relAge(days) {
  if (days < 0.0007) return "just now";
  if (days < 0.042) return ago(Math.max(1, Math.round(days * 1440)), "min");
  if (days < 1) return ago(Math.max(1, Math.round(days * 24)), "hour");
  if (days < 2) return "yesterday";
  if (days < 30) return ago(Math.round(days), "day");
  if (days < 365) return ago(Math.max(1, Math.round(days / 30)), "month");
  return ago(Math.max(1, Math.round(days / 365)), "year");
}
