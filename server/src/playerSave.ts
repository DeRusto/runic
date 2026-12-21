import { respawnTile, siteId, type TileKind } from "@runic/shared";
import type { GatheringSites } from "./gatheringSites.ts";
import { ArraySchema } from "@colyseus/schema";
import {
  abilitySlotsOf,
  BANK_SLOTS,
  maxPrayerPoints,
  EMPTY_SLOT,
  GEAR_SLOTS,
  gearCountField,
  STACKING_GEAR_SLOTS,
  wornCountOf,
  INVENTORY_SLOTS,
  QUEST_DONE,
  STARTING_HEALTH,
  STARTING_HITPOINTS_XP,
  SKILLS,
  STARTING_PINNED_SKILLS,
  type Tile,
} from "@runic/shared";
import { getTableColumns } from "drizzle-orm";
import { players } from "./schema.ts";
import type { PlayerSave } from "./saves.ts";
import { maxHealthTotal } from "./worldContext.ts";
import { Equipment, Player, Shortcuts, Skills } from "./worldState.ts";

/** Every column of the save, so a new column is saved without touching this file. */
const SAVED_FIELDS = Object.keys(getTableColumns(players)).filter(
  (field) => field !== "accountId",
) as (keyof PlayerSave)[];

type SkillField = (typeof SKILLS)[number][1];
const SKILL_FIELDS = new Set<string>(SKILLS.map(([, field]) => field));
const EQUIPMENT_FIELDS = new Set<string>([
  ...GEAR_SLOTS,
  ...STACKING_GEAR_SLOTS.map(gearCountField),
]);

/** The child schema of the synced player that holds a save column, or undefined for one the player holds itself (#349). */
const childHolding = (field: string) =>
  SKILL_FIELDS.has(field)
    ? "skills"
    : EQUIPMENT_FIELDS.has(field)
      ? "equipment"
      : field === "abilitySlots"
        ? "shortcuts"
        : undefined;

/** Every skill at 0 experience. */
export const NO_EXPERIENCE = Object.fromEntries(
  SKILLS.map(([, field]) => [field, 0]),
) as Record<SkillField, number>;

/** A new account's save, standing on `tile`. */
export const newSave = (tile: Tile): PlayerSave => ({
  ...tile,
  ...NO_EXPERIENCE,
  hitpointsXp: STARTING_HITPOINTS_XP,
  health: STARTING_HEALTH,
  prayerPoints: maxPrayerPoints(0),
  inventory: Array<string>(INVENTORY_SLOTS).fill(EMPTY_SLOT),
  body: "leafTunic",
  legs: "brownPants",
  feet: "burlapBoots",
});

/** Inventory and bank slots with the defaults used when loading older saves. */
export function savedItemSlots(save: PlayerSave) {
  const items = [...save.inventory];
  const bankItems = Array.from(
    { length: Math.max(BANK_SLOTS, save.bank?.length ?? 0) },
    (_, slot) => save.bank?.[slot] ?? EMPTY_SLOT,
  );
  return {
    inventory: {
      items,
      // Before counts were saved, each filled inventory slot held one item.
      counts: items.map((item, slot) =>
        item === EMPTY_SLOT ? 0 : save.inventoryCounts?.[slot] || 1,
      ),
    },
    bank: {
      items: bankItems,
      counts: bankItems.map((_, slot) => save.bankCounts?.[slot] ?? 0),
    },
  };
}

/** A save's fields as the synced player holds them, filling in what older saves lack.
 * The quest record is excluded: it isn't a synced field — the player holds the quest ids
 * with the stages parallel (#231), and whoever builds the player reads it from the save. */
export function syncedOf(save: PlayerSave) {
  const {
    inventory: _inventory,
    inventoryCounts: _inventoryCounts,
    pinnedSkills = STARTING_PINNED_SKILLS,
    abilitySlots,
    tools = [],
    prayerXp = 0,
    prayerPoints = maxPrayerPoints(prayerXp),
    riggedShortcuts = [],
    combatSpell = "",
    bank: _bank,
    bankCounts: _bankCounts,
    quests: questProgress = {},
    ...fields
  } = save;
  const { inventory, bank } = savedItemSlots(save);
  void questProgress;
  return {
    ...fields,
    prayerXp,
    prayerPoints,
    combatSpell,
    // A worn weapon from before slot counts is one; an empty slot holds none (Ranged spec §2).
    ...Object.fromEntries(
      STACKING_GEAR_SLOTS.map((slot) => [
        gearCountField(slot),
        wornCountOf(fields, slot),
      ]),
    ),
    pinnedSkills: new ArraySchema(...pinnedSkills),
    abilitySlots: new ArraySchema(...abilitySlotsOf(abilitySlots)),
    tools: new ArraySchema(...tools),
    riggedShortcuts: new ArraySchema(...riggedShortcuts),
    inventory: new ArraySchema(...inventory.items),
    inventoryCounts: new ArraySchema(...inventory.counts),
    bank: new ArraySchema(...bank.items),
    bankCounts: new ArraySchema(...bank.counts),
  };
}

/** The synced player holding these fields, as `syncedOf` gives them: the experience goes into its skills and the worn gear into its equipment (#349). */
export function syncedPlayerOf(
  fields: ReturnType<typeof syncedOf>,
): InstanceType<typeof Player> {
  const heldBy = (child: ReturnType<typeof childHolding>) =>
    Object.fromEntries(
      Object.entries(fields).filter(([field]) => childHolding(field) === child),
    );
  return Object.assign(new Player(), heldBy(undefined), {
    skills: Object.assign(new Skills(), heldBy("skills")),
    shortcuts: Object.assign(new Shortcuts(), heldBy("shortcuts")),
    equipment: Object.assign(new Equipment(), heldBy("equipment")),
  });
}

/** Builds the synced player at login, with derived health and the quest list. */
export function playerFromSave(
  save: PlayerSave,
  username: string,
): InstanceType<typeof Player> {
  const fields = syncedOf(save);
  const maxHealth = maxHealthTotal(fields);
  const questProgress = save.quests ?? {};
  return Object.assign(syncedPlayerOf(fields), {
    username,
    maxHealth,
    // A Fortitude potion can leave saved health above the normal maximum.
    health: Math.min(fields.health, maxHealth),
    quests: new ArraySchema(...Object.keys(questProgress)),
    questStages: new ArraySchema(
      ...Object.values(questProgress).map(({ stage }) => stage),
    ),
  });
}

/** What to write to the database for this player: every column, read from the synced player, its skills and its equipment.
 * A quest's synced ids and stages become the progress record the save holds (#231); the caller
 * that knows the unsynced state adds each quest's repeat turn-ins. */
export function saveOf(player: InstanceType<typeof Player>): PlayerSave {
  const saved = Object.fromEntries(
    SAVED_FIELDS.map((field) => {
      const child = childHolding(field);
      // Indexed by name: every column is a field of the player or of the child that holds it.
      const holder = (child ? player[child] : player) as unknown as Record<
        string,
        unknown
      >;
      const value = holder[field];
      return [field, value instanceof ArraySchema ? [...value] : value];
    }),
  ) as Record<string, unknown>;
  if (Array.isArray(saved.quests)) {
    saved.quests = Object.fromEntries(
      (saved.quests as string[]).map((quest, at) => [
        quest,
        { stage: (player.questStages[at] as string) ?? QUEST_DONE },
      ]),
    );
  }
  return saved as unknown as PlayerSave;
}

/** Chooses a walkable login tile without changing the rest of the save. */
export function loginSave(
  tiles: TileKind[][],
  sites: GatheringSites,
  saved: PlayerSave | undefined,
): PlayerSave {
  const respawn = respawnTile(tiles);
  if (!saved) return newSave(respawn);
  const tile = tiles[saved.y]?.[saved.x];
  // A saved position in a pen has no running duel on login.
  if (tile?.duelPen !== undefined) {
    const y = tiles.findIndex((row) => row.some((tile) => tile.arenaGate));
    if (y >= 0)
      return { ...saved, x: tiles[y]!.findIndex((tile) => tile.arenaGate), y };
  }
  if (tile && !tile.blocks) return saved;
  // A pooled site may have come back on the spot they logged out on.
  const nearest = sites.has(siteId(saved))
    ? sites.nearestPastSites(saved)
    : undefined;
  return { ...saved, ...(nearest ?? respawn) };
}
