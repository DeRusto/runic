import {
  canShootAt,
  ELITE_HEALTH_MULTIPLIER,
  ELITE_RETURN_CHANCE,
  ENEMIES,
  effectOf,
  type CombatSpell,
  tilesApart,
  WALK_TICKS_PER_TILE,
  type Tile,
  type TileKind,
} from "@runic/shared";
import {
  applyEnemyDamage,
  type EnemyDefeat,
  type EnemyHealthMemory,
} from "./enemyHealth.ts";
import { EnemyEffects } from "./enemyEffects.ts";
import { Enemy, type EnemyWorld, type SyncedEnemy } from "./enemyState.ts";
import {
  findPath,
  legalSteps,
  nextTo,
  pathToFirst,
  pathToNearest,
  tilesNextTo,
} from "./pathfinding.ts";

export { Enemy, type EnemyWorld } from "./enemyState.ts";

/** What an enemy remembers that clients don't: its home tile, timers and who has damaged it. */
type Memory = EnemyHealthMemory & {
  home: Tile;
  pack?: string;
  nextStepTick: number;
  nextSwingTick: number;
  leashOrigin: Tile;
};

type PackMember = { enemy: SyncedEnemy; memory: Memory };

/**
 * Every enemy in the region, from its tile in the map: its synced entry in `synced`, and what it
 * remembers. It notices, chases, leashes, wanders and goes home on its own; the world rolls and
 * applies the swings it asks for, and tells it when a player attacks.
 */
export class Enemies {
  private memories = new Map<string, Memory>();
  private packs = new Map<string, PackMember[]>();

  constructor(
    private tiles: TileKind[][],
    private synced: Map<string, SyncedEnemy>,
    private random: () => number,
  ) {
    tiles.forEach((row, y) =>
      row.forEach(({ enemy, enemyPack }, x) => {
        if (!enemy) return;
        const id = String(this.memories.size);
        const memory: Memory = {
          home: { x, y },
          pack: enemyPack,
          nextStepTick: 0,
          nextSwingTick: 0,
          returnTick: 0,
          effects: new EnemyEffects(),
          leashOrigin: { x, y },
          damagers: new Map(),
        };
        const figure = Object.assign(new Enemy(), {
          x,
          y,
          kind: enemy,
          health: ENEMIES[enemy].health,
          maxHealth: ENEMIES[enemy].health,
        });
        this.memories.set(id, memory);
        synced.set(id, figure);
        if (enemyPack !== undefined) {
          const members = this.packs.get(enemyPack) ?? [];
          members.push({ enemy: figure, memory });
          this.packs.set(enemyPack, members);
        }
      }),
    );
  }

  /**
   * A player's attack dealt `damage`, 0 for a miss. It renews the chase according to the
   * enemy's retaliation rule. Returns defeat credit and loot if this killed it, and undefined if it lives.
   */
  takeHit(
    tick: number,
    enemyId: string,
    playerId: string,
    damage: number,
    attacker: Tile,
    spell?: CombatSpell,
  ): EnemyDefeat | undefined {
    const enemy = this.synced.get(enemyId)!;
    const memory = this.memories.get(enemyId)!;
    const { docile, retaliatesOnHitOnly } = ENEMIES[enemy.kind];
    if (!docile && (!retaliatesOnHitOnly || damage > 0)) {
      if (enemy.state !== "fighting") this.startFight(tick, enemy, memory);
      enemy.target = playerId;
      memory.leashOrigin = { x: attacker.x, y: attacker.y };
    }
    const defeat = applyEnemyDamage(
      tick,
      enemy,
      memory,
      damage,
      this.random,
      playerId,
    );
    const effect = damage && spell && enemy.health > 0 && effectOf(spell);
    if (effect)
      memory.effects.apply(
        enemy,
        effect,
        tick,
        memory.nextSwingTick,
        playerId,
        damage,
      );
    return defeat;
  }

  /** Burn hits use the damage and loot rules without renewing the chase. */
  *advanceBurns(tick: number, hasPlayer: (id: string) => boolean) {
    for (const [id, memory] of this.memories) {
      const enemy = this.synced.get(id)!;
      const burn = memory.effects.advanceBurn(enemy, tick);
      if (!burn) continue;
      const damage = Math.min(enemy.health, burn.damage);
      const defeat = applyEnemyDamage(
        tick,
        enemy,
        memory,
        damage,
        this.random,
        hasPlayer(burn.player) ? burn.player : undefined,
      );
      yield { id, enemy, player: burn.player, damage, defeat };
    }
  }

  /** Accuracy points a running air spell takes from this enemy. */
  accuracyPenalty(id: string) {
    return this.memories.get(id)!.effects.accuracyPenalty;
  }

  /** One tick of every enemy, in order, so a swing's result shows to the enemies after it. */
  advance(world: EnemyWorld) {
    const { tick } = world;
    for (const [id, memory] of this.memories) {
      const enemy = this.synced.get(id)!;
      memory.effects.advance(enemy, tick);
      const stats = ENEMIES[enemy.kind];
      // A docile creature stands: no noticing, wandering or fighting, dead or alive (#238).
      if (stats.docile) continue;
      if (enemy.state === "idle" && stats.noticeTiles !== undefined) {
        const noticed = this.noticedBy(
          enemy,
          stats.noticeTiles,
          world,
          memory.pack,
        );
        if (noticed !== undefined) {
          this.startFight(tick, enemy, memory);
          enemy.target = noticed;
        }
      }
      if (enemy.state === "fighting") {
        const target = world.player(enemy.target);
        if (
          target &&
          !target.dead &&
          target.health > 0 &&
          tilesApart(target, memory.leashOrigin) <= stats.leashTiles &&
          this.chase(tick, enemy, memory, target)
        ) {
          if (
            !enemy.water &&
            tick >= memory.nextSwingTick &&
            this.canAttack(enemy, target)
          ) {
            memory.nextSwingTick = tick + stats.swingIntervalTicks;
            world.swing(id, enemy.target);
          }
          if (target.health > 0) continue;
        }
        enemy.state = "going home";
        enemy.target = "";
      }
      if (enemy.state === "going home") {
        this.goHome(tick, enemy, memory);
        if (tilesApart(enemy, memory.home) === 0) {
          enemy.health = enemy.maxHealth;
          enemy.state = "idle";
          memory.damagers.clear();
          memory.effects.clear(enemy);
        }
        continue;
      }
      if (
        memory.pack !== undefined ||
        enemy.state !== "idle" ||
        enemy.earth ||
        tick < memory.nextStepTick
      )
        continue;
      if (this.random() >= stats.wanderChance) continue;
      // Idle roaming stays in the Wilderness band of the enemy's home, so outlaws never wander out of the deep band (#395).
      const homeBand = this.tiles[memory.home.y]![memory.home.x]!.wilderness;
      const steps = legalSteps(this.tiles, enemy).filter(
        (step) =>
          this.tiles[step.y]![step.x]!.wilderness === homeBand &&
          tilesApart(step, memory.home) <= stats.wanderTiles,
      );
      if (!steps.length) continue;
      Object.assign(enemy, steps[Math.floor(this.random() * steps.length)]);
      memory.nextStepTick = tick + WALK_TICKS_PER_TILE;
    }
    for (const members of this.packs.values()) this.roamPack(tick, members);
  }

  private roamPack(tick: number, members: PackMember[]) {
    // A pack roams only as a whole, so the others wait while one fights or lies dead.
    if (members.some(({ enemy }) => enemy.state !== "idle")) return;
    const { enemy: first, memory: firstMemory } = members[0]!;
    const dx = first.x - firstMemory.home.x;
    const dy = first.y - firstMemory.home.y;
    // Chases split the formation. Once the whole pack is back, regroup at its homes.
    if (
      members.some(
        ({ enemy, memory }) =>
          enemy.x - memory.home.x !== dx || enemy.y - memory.home.y !== dy,
      )
    ) {
      for (const { enemy, memory } of members) this.goHome(tick, enemy, memory);
      return;
    }
    if (
      members.some(
        ({ enemy, memory }) => enemy.earth || tick < memory.nextStepTick,
      )
    )
      return;
    const { wanderChance, wanderTiles } = ENEMIES[first.kind];
    if (this.random() >= wanderChance) return;
    const routes = members.map(({ enemy, memory }) =>
      legalSteps(this.tiles, enemy).filter(
        (step) =>
          this.tiles[step.y]![step.x]!.wilderness ===
            this.tiles[memory.home.y]![memory.home.x]!.wilderness &&
          tilesApart(step, memory.home) <= wanderTiles,
      ),
    );
    const steps = routes[0]!.filter(({ x, y }) =>
      members.every(({ enemy }, index) =>
        routes[index]!.some(
          (step) =>
            step.x - enemy.x === x - first.x &&
            step.y - enemy.y === y - first.y,
        ),
      ),
    );
    if (!steps.length) return;
    const next = steps[Math.floor(this.random() * steps.length)]!;
    const stepX = next.x - first.x;
    const stepY = next.y - first.y;
    for (const { enemy, memory } of members)
      this.step(tick, enemy, memory, {
        x: enemy.x + stepX,
        y: enemy.y + stepY,
      });
  }

  /** Brings back, at home and full health, every dead enemy whose time is up. Returns their ids. */
  returnDead(tick: number) {
    const returned: string[] = [];
    for (const [id, memory] of this.memories) {
      const enemy = this.synced.get(id)!;
      if (enemy.state !== "dead" || tick < memory.returnTick) continue;
      const { docile, health } = ENEMIES[enemy.kind];
      const elite = !docile && this.random() < ELITE_RETURN_CHANCE;
      const maxHealth = elite ? health * ELITE_HEALTH_MULTIPLIER : health;
      Object.assign(enemy, {
        ...memory.home,
        elite,
        maxHealth,
        health: maxHealth,
        state: "idle",
      });
      returned.push(id);
    }
    return returned;
  }

  /** A leaver wins no loot (spec D8). */
  forget(playerId: string) {
    for (const memory of this.memories.values())
      memory.damagers.delete(playerId);
  }

  private startFight(tick: number, enemy: SyncedEnemy, memory: Memory) {
    enemy.state = "fighting";
    memory.leashOrigin = { x: enemy.x, y: enemy.y };
    // Its timer outlives a fight, like the player's (spec D2).
    memory.nextSwingTick = Math.max(
      memory.nextSwingTick,
      tick + ENEMIES[enemy.kind].firstSwingDelayTicks,
    );
  }

  /** The nearest reachable player in range that no other enemy of its kind is after (spec §4). Members of one pack can share a target (#394). */
  private noticedBy(
    enemy: SyncedEnemy,
    noticeTiles: number,
    world: EnemyWorld,
    pack: string | undefined,
  ) {
    const chased = new Set(
      [...this.synced]
        .filter(
          ([id, { kind, state }]) =>
            kind === enemy.kind &&
            state === "fighting" &&
            (pack === undefined || this.memories.get(id)?.pack !== pack),
        )
        .map(([, { target }]) => target),
    );
    let nearest: string | undefined;
    let nearestTiles = noticeTiles + 1;
    for (const { id, player, dropped, hittable } of world.players()) {
      const tiles = tilesApart(enemy, player);
      if (player.dead || dropped || !hittable || chased.has(id)) continue;
      // Strictly nearer, so a tie stays with whoever was checked first.
      if (tiles >= nearestTiles || !this.pathToTarget(enemy, player)) continue;
      nearest = id;
      nearestTiles = tiles;
    }
    return nearest;
  }

  /** Undefined means the target cannot be reached, even by a route around an obstacle. */
  private pathToTarget(enemy: Tile, target: Tile) {
    const path = pathToFirst(
      this.tiles,
      enemy,
      ({ x, y }) => x === target.x && y === target.y,
    );
    path?.pop(); // Stay on the last tile before the target.
    return path;
  }

  private canAttack(enemy: SyncedEnemy, target: Tile) {
    const { reachTiles } = ENEMIES[enemy.kind];
    return reachTiles === undefined
      ? nextTo(this.tiles, enemy, target)
      : canShootAt(this.tiles, enemy, target, reachTiles);
  }

  private chase(
    tick: number,
    enemy: SyncedEnemy,
    memory: Memory,
    target: Tile,
  ) {
    if (enemy.earth || tick < memory.nextStepTick) return true;
    if (
      ENEMIES[enemy.kind].reachTiles !== undefined &&
      this.canAttack(enemy, target)
    )
      return true;
    const pack =
      memory.pack === undefined ? undefined : this.packs.get(memory.pack);
    const path =
      (pack && this.pathAroundTarget(enemy, target, pack)) ??
      this.pathToTarget(enemy, target);
    if (!path) return false;
    if (path.length) this.step(tick, enemy, memory, path[0]!);
    return true;
  }

  /** Give each member room to attack when a target has more than one approach. */
  private pathAroundTarget(
    enemy: SyncedEnemy,
    target: Tile,
    pack: PackMember[],
  ) {
    const approaches = tilesNextTo(this.tiles, target).filter((tile) =>
      pack.every(
        ({ enemy: other }) =>
          other === enemy ||
          other.state === "dead" ||
          tilesApart(other, tile) !== 0,
      ),
    );
    if (approaches.length) return pathToNearest(this.tiles, enemy, approaches);
  }

  private goHome(tick: number, enemy: SyncedEnemy, memory: Memory) {
    if (enemy.earth || tick < memory.nextStepTick) return;
    const [step] = findPath(this.tiles, enemy, memory.home);
    if (step) this.step(tick, enemy, memory, step);
  }

  private step(tick: number, enemy: SyncedEnemy, memory: Memory, to: Tile) {
    Object.assign(enemy, to);
    memory.nextStepTick = tick + WALK_TICKS_PER_TILE;
  }
}
