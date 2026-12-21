import {
  flatPlayerOf,
  GATHERING_SKILLS,
  GEAR_SLOTS,
  isCombatSpell,
  isPrayer,
  isRangedStance,
  isStance,
  type Deal,
  type GatheringSkill,
  type GearSlot,
  type SitePool,
  type Tile,
  type TileKind,
  type TradeKind,
  type WorldEvent,
} from "@runic/shared";
import { editAbilityBar } from "./abilityBar.ts";
import { Agility } from "./agility.ts";
import { setAppearance } from "./appearance.ts";
import { Bank } from "./banking.ts";
import { pickSpell } from "./casting.ts";
import { respawned } from "./death.ts";
import { Eating } from "./eating.ts";
import { Enemies } from "./enemies.ts";
import { Fighting } from "./fighting.ts";
import { Firemaking } from "./firemaking.ts";
import { Gathering } from "./gathering.ts";
import { GatheringSites } from "./gatheringSites.ts";
import { Gear } from "./gear.ts";
import { GeneralStore } from "./generalStore.ts";
import { Inventory } from "./inventory.ts";
import { JoryRound, type BarterIntent } from "./jory.ts";
import { Logouts } from "./logouts.ts";
import { Making } from "./making.ts";
import { Mounds } from "./mounds.ts";
import { mixPotion } from "./mixing.ts";
import { pinSkill } from "./pinning.ts";
import type { QueuedAction } from "./playerActions.ts";
import { endPlayerPairing } from "./pvpSwing.ts";
import { PlayerAttackAction } from "./playerAttackAction.ts";
import { advancePlayerTimers } from "./advancePlayerTimers.ts";
import { loginSave, playerFromSave, saveOf } from "./playerSave.ts";
import { buryIntent, shrineIntent } from "./prayer.ts";
import { togglePrayer } from "./prayers.ts";
import { Quests } from "./quests.ts";
import type { PlayerSave } from "./saves.ts";
import { applySlotIntents } from "./slotIntents.ts";
import { Taking } from "./taking.ts";
import { Trading, type CompleteTrade } from "./trading.ts";
import { Duels, type SaveDuel, type SaveDuelEnd } from "./duels.ts";
import { castIntent } from "./utilitySpells.ts";
import { ThievingTargets } from "./thievingTargets.ts";
import { VillagerWindows } from "./villagerWindows.ts";
import { Walking } from "./walking.ts";
import {
  isAmount,
  isBankSlot,
  isInventorySlot,
  World,
} from "./worldContext.ts";

/** The whole game: rules and state, with no network. Tests and the room both drive it through tick(). */
export class Simulation {
  private readonly world: World;
  readonly state: World["state"];
  /** This tick's one-shot moments, for the room to broadcast after the patch and empty. */
  readonly events: WorldEvent[];
  /** Only the latest click per player counts, so a flood of them costs one path per tick. */
  private queuedActions = new Map<string, QueuedAction>();
  /** By username, so joining again can't beat the attempt or eat interval. */
  private timersOfLeavers = new Map<
    string,
    { nextAttemptTick: number; nextEatTick: number }
  >();
  /** Every enemy, which fights on its own and tells the world its swings and loot. */
  private enemies: Enemies;
  private readonly sites: GatheringSites;
  private readonly gathering: Gathering;
  private readonly mounds: Mounds;
  private readonly firemaking: Firemaking;
  private readonly making: Making;
  private readonly quests: Quests;
  private readonly windows: VillagerWindows;
  private readonly bank: Bank;
  private readonly store: GeneralStore;
  private readonly jory: JoryRound;
  private readonly gear: Gear;
  private readonly eating: Eating;
  private readonly attacks: PlayerAttackAction;
  private readonly fighting: Fighting;
  private readonly thieving: ThievingTargets;
  private readonly walking: Walking;
  private readonly agility: Agility;
  private readonly inventory: Inventory;
  private readonly taking: Taking;
  private readonly logouts: Logouts;
  private readonly trading: Trading;
  private readonly duels: Duels;
  /** Players whose log out intent was accepted, for the room to disconnect. */
  readonly loggedOut: string[];

  constructor(
    tiles: TileKind[][],
    readonly random: () => number,
    pools: SitePool[] = [],
  ) {
    // Through `this.random` at each roll, so a test can stub it after construction.
    this.world = new World(tiles, () => this.random());
    this.state = this.world.state;
    this.events = this.world.events;
    this.logouts = new Logouts(this.world);
    this.loggedOut = this.logouts.loggedOut;
    this.quests = new Quests(this.world);
    this.windows = new VillagerWindows(this.world, this.quests);
    this.duels = new Duels(this.world, this.windows);
    this.trading = new Trading(this.world, this.duels);
    this.bank = new Bank(this.world, this.windows);
    this.store = new GeneralStore(this.world, this.windows);
    this.jory = new JoryRound(this.world, this.windows);
    this.inventory = new Inventory(this.world);
    this.taking = new Taking(this.world);
    this.sites = new GatheringSites(this.world);
    this.firemaking = new Firemaking(this.world);
    this.mounds = new Mounds(this.world);
    this.making = new Making(this.world);
    this.gathering = new Gathering(this.world, this.sites, this.quests);
    this.enemies = new Enemies(
      this.world.tiles,
      this.state.enemies,
      this.random,
    );
    const onPlayerHit = (id: string) => {
      this.windows.hit(id);
      this.trading.cancel(id, "took a hit");
    };
    this.attacks = new PlayerAttackAction(
      this.world,
      this.enemies,
      this.quests,
      onPlayerHit,
      this.duels,
    );
    this.gear = new Gear(this.world, this.attacks, this.duels);
    this.eating = new Eating(this.world, this.attacks, this.duels);
    this.fighting = new Fighting(
      this.world,
      this.enemies,
      this.attacks,
      onPlayerHit,
      this.duels,
    );
    this.thieving = new ThievingTargets(this.world, this.attacks);
    this.agility = new Agility(this.world);
    this.walking = new Walking(
      this.world,
      this.sites,
      this.thieving,
      this.firemaking,
      this.agility,
      this.attacks,
      this.trading,
    );
    this.sites.placePools(pools);
  }

  /** `saved` is the account's last save; without one, this is a new account. */
  addPlayer(id: string, saved?: PlayerSave, username = "") {
    const login = loginSave(this.world.tiles, this.sites, saved);
    const player = playerFromSave(login, username);
    Object.assign(player, this.agility.strandedExit(flatPlayerOf(player)));
    this.state.players.set(id, player);
    this.world.unsyncedPlayers.set(id, {
      path: [],
      nextStepTick: 0,
      nextAttemptTick: 0,
      nextEatTick: 0,
      healingPool: [],
      lockEndTick: 0,
      respawnTick: 0,
      quests: new Map(Object.entries(login.quests ?? {})),
      ...this.timersOfLeavers.get(username),
    });
    this.timersOfLeavers.delete(username);
  }

  /** What to write to the database for this player, if they're in the region. */
  saveOf(id: string): PlayerSave | undefined {
    const player = this.state.players.get(id);
    if (!player) return undefined;
    return {
      ...saveOf(player),
      // The generic save writes `quests` as a plain array of ids, so the progress record replaces it.
      quests: this.quests.progressOf(id),
      // Or a save during death could bring someone back with 0 health (D13).
      ...(player.dead && respawned(this.world, player)),
    };
  }

  /** Ends the trade before taking the player's final save and removing them. */
  removePlayer(
    id: string,
    saveBeforeRemoval?: (save: PlayerSave) => void,
    saveDuelEnd?: SaveDuelEnd,
  ) {
    this.trading.forget(id);
    // Before the save, so it holds the gate and the payout.
    this.duels.leave(id, saveDuelEnd);
    if (saveBeforeRemoval) {
      const save = this.saveOf(id);
      if (save) saveBeforeRemoval(save);
    }
    const username = this.state.players.get(id)?.username;
    const unsynced = this.world.unsyncedPlayers.get(id);
    if (username && unsynced) {
      const { nextAttemptTick, nextEatTick } = unsynced;
      this.timersOfLeavers.set(username, { nextAttemptTick, nextEatTick });
    }
    endPlayerPairing(this.world, id);
    this.state.players.delete(id);
    this.world.unsyncedPlayers.delete(id);
    this.queuedActions.delete(id);
    this.world.queuedEats.delete(id);
    this.world.queuedDrops.delete(id);
    this.logouts.forget(id);
    this.windows.forget(id);
    this.world.stopFollowersOf(id);
    // A leaver has no inventory to fill (spec D8).
    this.enemies.forget(id);
  }

  /** Lost connection but stays in the world: idle (D9), and still there to be hit. */
  dropPlayer(id: string) {
    this.trading.forget(id);
    this.world.clearAction(id);
    this.world.unsyncedPlayers.get(id)!.dropped = true;
    this.windows.forget(id);
    this.queuedActions.delete(id);
    this.world.queuedEats.delete(id);
    this.world.queuedDrops.delete(id);
    this.logouts.forget(id);
  }

  reconnectPlayer(id: string) {
    this.world.unsyncedPlayers.get(id)!.dropped = false;
  }

  lockRunning(id: string) {
    return this.world.lockRunning(id);
  }

  /** Not refreshed while dropped, or an enemy's swings would hold them here until killed (Q3). */
  lock(id: string) {
    this.world.lock(id);
  }

  queueLogout(id: string) {
    if (!this.world.lockRunning(id) && !this.world.isCrossing(id))
      this.trading.cancel(id, "chose to log out");
    this.logouts.queue(id);
  }

  /** `to` comes straight off the network, so anything but a tile on the grid is ignored. */
  queueWalk(id: string, to: Tile) {
    if (!this.world.canAct(id)) return;
    if (!Number.isInteger(to?.x) || !Number.isInteger(to?.y)) return;
    if (!this.world.tiles[to.y]?.[to.x]) return;
    this.trading.cancel(id, "tried to walk");
    this.queuedActions.set(id, { kind: "walking", to: { x: to.x, y: to.y } });
  }

  /** `enemy` comes straight off the network, so anything but a live enemy's id is ignored. */
  queueTarget(id: string, enemy: string) {
    if (!this.world.canAct(id)) return;
    const target = this.state.enemies.get(enemy);
    if (!target || target.state === "dead") return;
    this.trading.cancel(id);
    this.queuedActions.set(id, {
      kind: "fighting",
      target: { kind: "enemy", id: enemy },
    });
  }

  /** `target` comes straight off the network, so anything but another live player's session id is ignored. The Wilderness rule is checked when the order applies (#472). */
  queueAttackPlayer(id: string, target: unknown) {
    if (!this.world.canAct(id)) return;
    if (typeof target !== "string" || target === id) return;
    const other = this.state.players.get(target);
    if (!other || other.dead) return;
    this.trading.cancel(id);
    this.queuedActions.set(id, {
      kind: "fighting",
      target: { kind: "player", id: target },
    });
  }

  /** `target` is a player's session id, checked by the room's /follow command. */
  follow(id: string, target: string) {
    if (!this.world.canAct(id)) return;
    this.trading.cancel(id);
    this.queuedActions.set(id, { kind: "following", player: target });
  }

  /** The session id of the player this one follows, if any. A queued intent counts already, since it replaces the action on the next tick. */
  following(id: string) {
    const queued = this.queuedActions.get(id);
    if (queued) return queued.kind === "following" ? queued.player : undefined;
    const action = this.world.unsyncedPlayers.get(id)?.action;
    return action?.kind === "following" ? action.player : undefined;
  }

  unfollow(id: string) {
    if (!this.following(id)) return;
    this.trading.cancel(id);
    this.queuedActions.delete(id);
    this.world.clearAction(id);
  }

  /** `target` is a player's session id, found by the room's /trade or /duel command. Asks them, or answers their request and opens the window; see `Trading.trade`. */
  trade(id: string, target: string, kind: TradeKind = "trade") {
    if (!this.trading.trade(id, target, kind)) return;
    // An intent may have arrived before the answer and still be waiting for the tick.
    for (const player of [id, target]) {
      const action = this.queuedActions.get(player);
      if (action?.kind === "walking")
        this.trading.cancel(player, "tried to walk");
      else if (
        action ||
        this.world.queuedEats.has(player) ||
        this.world.queuedDrops.has(player)
      )
        this.trading.cancel(player);
    }
  }

  inDuel(id: string) {
    return this.duels.inDuel(id);
  }

  /** Gives up the player's duel; ignored outside one. */
  forfeitDuel(id: string) {
    this.duels.forfeit(id);
  }

  /** What a player rejoining a running duel needs to show it, since they may have missed its start. */
  duelStateFor(id: string) {
    return this.duels.stateFor(id);
  }

  /** The end of a duel that finished while this player was disconnected, once. */
  duelResultFor(id: string) {
    return this.duels.missedFor(id);
  }

  /** `option` comes straight off the network; see `Trading.toggleOption`. */
  toggleDuelOption(id: string, option: unknown) {
    this.trading.toggleOption(id, option);
  }

  offerTradeItem(id: string, slot: number, item: string, amount: number) {
    this.trading.offer(id, slot, item, amount);
  }

  withdrawTradeItem(id: string, index: number, item: string, amount: number) {
    this.trading.withdraw(id, index, item, amount);
  }

  acceptTrade(
    id: string,
    revision: number,
    complete?: CompleteTrade,
    saveDuel?: SaveDuel,
  ) {
    this.trading.accept(id, revision, complete, saveDuel);
  }
  closeTrade(id: string) {
    this.trading.close(id);
  }

  /** `site` comes straight off the network; see `GatheringSites.gatherIntent`. */
  queueGather(id: string, skill: GatheringSkill, site: string) {
    this.queue(id, () => this.sites.gatherIntent(id, skill, site));
  }

  /** `at` comes straight off the network; see `Mounds.intent`. */
  queueGatherMound(id: string, at: unknown) {
    this.queue(id, () => this.mounds.intent(id, at));
  }

  /** Comes straight off the network; see `Making.makeIntent`. */
  queueMake(id: string, intent: { item: string; all: boolean; at?: Tile }) {
    this.queue(id, () => this.making.makeIntent(id, intent));
  }

  /**
   * `slot` comes straight off the network, so anything but an inventory slot's index is
   * ignored. The log, the tinderbox and the tile all wait for the tick, since the player is
   * standing on the tile already (#224).
   */
  queueLight(id: string, slot: number) {
    if (!this.world.canAct(id)) return;
    if (!isInventorySlot(slot)) return;
    this.trading.cancel(id);
    this.queuedActions.set(id, { kind: "lighting", slot });
  }

  /** `slot` comes straight off the network; see `buryIntent`. */
  queueBury(id: string, slot: number) {
    this.queue(id, () => buryIntent(this.world, id, slot));
  }

  /** `at` comes straight off the network; see `shrineIntent`. */
  queuePray(id: string, at: Tile) {
    this.queue(id, () => shrineIntent(this.world, id, "praying", at));
  }

  queueOfferBones(id: string, at: Tile) {
    this.queue(id, () => shrineIntent(this.world, id, "offering", at));
  }

  queueOfferQuestBone(id: string, at: Tile) {
    this.queue(id, () => shrineIntent(this.world, id, "offering", at, true));
  }

  /** Both come straight off the network; see `VillagerWindows.visitIntent`. */
  queueVisit(id: string, villager: string, then?: string) {
    this.queue(id, () => this.windows.visitIntent(villager, then));
  }

  /** Queues a click for the next tick, if the player can act and it asks for anything. Nothing in the payload is read until the player is known to act. */
  private queue(id: string, intentOf: () => QueuedAction | undefined) {
    if (!this.world.canAct(id)) return;
    const action = intentOf();
    if (!action) return;
    this.trading.cancel(id);
    this.queuedActions.set(id, action);
  }

  /** `target` comes straight off the network; see `ThievingTargets.pickpocketIntent`. */
  queuePickpocket(id: string, target: unknown) {
    this.queue(id, () => this.thieving.pickpocketIntent(id, target));
  }

  /** `stall` comes straight off the network; see `ThievingTargets.stealIntent`. */
  queueSteal(id: string, stall: unknown) {
    this.queue(id, () => this.thieving.stealIntent(id, stall));
  }

  /** `strongbox` comes straight off the network; see `ThievingTargets.openIntent`. */
  queueOpen(id: string, strongbox: unknown) {
    this.queue(id, () => this.thieving.openIntent(id, strongbox));
  }

  /** Queues a crossing for an obstacle named by the client. */
  queueCross(id: string, obstacle: unknown) {
    this.queue(id, () => this.agility.crossIntent(id, obstacle));
  }

  /** Whether the player is busy this tick: stunned or crossing an Agility obstacle (#236). */
  isBusy(id: string) {
    return this.world.isBusy(id);
  }

  /** Makes the player busy for `ticks` from now: whatever they were doing stops, and their clicks are ignored until it ends (#236). */
  makeBusy(id: string, ticks: number, busy: { hittable: boolean }) {
    this.world.makeBusy(id, ticks, busy);
  }

  /** `choice` comes straight off the network; see `VillagerWindows.choose`. */
  choose(id: string, choice: number) {
    if (Number.isInteger(choice) && this.windows.windowOf(id, "talk"))
      this.trading.cancel(id);
    this.windows.choose(id, choice);
  }

  /** The player closed the conversation, so walking away later says nothing. */
  endTalk(id: string) {
    this.windows.close(id, "talk");
  }

  closeBank(id: string) {
    this.windows.close(id, "bank");
  }

  /** Both come straight off the network; see `Bank.deposit`. */
  deposit(id: string, slot: number, amount: number) {
    if (
      isInventorySlot(slot) &&
      isAmount(amount) &&
      this.windows.windowOf(id, "bank")
    )
      this.trading.cancel(id);
    this.bank.deposit(id, slot, amount);
  }

  depositInventory(id: string) {
    if (this.windows.windowOf(id, "bank")) this.trading.cancel(id);
    this.bank.depositInventory(id);
  }

  /** Both come straight off the network; see `Bank.withdraw`. */
  withdraw(id: string, slot: number, amount: number) {
    if (
      isBankSlot(slot) &&
      isAmount(amount) &&
      this.windows.windowOf(id, "bank")
    )
      this.trading.cancel(id);
    this.bank.withdraw(id, slot, amount);
  }

  /** Both come straight off the network; see `Bank.moveBankItem`. */
  moveBankItem(id: string, from: number, to: number) {
    if (isBankSlot(from) && isBankSlot(to) && this.windows.windowOf(id, "bank"))
      this.trading.cancel(id);
    this.bank.moveBankItem(id, from, to);
  }

  closeStore(id: string) {
    this.windows.close(id, "store");
  }

  /** Comes straight off the network; see `GeneralStore.deal`. */
  deal(id: string, intent: Deal) {
    if (
      Array.isArray(intent?.buy) &&
      Array.isArray(intent?.sell) &&
      this.windows.windowOf(id, "store")
    )
      this.trading.cancel(id);
    this.store.deal(id, intent);
  }

  closeBarter(id: string) {
    this.windows.close(id, "barter");
  }

  /** Comes straight off the network; see `JoryRound.barter`. */
  barter(id: string, intent: BarterIntent) {
    if (
      Number.isInteger(intent?.swap) &&
      Number.isInteger(intent?.arrival) &&
      this.windows.windowOf(id, "barter")
    )
      this.trading.cancel(id);
    this.jory.barter(id, intent);
  }

  /** `groundItem` comes straight off the network; see `Taking.takeIntent`. */
  queueTake(id: string, groundItem: string) {
    this.queue(id, () => this.taking.takeIntent(id, groundItem));
  }

  /** Queues an eat for a valid inventory slot. */
  queueEat(id: string, slot: number) {
    if (!this.world.canAct(id) || !isInventorySlot(slot)) return;
    this.trading.cancel(id);
    this.world.queuedEats.set(id, slot);
  }

  /** Queues a drop for a valid inventory slot and a positive whole amount. */
  queueDrop(id: string, slot: number, amount: number) {
    if (!this.world.canAct(id) || !isInventorySlot(slot) || !isAmount(amount))
      return;
    this.trading.cancel(id);
    this.world.queuedDrops.set(id, { slot, amount });
  }

  /** A drag; both come straight off the network. See `Inventory.moveItem`. */
  moveItem(id: string, from: number, to: number) {
    if (isInventorySlot(from) && isInventorySlot(to)) this.trading.cancel(id);
    this.inventory.moveItem(id, from, to);
  }

  /** `slot` and `base` come straight off the network; see `mixPotion`. */
  mix(id: string, slot: number, base?: unknown) {
    if (isInventorySlot(slot)) this.trading.cancel(id);
    mixPotion(this.world, id, slot, base);
  }

  /** Comes straight off the network; see `editAbilityBar`. */
  editAbilityBar(id: string, intent: unknown) {
    editAbilityBar(this.world, id, intent);
  }

  /** Comes straight off the network; see `pinSkill`. */
  pinSkill(id: string, intent: { skill: string; pinned: boolean }) {
    pinSkill(this.world, id, intent);
  }

  /** `spell` comes straight off the network; see `pickSpell`. */
  pickSpell(id: string, spell: unknown) {
    if (isCombatSpell(spell)) this.trading.cancel(id);
    pickSpell(this.world, id, spell);
  }

  /** Comes straight off the network; see `castIntent`. */
  queueCast(id: string, intent: unknown) {
    this.queue(id, () => {
      const cast = castIntent(intent);
      if (!cast) return;
      const refusal = this.duels.optionRefusal(id, "noMagic");
      if (refusal) {
        this.world.tell(id, refusal);
        return;
      }
      if (cast.spell !== "coinTurn" && this.duels.inDuel(id)) {
        this.world.tell(id, "You can't teleport out of a duel.");
        return;
      }
      return cast;
    });
  }

  /** `prayer` comes straight off the network; see `togglePrayer`. */
  togglePrayer(id: string, prayer: unknown) {
    if (isPrayer(prayer)) this.trading.cancel(id);
    togglePrayer(this.world, this.duels, id, prayer);
  }

  /** `stance` comes straight off the network; see `PlayerAttackAction.setStance`. */
  setStance(id: string, stance: string) {
    if (isStance(stance) || isRangedStance(stance)) this.trading.cancel(id);
    this.attacks.setStance(id, stance);
  }

  /** `look` comes straight off the network; see `setAppearance`. */
  setAppearance(id: string, look: string) {
    setAppearance(this.world, id, look);
  }

  /** `slot` comes straight off the network; see `Gear.equip`. */
  equip(id: string, slot: number) {
    if (isInventorySlot(slot)) this.trading.cancel(id);
    this.gear.equip(id, slot);
  }

  /** `gearSlot` comes straight off the network; see `Gear.takeOff`. */
  takeOff(id: string, gearSlot: GearSlot) {
    if (GEAR_SLOTS.includes(gearSlot)) this.trading.cancel(id);
    this.gear.takeOff(id, gearSlot);
  }

  /** Whether this player can see the ground item with this id; the room sends them only those. */
  canSee(id: string, groundItem: string) {
    return this.taking.canSee(id, groundItem);
  }

  /** Restores the stalls and strongboxes this player emptied before leaving, as the events that emptied them. */
  emptiedFor(id: string) {
    return this.thieving.emptiedFor(id);
  }

  /** One tick, in the order of spec §6. */
  /** `saveDuelEnd` commits each duel that ends this tick; tests may leave it out. */
  tick(saveDuelEnd?: SaveDuelEnd) {
    this.state.tick++;
    this.duels.forgetDelivered();
    this.jory.advance();
    this.applyIntents();
    this.walking.advance();
    this.agility.advance();
    for (const skill of GATHERING_SKILLS) this.gathering.advance(skill);
    this.mounds.advance();
    this.firemaking.advanceFires();
    this.making.advance();
    this.firemaking.advanceLighting();
    this.windows.advanceVisits();
    this.trading.advance();
    this.thieving.advance();
    this.taking.advance();
    // Retaliation reads the player's action after this tick's orders and movement.
    this.walking.syncActions();
    this.attacks.advance();
    // Before eating and regeneration, so a duellist at 0 health has lost.
    this.duels.settle(saveDuelEnd);
    this.fighting.advanceEnemies();
    advancePlayerTimers(this.world, this.eating, this.quests);
    this.sites.advance();
    for (const enemy of this.enemies.returnDead(this.state.tick))
      this.events.push({ type: "enemyReturned", enemy });
    this.world.groundItems.advance(this.state.tick);
    this.store.advance(this.state.tick);
  }

  private applyIntents() {
    for (const [id, intent] of this.queuedActions) {
      this.attacks.clearLastKnifeRetry(id);
      if (intent.kind === "fighting") this.attacks.start(id, intent.target);
      else this.walking.start(id, intent);
    }
    this.queuedActions.clear();
    applySlotIntents(this.world, this.eating);
    this.logouts.apply();
    for (const id of this.loggedOut)
      this.trading.cancel(id, "chose to log out");
  }
}
