import {
  abilitySlotsOf,
  PRAYER_POINTS_PER_LEVEL,
  SKILLS,
  STARTING_KNIGHT_COLOR,
  STARTING_PINNED_SKILLS,
  STARTING_SKIN_TONE,
  STARTING_RANGED_STANCE,
  STARTING_STANCE,
  type DuelOptions,
  type TradeOfferEntry,
  type KnightColor,
  type QuestProgress,
  type RangedStance,
  type SkinTone,
  type Stance,
} from "@runic/shared";
import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";

export const accounts = sqliteTable("accounts", {
  id: integer().primaryKey({ autoIncrement: true }),
  username: text().notNull().unique(),
  usernameLower: text("username_lower").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  cutOff: integer("cut_off", { mode: "boolean" }).notNull().default(false),
  /** May use the admin dashboard. Only the admin CLI grants or revokes it. */
  isAdmin: integer("is_admin", { mode: "boolean" }).notNull().default(false),
  /** A token carrying any other number was issued before the last password reset. */
  tokenVersion: integer("token_version").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
  /** When the account last joined or left the world; null for one from before this was recorded. */
  lastOnlineAt: integer("last_online_at", { mode: "timestamp_ms" }),
});

type XpField = (typeof SKILLS)[number][1];
/** The skills the first save had that are still trained: their columns came before any default, so they have none. */
const FOUNDING_SKILLS = [
  "defenseXp",
  "herblawXp",
  "hitpointsXp",
] as const satisfies XpField[];
type FoundingField = (typeof FOUNDING_SKILLS)[number];
const xpColumn = (field: XpField) =>
  integer(
    field.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`),
  ).notNull();
const laterXpColumn = (field: XpField) => xpColumn(field).default(0);
/** One experience column per skill, so a new row in `SKILLS` only needs `db:generate`. */
const XP_COLUMNS = Object.fromEntries(
  SKILLS.map(([, field]) => [
    field,
    (FOUNDING_SKILLS as readonly XpField[]).includes(field)
      ? xpColumn(field)
      : laterXpColumn(field),
  ]),
) as Record<FoundingField, ReturnType<typeof xpColumn>> &
  Record<Exclude<XpField, FoundingField>, ReturnType<typeof laterXpColumn>>;

/** One row per account that has ever been saved; no row means a new account. */
export const players = sqliteTable("players", {
  accountId: integer("account_id")
    .primaryKey()
    .references(() => accounts.id),
  ...XP_COLUMNS,
  x: integer().notNull(),
  y: integer().notNull(),
  health: integer().notNull(),
  prayerPoints: integer("prayer_points")
    .notNull()
    .default(PRAYER_POINTS_PER_LEVEL),
  inventory: text({ mode: "json" }).notNull().$type<string[]>(),
  // Every column below has a default, so a row from before them needs no conversion (spec D9).
  /** The fraction of a point of Mastery not yet earned, so small gains add up. */
  masteryHundredths: integer("mastery_hundredths").notNull().default(0),
  /** Parallel to `inventory`. A filled slot with no count is a stack of 1. */
  inventoryCounts: text("inventory_counts", { mode: "json" })
    .notNull()
    .$type<number[]>()
    .default([]),
  weapon: text().notNull().default(""),
  shield: text().notNull().default(""),
  head: text().notNull().default(""),
  body: text().notNull().default(""),
  legs: text().notNull().default(""),
  hands: text().notNull().default(""),
  feet: text().notNull().default(""),
  cape: text().notNull().default(""),
  neck: text().notNull().default(""),
  ring: text().notNull().default(""),
  /** The arrows in the ammo slot, or "" (Ranged spec §2). */
  ammo: text().notNull().default(""),
  /** How many the weapon slot holds. A worn weapon with no count is 1, as every save from before counts had (Ranged spec §2). */
  weaponCount: integer("weapon_count").notNull().default(0),
  /** How many arrows the ammo slot holds (Ranged spec §2). */
  ammoCount: integer("ammo_count").notNull().default(0),
  tools: text({ mode: "json" }).notNull().$type<string[]>().default([]),
  pinnedSkills: text("pinned_skills", { mode: "json" })
    .notNull()
    .$type<string[]>()
    .default(STARTING_PINNED_SKILLS),
  /** The ten saved ability bar entries, with "" for an empty slot (Magic spec §11). */
  abilitySlots: text("ability_slots", { mode: "json" })
    .notNull()
    .$type<string[]>()
    .default(abilitySlotsOf()),
  /** Like `inventory`, but `BANK_SLOTS` long once a player has logged in since the bank came (village spec §6). */
  bank: text({ mode: "json" }).notNull().$type<string[]>().default([]),
  /** Parallel to `bank`. */
  bankCounts: text("bank_counts", { mode: "json" })
    .notNull()
    .$type<number[]>()
    .default([]),
  /** Each started quest's progress, keyed by quest id (#231). */
  quests: text({ mode: "json" })
    .notNull()
    .$type<Record<string, QuestProgress>>()
    .default({}),
  /** The quest points finished quests have awarded (#231). */
  questPoints: integer("quest_points").notNull().default(0),
  /** Whether the player knows the veins' strange material for rune essence, taught by Odo's second quest (#232). */
  identifiesEssence: integer("identifies_essence", { mode: "boolean" })
    .notNull()
    .default(false),
  /** Where melee experience goes (melee rework spec §3). */
  stance: text().notNull().$type<Stance>().default(STARTING_STANCE),
  /** Where ranged experience goes; a save from before Ranged's stances starts Steady (Ranged spec §6). */
  rangedStance: text("ranged_stance")
    .notNull()
    .$type<RangedStance>()
    .default(STARTING_RANGED_STANCE),
  /** The combat spell a staff casts, or ""; a save from before casting has none picked (Magic spec §5). */
  combatSpell: text("combat_spell").notNull().default(""),
  /** The color of the player's Knight; a save from before colors keeps the model's own Crimson. */
  knightColor: text("knight_color")
    .notNull()
    .$type<KnightColor>()
    .default(STARTING_KNIGHT_COLOR),
  /** The skin tone of the player's Knight; a save from before skin tones keeps the model's own Fair. */
  skinTone: text("skin_tone")
    .notNull()
    .$type<SkinTone>()
    .default(STARTING_SKIN_TONE),
  /** The shortcuts this player has rigged with a rope, in the order rigged (Agility spec §3). */
  riggedShortcuts: text("rigged_shortcuts", { mode: "json" })
    .notNull()
    .$type<string[]>()
    .default([]),
});

/**
 * One row per name on a player's list, `listedId` being the name's account. Adding is
 * one-sided, so the listed account gets no row back. `name: string`, not a literal, gives
 * both tables one type, so the code over them is written once.
 */
const socialList = (name: string, listedColumn: string) =>
  sqliteTable(
    name,
    {
      accountId: integer("account_id")
        .notNull()
        .references(() => accounts.id),
      listedId: integer(listedColumn)
        .notNull()
        .references(() => accounts.id),
    },
    // The key leads with accountId, so finding who lists an account needs its own index.
    (table) => [
      primaryKey({ columns: [table.accountId, table.listedId] }),
      index(`${name}_${listedColumn}_idx`).on(table.listedId),
    ],
  );

export const friends = socialList("friends", "friend_id");
/** Ignoring is silent too: the ignored player is never told. */
export const ignores = socialList("ignores", "ignored_id");

/** One record per completed trade. The final confirmer goes in accountId. */
export const trades = sqliteTable(
  "trades",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    tradedAt: integer("traded_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
    accountId: integer("account_id")
      .notNull()
      .references(() => accounts.id),
    otherAccountId: integer("other_account_id")
      .notNull()
      .references(() => accounts.id),
    offer: text({ mode: "json" }).notNull().$type<TradeOfferEntry[]>(),
    otherOffer: text("other_offer", { mode: "json" })
      .notNull()
      .$type<TradeOfferEntry[]>(),
  },
  // Each side's newest-first lookup in the admin drawer reads one of these.
  (table) => [
    index("trades_account_id_idx").on(
      table.accountId,
      table.tradedAt,
      table.id,
    ),
    index("trades_other_account_id_idx").on(
      table.otherAccountId,
      table.tradedAt,
      table.id,
    ),
  ],
);

/** One held stake per entrant, including an empty stake. */
export const duelStakes = sqliteTable("duel_stakes", {
  accountId: integer("account_id")
    .primaryKey()
    .references(() => accounts.id),
  opponentAccountId: integer("opponent_account_id")
    .notNull()
    .references(() => accounts.id),
  stake: text({ mode: "json" }).notNull().$type<TradeOfferEntry[]>(),
});

/** One finished duel, logged for admins (#478). `winnerAccountId` is null for a draw. */
export const duels = sqliteTable(
  "duels",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    endedAt: integer("ended_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
    accountId: integer("account_id")
      .notNull()
      .references(() => accounts.id),
    opponentAccountId: integer("opponent_account_id")
      .notNull()
      .references(() => accounts.id),
    stake: text({ mode: "json" }).notNull().$type<TradeOfferEntry[]>(),
    opponentStake: text("opponent_stake", { mode: "json" })
      .notNull()
      .$type<TradeOfferEntry[]>(),
    options: text({ mode: "json" }).notNull().$type<DuelOptions>(),
    result: text().notNull().$type<"win" | "draw" | "forfeit" | "voided">(),
    winnerAccountId: integer("winner_account_id").references(() => accounts.id),
  },
  // Each side's newest-first lookup in the admin drawer reads one of these.
  (table) => [
    index("duels_account_id_idx").on(table.accountId, table.endedAt, table.id),
    index("duels_opponent_account_id_idx").on(
      table.opponentAccountId,
      table.endedAt,
      table.id,
    ),
  ],
);
