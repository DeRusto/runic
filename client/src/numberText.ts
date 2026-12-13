// No imports, so a page can use these without loading the game's windows (the admin page does).

/** A slot's count of coins in short form: `999`, `12K`, `3.4M` (village spec §3). */
export const shortCount = (count: number) =>
  count < 1e3
    ? String(count)
    : count < 1e6
      ? `${Math.floor(count / 1e3)}K`
      : `${Math.floor(count / 1e5) / 10}M`;

/** A skill bar's tooltip, with thousands separated by commas, as in "12,345 XP" (spec §5). */
export const xpTip = (xp: number) => `${xp.toLocaleString("en")} XP`;
