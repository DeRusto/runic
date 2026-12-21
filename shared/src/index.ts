import type { DuelOption, DuelOptions } from "./duel.ts";
import type { TradeOfferEntry } from "./trade.ts";
import type { GatheringSkill, GatheringVerb } from "./gathering.ts";
import type { VillagerId } from "./dialogue.ts";
import type { ItemId } from "./items.ts";
import type { PotionId } from "./potions.ts";
import type { StationKind } from "./stations.ts";
import type { StallKind } from "./stalls.ts";
import type { StrongboxKind } from "./strongboxes.ts";

export const SERVER_PORT = 2567;
export const WORLD_ROOM = "world";

/** The walk intent's message type; its payload is the clicked Tile. */
export const WALK_INTENT = "walk";
/** The target intent's message type; its payload is the clicked enemy's id in state. */
export const TARGET_INTENT = "target";
/** The attack player intent's message type, for Attack on the player menu; its payload is the other player's session id (#472). */
export const ATTACK_PLAYER_INTENT = "attackPlayer";
/** The make intent's message type; its payload is `{ item, all }`, with `all` false for Make 1. */
export const MAKE_INTENT = "make";
/**
 * The visit intent's message type, for clicking a villager; its payload is `{ villager, then }`.
 * Arriving opens the conversation, or with `then`, a `DialogueAction` the conversation offers, runs that instead.
 */
export const VISIT_INTENT = "visit";
/** The pickpocket intent's message type, for clicking Pickpocket on a mark or villager; its payload is their id, a `PickpocketTarget` (#250, #251). */
export const PICKPOCKET_INTENT = "pickpocket";
/** The steal intent's message type, for clicking one of Marta's stalls; its payload is the stall's kind, a `StallKind` (#252). */
export const STEAL_INTENT = "steal";
/** The open intent's message type, for clicking a strongbox; its payload is the strongbox's kind, a `StrongboxKind` (#253). */
export const OPEN_INTENT = "open";
/** The cross intent’s message type. Its payload is the obstacle’s ObstacleKind. */
export const CROSS_INTENT = "cross";
/** The choose intent's message type; its payload is the picked choice's index among the conversation's current choices. */
export const CHOOSE_INTENT = "choose";
/** The end talk intent's message type, for closing a conversation; it has no payload. */
export const END_TALK_INTENT = "endTalk";
/** The deal intent's message type, for the store window's Deal button; its payload is a `Deal`. */
export const DEAL_INTENT = "deal";
/** The close store intent's message type, for closing the store window; it has no payload. */
export const CLOSE_STORE_INTENT = "closeStore";
/** The barter intent's message type, for picking one of Jory's swaps (#391); its payload is `{ swap, arrival }`: the swap's index in his list, and the arrival whose list it was. */
export const BARTER_INTENT = "barter";
/** The close barter intent's message type, for closing Jory's barter window; it has no payload. */
export const CLOSE_BARTER_INTENT = "closeBarter";
/** The bury intent carries the inventory slot of the bone to bury. */
export const BURY_INTENT = "bury";
/** The pray intent carries the clicked shrine's Tile. */
export const PRAY_INTENT = "pray";
/** The offer bones intent carries the clicked shrine's Tile. */
export const OFFER_INTENT = "offerBones";
/** The quest offering intent carries the clicked Cairns shrine's Tile. */
export const QUEST_OFFER_INTENT = "offerQuestBone";

/** The eat intent's message type; its payload is the clicked inventory slot's index. */
export const EAT_INTENT = "eat";
/** The drop intent's message type; its payload is `{ slot, amount }`, and an amount over the stack drops it all. */
export const DROP_INTENT = "drop";
/** The move intent's message type, for a drag in the inventory; its payload is `{ from, to }`, two slots' indexes. */
export const MOVE_INTENT = "move";
/** The mix intent's message type, for using a vial on a plant (#222); its payload is `{ slot, base? }`: the plant's inventory slot and, to strengthen a plain potion with a Brinewort, that potion's item (#397). */
export const MIX_INTENT = "mix";
/** The light intent's message type, for lighting a fire (#224); its payload is the clicked inventory slot's index, holding a log. */
export const LIGHT_INTENT = "light";
/** The deposit intent's message type; its payload is `{ slot, amount }` for an inventory slot, and an amount over the stack deposits it all. */
export const DEPOSIT_INTENT = "deposit";
/** The withdraw intent's message type; its payload is `{ slot, amount }` for a bank slot, and the server takes as many as fit. */
export const WITHDRAW_INTENT = "withdraw";
/** The deposit inventory intent's message type; it has no payload. */
export const DEPOSIT_INVENTORY_INTENT = "depositInventory";
/** The bank move intent's message type, for a drag in the bank; its payload is `{ from, to }`, two bank slots' indexes. */
export const BANK_MOVE_INTENT = "bankMove";
/** The close bank intent's message type; it has no payload. */
export const CLOSE_BANK_INTENT = "closeBank";
/** Adds an amount of the named item from inventory, with payload `{ slot, item, amount }`. */
export const OFFER_TRADE_ITEM_INTENT = "offerTradeItem";
/** Removes an amount from an offer, with payload `{ index, item, amount }` and the index in the player’s offer list. */
export const WITHDRAW_TRADE_ITEM_INTENT = "withdrawTradeItem";
/** The close trade intent's message type; it has no payload. */
export const CLOSE_TRADE_INTENT = "closeTrade";
/** Payload is the revision of the offers and screen the player saw. */
export const ACCEPT_TRADE_INTENT = "acceptTrade";
/** Turns one duel option on or off in an open Duel window; its payload is the option's key, a `DuelOption`. */
export const TOGGLE_DUEL_OPTION_INTENT = "toggleDuelOption";
/** Gives up the sender's duel and loses their stake; it has no payload and is ignored outside a duel (#479). */
export const FORFEIT_INTENT = "forfeit";
/** The take intent's message type; its payload is the ground item's id. */
export const TAKE_INTENT = "take";
/** The equip intent's message type; its payload is the inventory slot's index. */
export const EQUIP_INTENT = "equip";
/** The take off intent's message type; its payload is the `GearSlot`. */
export const TAKE_OFF_INTENT = "takeOff";
/** The pin intent's message type; its payload is `{ skill, pinned }`, with `pinned` false to unpin. */
export const PIN_INTENT = "pin";
/** The stance intent's message type; its payload is a melee `Stance` or a `RangedStance`, which sets that style's stance. */
export const STANCE_INTENT = "stance";
/** The spell intent's message type, for picking a combat spell on the Spellbook tab; its payload is a `CombatSpell` (Magic spec §5). */
export const SPELL_INTENT = "spell";

/** Edit the ability bar: { slot, entry } places, { slot, from } swaps, { slot } clears. */
export const ABILITY_BAR_INTENT = "abilityBar";
/** The cast intent's message type, for casting a utility spell on the Spellbook tab; its payload is `{ spell, slot }`, a `UtilitySpell` and, for Coin-turn, the inventory slot's index (Magic spec §9). */
export const CAST_INTENT = "cast";
/** The prayer intent's message type, for turning a prayer on or off on the Prayer tab; its payload is a `PrayerId` (Prayer spec §5). */
export const PRAYER_INTENT = "prayer";
/** The appearance intent's message type; its payload is a `KnightColor` or a `SkinTone`, which sets that one. */
export const APPEARANCE_INTENT = "appearance";
/** The log out intent's message type; it has no payload. */
export const LOGOUT_INTENT = "logout";
/** The chat intent's message type, payload the line; the server broadcasts a `ChatLine` under it too. */
export const CHAT = "chat";
export const MAX_CHAT_LENGTH = 120;
/** How long a chat line stays over the speaker's head. */
export const CHAT_OVERHEAD_MS = 3000;
/** `emote` marks a line from `/e`, which reads `<username> <text>` in bold. */
export type ChatLine = {
  id: string;
  username: string;
  text: string;
  emote: boolean;
};
/** A chat-box line the server sends to one player only, payload the finished line: a private message or a chat command's error. */
export const PRIVATE_LINE = "privateLine";
/** A chat-box line in the server's own style, payload the finished line: an admin's broadcast to every player. */
export const SERVER_LINE = "serverLine";
/** The longest username an account can have. */
export const MAX_USERNAME_LENGTH = 12;
export const MIN_PASSWORD_LENGTH = 8;
// scrypt runs on whatever arrives, so an unbounded password is a cheap way to burn CPU
export const MAX_PASSWORD_LENGTH = 200;
/** The sentence shown when a password is refused. */
export const PASSWORD_RULE = `Passwords are ${MIN_PASSWORD_LENGTH} to ${MAX_PASSWORD_LENGTH} characters`;
export const isValidPassword = (password: string) =>
  password.length >= MIN_PASSWORD_LENGTH &&
  password.length <= MAX_PASSWORD_LENGTH;
/** The longest chat command line: `/pm`, the longest username and a full-length message. */
export const MAX_CHAT_LINE_LENGTH =
  "/pm ".length + MAX_USERNAME_LENGTH + " ".length + MAX_CHAT_LENGTH;
/** A player asks for their friends list, with no payload. The server answers with `FRIENDS_LIST`. */
export const LIST_FRIENDS_INTENT = "listFriends";
/** The server sends a player their whole `Friend[]` in name order when asked, and whenever it or a friend's status changes. */
export const FRIENDS_LIST = "friendsList";
export type Friend = { username: string; online: boolean };
/** A player asks for their ignore list, with no payload. The server answers with `IGNORE_LIST`. */
export const LIST_IGNORES_INTENT = "listIgnores";
/** The server sends a player the usernames on their ignore list in name order when asked, and whenever it changes. */
export const IGNORE_LIST = "ignoreList";

/** Closes the old connection when the same account logs in again. */
export const TAKEN_OVER_CLOSE_CODE = 4011;

export const INVENTORY_SLOTS = 30;
/** An inventory slot with no item in it. */
export const EMPTY_SLOT = "";
/** Level 10; every other skill starts at 0 XP, level 1 (spec §5). */
export const STARTING_HITPOINTS_XP = 4050;
/** Health and damage are in hundredths of a Hitpoints level, so armour percentages leave whole numbers. Also the smallest hit. */
export const HEALTH_PER_HITPOINTS_LEVEL = 100;
export const STARTING_HEALTH = 1000;

export const TICK_MS = 300;
/** How often the server checks whether a tick is due; ticks land within this of on time. */
export const TICK_DRIVER_MS = 20;

// Everything below counts whole ticks (spec §4, §5).
export const WALK_TICKS_PER_TILE = 2;
export const SWING_INTERVAL_TICKS = 8;
export const EAT_SWING_DELAY_TICKS = 4;
export const FIGHT_BACK_DELAY_TICKS = 4;
export const EAT_INTERVAL_TICKS = 4;
/** How long lighting a fire takes (#224). */
export const LIGHTING_TICKS = 4;
export const PLAYER_DEAD_TICKS = 5;
export const COMBAT_LOCK_TICKS = 34;

/** The combat lock as players are told it, rounded to whole seconds: 34 ticks of 300 ms are 10. */
export const COMBAT_LOCK_SECONDS = Math.round(
  (COMBAT_LOCK_TICKS * TICK_MS) / 1000,
);

/** The server alone knows the lock, so only it asks. */
export function logoutRefusal(locked: boolean) {
  return locked
    ? `You can't log out until ${COMBAT_LOCK_SECONDS} seconds after a fight.`
    : undefined;
}
export const REGEN_INTERVAL_TICKS = 20;
export const REGEN_PERCENT_OF_MAX_HEALTH = 5;
export const HEALING_POOL_INTERVAL_TICKS = 4;
/** A Delicious fish's buff runs this many ticks, or 60 s (#221). */
export const DELICIOUS_BUFF_TICKS = 200;
/** Within it, this often it heals (#221). */
export const DELICIOUS_BUFF_INTERVAL_TICKS = 20;
/** Each time, this percent of the fish's per-tick heal (#221). */
export const DELICIOUS_BUFF_PERCENT = 20;
export const SAVE_INTERVAL_TICKS = 100;
/** How long after its drop only its owner can see a ground item: one minute (#71). */
export const GROUND_ITEM_OWNER_TICKS = 200;
/** How long after its drop a ground item vanishes: three minutes (#71). */
export const GROUND_ITEM_DESPAWN_TICKS = 600;

// Fighting (spec §5). Hit chances are 0..1, per level above 1.
export const PLAYER_HIT_CHANCE = 0.4;
export const PLAYER_HIT_CHANCE_PER_ATTACK_LEVEL = 0.005;
export const PLAYER_BASE_DAMAGE = 200;
/** Each this many Strength levels adds 100 to the maximum hit. */
export const STRENGTH_LEVELS_PER_DAMAGE = 20;
// Experience per 100 damage; each swing's rounds to the nearest whole number.
export const XP_PER_DAMAGE_DEALT = 6;
export const DEFENSE_XP_PER_ENEMY_SWING = 6;
export const DEFENSE_XP_PER_DAMAGE_TAKEN = 4;
export const BLOCKING_XP_PER_BLOCK = 40;
/** A critical multiplies the damage of a landed player hit. */
export const PLAYER_CRIT_MULTIPLIER = 1.5;

/** What a player is doing; "" for nothing. */
export type PlayerAction =
  | ""
  | "walking"
  | GatheringSkill
  | "making"
  | "burying"
  | "lighting"
  | "crossing"
  | "fighting";

/** The server's per-tick message, sent right after the patch when there's anything to report. Its payload is `WorldEvent[]`. */
export const EVENTS = "events";
/** A `damage` of 0 is a miss, unless `blocked` says a shield stopped it. */
export type WorldEvent =
  | { type: "burnHit"; enemy: string; player: string; damage: number }
  | {
      type: "playerSwing";
      player: string;
      enemy: string;
      damage: number;
      critical: boolean;
      /** The thrown weapon, which may have left the weapon slot in the preceding patch. */
      weapon?: string;
    }
  /** A player's swing, shot or cast at another player (#472). */
  | {
      type: "playerSwing";
      player: string;
      targetPlayer: string;
      damage: number;
      blocked: boolean;
      critical: boolean;
      /** The thrown weapon, which may have left the weapon slot in the preceding patch. */
      weapon?: string;
    }
  | {
      type: "enemySwing";
      enemy: string;
      player: string;
      damage: number;
      blocked: boolean;
      critical: boolean;
    }
  | { type: "enemyDied"; enemy: string }
  | { type: "playerDied"; player: string }
  | { type: "playerRespawned"; player: string }
  /** A teleport moved the player; the patch before it carries the landing tile (Magic spec §9). */
  | { type: "teleported"; player: string }
  | { type: "enemyReturned"; enemy: string }
  /** A success carries how many it gave and what it found; a failure carries none. */
  | {
      type: GatheringVerb;
      player: string;
      success: true;
      count: 1 | 2;
      finds: ItemId[];
    }
  | { type: GatheringVerb; player: string; success: false; count?: never }
  /** One at the start of each item's wait, or of lighting a fire (#224); `ticks` is that wait, for fitting the clip to it. */
  | { type: "make"; player: string; station: StationKind; ticks: number }
  /** An item finished at a station, by its id, so the client can name an improved one (spec §5). */
  | { type: "made"; player: string; item: string }
  | { type: "eaten"; player: string }
  /** A Skeleton Mage's landed hit holds `player` in place for `ticks`, restarting any running hold (#335). */
  | { type: "held"; player: string; ticks: number }
  /** A Delicious fish's buff started or was refreshed for `player`, with `ticks` of it left (#221). */
  | { type: "delicious"; player: string; ticks: number }
  /** A Virtue potion's buff started or was refreshed for `player`, with `ticks` of it left (#222). */
  | { type: "potion"; player: string; potion: PotionId; ticks: number }
  /** A healing tick that restored health; `amount` is what it actually restored. */
  | { type: "healed"; player: string; amount: number }
  /** A chat-box line only the server can decide. Everyone gets it, and only `player` prints it. */
  | {
      type: "told";
      player: string;
      line: string;
      /** The items the line names, in order, each written as its `itemTag` for the client to style. */
      items?: string[];
    }
  /** A conversation opened or moved on: the client shows `node`'s lines, then the choices that follow them. */
  | { type: "talk"; player: string; villager: VillagerId; node: string }
  /** The server ended a conversation the client may still be showing, on a walk away or a hit. */
  | { type: "talkEnded"; player: string }
  /** The server's answer to a deal: `done` when it went through, or false when refused, with the reason told. */
  | { type: "dealAnswered"; player: string; done: boolean }
  /** The store window opens for `player`. */
  | { type: "storeOpened"; player: string }
  /** The server closed a store window, on a walk away or a hit. */
  | { type: "storeClosed"; player: string }
  /** Jory's barter window opens for `player` (#391). */
  | { type: "barterOpened"; player: string }
  /** The server shut a barter window, on a walk away, a hit or Jory moving on. */
  | { type: "barterClosed"; player: string }
  /** The player's bank window opens (village spec §6). */
  | { type: "bankOpened"; player: string }
  /** The server shut the bank window, on a walk away or a hit. */
  | { type: "bankClosed"; player: string }
  /** The trade window opens for `player`, with `with` the other player's name; titled "Duel" when `duel` is set. */
  | { type: "tradeOpened"; player: string; with: string; duel?: true }
  /** Both offers from the recipient's side, with the latest change to the other offer, if any. */
  | {
      type: "tradeOffers";
      screen: "offer" | "confirm";
      revision: number;
      accepted: boolean;
      theyAccepted: boolean;
      player: string;
      yours: TradeOfferEntry[];
      theirs: TradeOfferEntry[];
      changed?: TradeOfferEntry;
      /** A Duel window's options, with the option the other player last toggled, if any. */
      duel?: { options: DuelOptions; changed?: DuelOption };
    }
  | {
      type: "tradeCompleted";
      player: string;
      other: string;
      yours: TradeOfferEntry[];
      theirs: TradeOfferEntry[];
    }
  /** The recipient entered a pen to fight their named opponent under the agreed rules. */
  | {
      type: "duelStarted";
      player: string;
      opponent: string;
      options: DuelOptions;
    }
  /** The recipient's duel against their named opponent ended, and both stand at the arena gate (#478). */
  | {
      type: "duelEnded";
      player: string;
      opponent: string;
      result: "won" | "lost" | "draw";
    }
  /** The trade ended, so `player`'s window shuts; the reason comes as a told line. */
  | { type: "tradeClosed"; player: string }
  /** A failed pickpocket's hit, in hundredths of a Hitpoints level, and the stun that follows (#250). */
  | { type: "stunned"; player: string; damage: number }
  /** A theft emptied `stall` for `player` alone, for `ticks`: only their client shows it bare (#252). */
  | { type: "stallEmptied"; player: string; stall: StallKind; ticks: number }
  /** A success emptied `strongbox` for `player` alone, for `ticks`: only their client shows it open (#253). */
  | {
      type: "strongboxEmptied";
      player: string;
      strongbox: StrongboxKind;
      ticks: number;
    }
  /** A failed strongbox's trap hit `player` for `damage`, in hundredths of a Hitpoints level; it can kill (#253). */
  | { type: "trapSprung"; player: string; damage: number }
  /** A failed shortcut crossing hit `player` for `damage`, never fatally, and left them at the start (Agility spec §3). */
  | { type: "slipped"; player: string; damage: number };

export * from "./bank.ts";
export * from "./trade.ts";
export * from "./duel.ts";
export * from "./barter.ts";
export * from "./combat.ts";
export * from "./dialogue.ts";
export * from "./elites.ts";
export * from "./eliteRow.ts";
export * from "./curios.ts";
export * from "./enemies.ts";
export * from "./firemaking.ts";
export * from "./herblaw.ts";
export * from "./gathering.ts";
export * from "./gear.ts";
export * from "./weapons.ts";
export * from "./virtues.ts";
export * from "./generalStore.ts";
export * from "./items.ts";
export * from "./inspection.ts";
export * from "./tools.ts";
export * from "./making.ts";
export * from "./potions.ts";
export * from "./prayer.ts";
export * from "./prayers.ts";
export * from "./mining.ts";
export * from "./region.ts";
export * from "./regionMap.ts";
export * from "./skills.ts";
export * from "./thieving.ts";
export * from "./stalls.ts";
export * from "./strongboxes.ts";
export * from "./agility.ts";
export * from "./stances.ts";
export * from "./appearance.ts";
export * from "./stats.ts";
export * from "./playerMenu.ts";
export * from "./wildernessGap.ts";
export * from "./pvpHit.ts";
export * from "./quests.ts";
export * from "./ranged.ts";
export * from "./magic.ts";
export * from "./spellRunes.ts";
export * from "./utilitySpells.ts";
export * from "./sight.ts";
export * from "./runecrafting.ts";
export * from "./social.ts";
export * from "./stations.ts";
export * from "./woodcutting.ts";
export * from "./fishing.ts";
export * from "./triangle.ts";

export * from "./spellEffects.ts";
export * from "./holding.ts";
export * from "./flatPlayer.ts";

export * from "./abilityBar.ts";
