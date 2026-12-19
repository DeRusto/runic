import {
  DOUBLE_YIELD,
  EVENTS,
  GATHERING,
  GATHERING_SKILLS,
  itemParts,
  levelFor,
  pickIntervalTicks,
  TICK_MS,
  type WorldEvent,
  itemName,
  itemTag,
} from "@runic/shared";
import { holdResult, printChatLine, revealResult } from "./bottomBar.ts";
import {
  BLOCK_CLIP,
  eliteNameOf,
  ENEMY_LOOKS,
  swingFor,
} from "./characters.ts";
import { chatItems } from "./itemIcons.ts";
import {
  playerFigures,
  playerOverheads,
  type WorldConnection,
} from "./players.ts";
import { enemyFigures, enemyOverheads, showThorn } from "./enemies.ts";
import type { Overhead } from "./overhead.ts";
import { STATION_LOOKS } from "./stationLooks.ts";
import { stationTile } from "./stations.ts";

/** How far through a gathering clip the result shows (spec §7). */
const ATTEMPT_RESULT_AT = 0.4;
const EAT_CLIP_SPEED = 1.33;
const BURN_AFTER_CAST_MS = 120;

/** "tin", "tin and coal", "tin, coal and ashstone". */
const listNames = (names: string[]) =>
  names.length > 1
    ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`
    : (names[0] ?? "");

/** Holds back a blow's number and bar until the clip connects. `onHit` runs then too, if it landed. */
function atContact(
  overhead: Overhead | undefined,
  damage: number,
  contactMs: number,
  onHit: () => void,
  critical = false,
) {
  overhead?.holdBlow(damage);
  setTimeout(() => {
    overhead?.showBlow(damage, critical);
    if (damage) onHit();
  }, contactMs);
}

/** Plays each tick's events on the figures. */
export function showFights(room: WorldConnection) {
  const clipsOf = (id: string) => ENEMY_LOOKS[room.state.enemies.get(id)!.kind];
  /** When each player's latest swing connects, by Date.now(). */
  const ownContactAt = new Map<string, number>();
  /** Waits for the player's own swing to connect, as playing now would cut it off before its blow lands. */
  const showBlockClip = (id: string) => {
    const wait = (ownContactAt.get(id) ?? 0) - Date.now();
    if (wait > 0) {
      setTimeout(() => showBlockClip(id), wait);
      return;
    }
    const victim = playerFigures.get(id);
    if (victim && !victim.downed) victim.once(BLOCK_CLIP);
  };

  /** A swing at a player, from an enemy or another player, shown on them when it connects: Blocked, or the blow and Hit_A. */
  const showPlayerTakingBlow = (
    id: string,
    {
      damage,
      blocked,
      critical,
    }: { damage: number; blocked: boolean; critical: boolean },
    contactMs: number,
  ) => {
    if (blocked) {
      setTimeout(() => {
        playerOverheads.get(id)?.pop("Blocked", "blocked");
        showBlockClip(id);
      }, contactMs);
      return;
    }
    atContact(
      playerOverheads.get(id),
      damage,
      contactMs,
      () => {
        const victim = playerFigures.get(id);
        if (victim && !victim.playingOnce) victim.once("Hit_A");
      },
      critical,
    );
  };

  // A reconnect brings the state, just after onReconnect, but not the events missed, so a death
  // or return may be owed.
  room.onReconnect(() =>
    room.onStateChange.once(() => {
      room.state.players.forEach((player, id) => {
        const figure = playerFigures.get(id);
        if (player.dead && !figure?.downed) figure?.alreadyDown("Death_A");
        else if (!player.dead && figure?.downed) figure.respawn();
      });
      room.state.enemies.forEach((enemy, id) => {
        const figure = enemyFigures.get(id)!;
        const dead = enemy.state === "dead";
        if (dead && !figure.downed)
          figure.dieAndSink(ENEMY_LOOKS[enemy.kind].death);
        else if (!dead && figure.downed)
          figure[ENEMY_LOOKS[enemy.kind].returns]();
      });
    }),
  );

  room.onMessage(EVENTS, (events: WorldEvent[]) => {
    // A death follows its killing swing in the same batch, and falls when that swing connects.
    // The server decided on the tick; this is the moment the clip connects (spec §7).
    let killingContactMs = 0;
    let lastAttacker: string | undefined;
    for (const event of events) {
      if (event.type === "playerSwing") {
        const attacker = playerFigures.get(event.player);
        const from = room.state.players.get(event.player);
        // The patch came just before this message, so state.tick is this swing's tick for every viewer.
        const { clip, contactMs } = swingFor(
          event.weapon ?? from?.equipment.weapon ?? "",
          event.player,
          room.state.tick,
        );
        // The patch may already have cleared their target, when this attack ended the fight.
        const at =
          "targetPlayer" in event
            ? room.state.players.get(event.targetPlayer)
            : room.state.enemies.get(event.enemy);
        if (at) attacker?.face(at);
        attacker?.once(clip);
        ownContactAt.set(event.player, Date.now() + contactMs);
        killingContactMs = contactMs;
        lastAttacker = event.player;
        if ("targetPlayer" in event) {
          showPlayerTakingBlow(event.targetPlayer, event, contactMs);
          continue;
        }
        const enemy = enemyFigures.get(event.enemy)!;
        atContact(
          enemyOverheads.get(event.enemy),
          event.damage,
          contactMs,
          () => {
            enemy.flash();
            if (from) enemy.nudgeFrom(from);
            const { hit } = clipsOf(event.enemy);
            if (hit && !enemy.playingOnce) enemy.once(hit);
          },
          event.critical,
        );
      } else if (event.type === "burnHit") {
        // The cast clip can connect after the first burn arrives from the server.
        const castContact = ownContactAt.get(event.player);
        killingContactMs =
          castContact === undefined
            ? 0
            : Math.max(0, castContact + BURN_AFTER_CAST_MS - Date.now());
        lastAttacker = event.player;
        const overhead = enemyOverheads.get(event.enemy);
        const showBurn = () => {
          overhead?.showBurn(event.damage);
          enemyFigures.get(event.enemy)?.flash();
        };
        overhead?.holdBlow(event.damage);
        if (killingContactMs) setTimeout(showBurn, killingContactMs);
        else showBurn();
      } else if (event.type === "enemySwing") {
        const { clip, contactMs } = clipsOf(event.enemy).swing(
          event.enemy,
          room.state.tick,
        );
        const shooter = enemyFigures.get(event.enemy)!;
        const target = playerFigures.get(event.player);
        if (
          room.state.enemies.get(event.enemy)?.kind === "thornling" &&
          target
        ) {
          shooter.face(target.tile);
          showThorn(shooter.model, target.model, contactMs);
        }
        shooter.once(clip);
        killingContactMs = contactMs;
        showPlayerTakingBlow(event.player, event, contactMs);
      } else if (
        event.type === "stunned" ||
        event.type === "trapSprung" ||
        event.type === "slipped"
      ) {
        // No swing to wait for: the mark shoves, the strongbox's trap springs, or the player slips, at once (#250, #253, #234).
        atContact(playerOverheads.get(event.player), event.damage, 0, () => {
          const victim = playerFigures.get(event.player);
          if (victim && !victim.playingOnce) victim.once("Hit_A");
        });
      } else if (event.type === "enemyDied") {
        const enemy = enemyFigures.get(event.enemy)!;
        const { death } = clipsOf(event.enemy);
        const state = room.state.enemies.get(event.enemy)!;
        const defeated =
          state.elite && lastAttacker === room.sessionId
            ? eliteNameOf(state.kind)
            : undefined;
        setTimeout(() => {
          enemy.dieAndSink(death);
          if (defeated) printChatLine(`You defeat the ${defeated}.`);
        }, killingContactMs);
      } else if (event.type === "playerDied") {
        setTimeout(
          () => playerFigures.get(event.player)?.once("Death_A", 1, true),
          killingContactMs,
        );
      } else if (event.type === "playerRespawned") {
        playerFigures.get(event.player)?.respawn();
      } else if (event.type === "teleported") {
        playerFigures.get(event.player)?.teleport();
      } else if (event.type === "enemyReturned") {
        enemyFigures.get(event.enemy)![clipsOf(event.enemy).returns]();
      } else if ("success" in event) {
        const { xpField, clip, success, successDouble } =
          GATHERING[
            GATHERING_SKILLS.find(
              (skill) => GATHERING[skill].verb === event.type,
            )!
          ];
        const figure = playerFigures.get(event.player);
        const player = room.state.players.get(event.player);
        if (!figure || !player) continue;
        if (event.success && event.player === room.sessionId) holdResult();
        const interval = pickIntervalTicks(levelFor(player.skills[xpField]));
        const clipMs = figure.onceWithin(clip, interval * TICK_MS);
        setTimeout(() => {
          // The line names every find, including any that went to the ground.
          const line = event.success
            ? `${event.count === DOUBLE_YIELD && successDouble ? successDouble : success}${
                event.finds.length
                  ? ` Found ${listNames(event.finds.map((find) => itemName(find).toLowerCase()))}.`
                  : ""
              }`
            : "No luck";
          playerOverheads.get(event.player)?.pop(line, "pick");
          if (event.player === room.sessionId) revealResult();
        }, ATTEMPT_RESULT_AT * clipMs);
      } else if (event.type === "make") {
        const figure = playerFigures.get(event.player);
        if (!figure) continue;
        const hammer =
          event.station !== "fire" && !!STATION_LOOKS[event.station].hammer;
        // Lighting a fire has no station to face yet, and none while it burns (#224).
        figure.work =
          event.station === "fire"
            ? undefined
            : { tile: stationTile(event.station, figure.tile), hammer };
        figure.onceWithin(
          hammer ? "Hammering" : "Working_A",
          event.ticks * TICK_MS,
        );
      } else if (event.type === "made") {
        if (
          event.player !== room.sessionId ||
          itemParts(event.item).quality === "common"
        )
          continue;
        const name = itemName(event.item);
        // shortcut: a vowel letter stands for a vowel sound, which holds for every tier name today; upgrade if one starts otherwise.
        printChatLine(
          ...chatItems(
            `You make ${/^[AEIOU]/.test(name) ? "an" : "a"} ${itemTag(event.item)}!`,
            [event.item],
          ),
        );
      } else if (event.type === "eaten") {
        const figure = playerFigures.get(event.player);
        if (figure && !figure.moving) figure.once("Use_Item", EAT_CLIP_SPEED);
      } else if (event.type === "healed") {
        playerOverheads.get(event.player)?.pop(`+${event.amount}`, "heal");
      } else if (event.type === "told") {
        if (event.player === room.sessionId)
          printChatLine(...chatItems(event.line, event.items ?? []));
      }
    }
  });
}
