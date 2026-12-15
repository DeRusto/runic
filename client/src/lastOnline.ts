const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const plural = (count: number, unit: string) =>
  `${count} ${unit}${count === 1 ? "" : "s"} ago`;

/** "3 hours ago" for a gap in milliseconds; "Just now" under a minute or for a future time. */
function agoText(gap: number) {
  if (gap < MINUTE) return "Just now";
  if (gap < HOUR) return plural(Math.floor(gap / MINUTE), "minute");
  if (gap < DAY) return plural(Math.floor(gap / HOUR), "hour");
  return plural(Math.floor(gap / DAY), "day");
}

/**
 * What the admin list shows for when an account was last online, and the exact time for
 * hover where there is one. An online player reads "Online now" whatever the stored time.
 */
export function lastOnlineText(
  account: { online: boolean; lastOnlineAt: string | null },
  now: number,
): { text: string; title?: string } {
  if (account.online) return { text: "Online now" };
  if (!account.lastOnlineAt) return { text: "Unknown" };
  const at = new Date(account.lastOnlineAt);
  return { text: agoText(now - at.getTime()), title: at.toLocaleString() };
}
