import {
  ClientState,
  CloseCode,
  logger,
  Room,
  type Client,
  type Deferred,
} from "@colyseus/core";
import { StateView } from "@colyseus/schema";
import {
  BANK_MOVE_INTENT,
  CHAT,
  CLOSE_BANK_INTENT,
  CLOSE_TRADE_INTENT,
  TOGGLE_DUEL_OPTION_INTENT,
  FORFEIT_INTENT,
  ACCEPT_TRADE_INTENT,
  OFFER_TRADE_ITEM_INTENT,
  WITHDRAW_TRADE_ITEM_INTENT,
  DEPOSIT_INTENT,
  DEPOSIT_INVENTORY_INTENT,
  WITHDRAW_INTENT,
  GATHERING,
  GATHERING_SKILLS,
  CHOOSE_INTENT,
  CLOSE_STORE_INTENT,
  BARTER_INTENT,
  CLOSE_BARTER_INTENT,
  DEAL_INTENT,
  DROP_INTENT,
  MOVE_INTENT,
  BURY_INTENT,
  PRAY_INTENT,
  OFFER_INTENT,
  QUEST_OFFER_INTENT,
  EAT_INTENT,
  LIGHT_INTENT,
  MIX_INTENT,
  END_TALK_INTENT,
  EQUIP_INTENT,
  EVENTS,
  LIST_FRIENDS_INTENT,
  LIST_IGNORES_INTENT,
  LOGOUT_INTENT,
  MAKE_INTENT,
  MAX_CHAT_LENGTH,
  MAX_CHAT_LINE_LENGTH,
  PIN_INTENT,
  SPELL_INTENT,
  ABILITY_BAR_INTENT,
  CAST_INTENT,
  PRAYER_INTENT,
  STANCE_INTENT,
  APPEARANCE_INTENT,
  TARGET_INTENT,
  ATTACK_PLAYER_INTENT,
  SAVE_INTERVAL_TICKS,
  SERVER_LINE,
  TAKE_INTENT,
  TAKE_OFF_INTENT,
  TAKEN_OVER_CLOSE_CODE,
  TICK_DRIVER_MS,
  TICK_MS,
  VISIT_INTENT,
  PICKPOCKET_INTENT,
  STEAL_INTENT,
  GATHER_MOUND_INTENT,
  OPEN_INTENT,
  CROSS_INTENT,
  WALK_INTENT,
  type ChatLine,
  type GatheringIntent,
  type Deal,
  type GearSlot,
  type Tile,
} from "@runic/shared";
import { accountForToken, recordLastOnline } from "./accounts.ts";
import {
  readSave,
  writeDuelEnd,
  writeDuelStakes,
  writeSave,
  writeTrade,
  type PlayerSave,
} from "./saves.ts";
import { runCommand } from "./chatCommands.ts";
import type { BarterIntent } from "./jory.ts";
import { Simulation } from "./simulation.ts";
import type { SaveDuel, SaveDuelEnd } from "./duels.ts";
import type { CompleteTrade } from "./trading.ts";
import {
  ignoredBy,
  sendFriends,
  sendIgnores,
  tellFriendedBy,
} from "./social.ts";
import { tickStepper } from "./tickStepper.ts";
import { loadWorldRegion } from "./worldRegion.ts";

const region = loadWorldRegion();

export class WorldRoom extends Room {
  autoDispose = false;
  sim = new Simulation(region.tiles, Math.random, region.pools);
  state = this.sim.state;
  /** When everyone online was last saved, by the timer or an admin; undefined before the first. */
  lastSaveAt?: Date;
  /** Players whose connection is gone but whose lock still holds them here. */
  private dropped = new Map<
    string,
    { client: Client; seat: Deferred<Client> }
  >();

  /** The client being removed right now, who a duel they forfeit still needs to find. */
  private leaving?: Client;

  messages = {
    [WALK_INTENT]: (client: Client, to: Tile) =>
      this.sim.queueWalk(client.sessionId, to),
    [TARGET_INTENT]: (client: Client, enemy: string) =>
      this.sim.queueTarget(client.sessionId, enemy),
    [ATTACK_PLAYER_INTENT]: (client: Client, target: unknown) =>
      this.sim.queueAttackPlayer(client.sessionId, target),
    // Typed by hand, since fromEntries loses the keys the client's send() checks against.
    ...(Object.fromEntries(
      GATHERING_SKILLS.map((skill) => [
        GATHERING[skill].intent,
        (client: Client, site: string) =>
          this.sim.queueGather(client.sessionId, skill, site),
      ]),
    ) as Record<GatheringIntent, (client: Client, site: string) => void>),
    [MAKE_INTENT]: (
      client: Client,
      intent: { item: string; all: boolean; at?: Tile },
    ) => this.sim.queueMake(client.sessionId, intent),
    [VISIT_INTENT]: (
      client: Client,
      visit: { villager: string; then?: string },
    ) => this.sim.queueVisit(client.sessionId, visit?.villager, visit?.then),
    [PICKPOCKET_INTENT]: (client: Client, mark: string) =>
      this.sim.queuePickpocket(client.sessionId, mark),
    [STEAL_INTENT]: (client: Client, stall: unknown) =>
      this.sim.queueSteal(client.sessionId, stall),
    [CROSS_INTENT]: (client: Client, obstacle: unknown) =>
      this.sim.queueCross(client.sessionId, obstacle),
    [GATHER_MOUND_INTENT]: (client: Client, mound: unknown) =>
      this.sim.queueGatherMound(client.sessionId, mound),
    [OPEN_INTENT]: (client: Client, strongbox: unknown) =>
      this.sim.queueOpen(client.sessionId, strongbox),
    [CHOOSE_INTENT]: (client: Client, choice: number) =>
      this.sim.choose(client.sessionId, choice),
    [END_TALK_INTENT]: (client: Client) => this.sim.endTalk(client.sessionId),
    [DEAL_INTENT]: (client: Client, deal: Deal) =>
      this.sim.deal(client.sessionId, deal),
    [CLOSE_STORE_INTENT]: (client: Client) =>
      this.sim.closeStore(client.sessionId),
    [BARTER_INTENT]: (client: Client, intent: BarterIntent) =>
      this.sim.barter(client.sessionId, intent),
    [CLOSE_BARTER_INTENT]: (client: Client) =>
      this.sim.closeBarter(client.sessionId),
    [PRAY_INTENT]: (client: Client, at: Tile) =>
      this.sim.queuePray(client.sessionId, at),
    [OFFER_INTENT]: (client: Client, at: Tile) =>
      this.sim.queueOfferBones(client.sessionId, at),
    [QUEST_OFFER_INTENT]: (client: Client, at: Tile) =>
      this.sim.queueOfferQuestBone(client.sessionId, at),
    [BURY_INTENT]: (client: Client, slot: number) =>
      this.sim.queueBury(client.sessionId, slot),
    [EAT_INTENT]: (client: Client, slot: number) =>
      this.sim.queueEat(client.sessionId, slot),
    [DROP_INTENT]: (client: Client, drop: { slot: number; amount: number }) =>
      this.sim.queueDrop(client.sessionId, drop?.slot, drop?.amount),
    [MOVE_INTENT]: (client: Client, move: { from: number; to: number }) =>
      this.sim.moveItem(client.sessionId, move?.from, move?.to),
    [MIX_INTENT]: (client: Client, mix: { slot: number; base?: string }) =>
      this.sim.mix(client.sessionId, mix?.slot, mix?.base),
    [LIGHT_INTENT]: (client: Client, slot: number) =>
      this.sim.queueLight(client.sessionId, slot),
    [DEPOSIT_INTENT]: (
      client: Client,
      deposit: { slot: number; amount: number },
    ) => this.sim.deposit(client.sessionId, deposit?.slot, deposit?.amount),
    [WITHDRAW_INTENT]: (
      client: Client,
      withdraw: { slot: number; amount: number },
    ) => this.sim.withdraw(client.sessionId, withdraw?.slot, withdraw?.amount),
    [DEPOSIT_INVENTORY_INTENT]: (client: Client) =>
      this.sim.depositInventory(client.sessionId),
    [BANK_MOVE_INTENT]: (client: Client, move: { from: number; to: number }) =>
      this.sim.moveBankItem(client.sessionId, move?.from, move?.to),
    [CLOSE_BANK_INTENT]: (client: Client) =>
      this.sim.closeBank(client.sessionId),
    [OFFER_TRADE_ITEM_INTENT]: (
      client: Client,
      offer: { slot: number; item: string; amount: number },
    ) =>
      this.sim.offerTradeItem(
        client.sessionId,
        offer?.slot,
        offer?.item,
        offer?.amount,
      ),
    [WITHDRAW_TRADE_ITEM_INTENT]: (
      client: Client,
      withdraw: { index: number; item: string; amount: number },
    ) =>
      this.sim.withdrawTradeItem(
        client.sessionId,
        withdraw?.index,
        withdraw?.item,
        withdraw?.amount,
      ),
    [ACCEPT_TRADE_INTENT]: (client: Client, revision: number) =>
      this.sim.acceptTrade(
        client.sessionId,
        revision,
        this.saveTrade,
        this.saveDuel,
      ),
    [CLOSE_TRADE_INTENT]: (client: Client) =>
      this.sim.closeTrade(client.sessionId),
    [FORFEIT_INTENT]: (client: Client) =>
      this.sim.forfeitDuel(client.sessionId),
    [TOGGLE_DUEL_OPTION_INTENT]: (client: Client, option: unknown) =>
      this.sim.toggleDuelOption(client.sessionId, option),
    [TAKE_INTENT]: (client: Client, groundItem: string) =>
      this.sim.queueTake(client.sessionId, groundItem),
    [EQUIP_INTENT]: (client: Client, slot: number) =>
      this.sim.equip(client.sessionId, slot),
    [TAKE_OFF_INTENT]: (client: Client, slot: GearSlot) =>
      this.sim.takeOff(client.sessionId, slot),
    [PIN_INTENT]: (
      client: Client,
      intent: { skill: string; pinned: boolean },
    ) => this.sim.pinSkill(client.sessionId, intent),
    [STANCE_INTENT]: (client: Client, stance: string) =>
      this.sim.setStance(client.sessionId, stance),
    [PRAYER_INTENT]: (client: Client, prayer: unknown) =>
      this.sim.togglePrayer(client.sessionId, prayer),
    [ABILITY_BAR_INTENT]: (client: Client, intent: unknown) =>
      this.sim.editAbilityBar(client.sessionId, intent),
    [SPELL_INTENT]: (client: Client, spell: unknown) =>
      this.sim.pickSpell(client.sessionId, spell),
    [CAST_INTENT]: (client: Client, intent: unknown) =>
      this.sim.queueCast(client.sessionId, intent),
    [APPEARANCE_INTENT]: (client: Client, look: string) =>
      this.sim.setAppearance(client.sessionId, look),
    [LOGOUT_INTENT]: (client: Client) => this.sim.queueLogout(client.sessionId),
    // Asked for by the client once it listens, since a message sent during the join would arrive first.
    [LIST_FRIENDS_INTENT]: (client: Client) => sendFriends(this, client),
    [LIST_IGNORES_INTENT]: (client: Client) => sendIgnores(client),
    // Not through the simulation: chat skips the tick, and a dead player can still talk (D8).
    [CHAT]: (client: Client, line: string) => {
      const text = typeof line === "string" ? line.trim() : "";
      // A command limits its own message; this only bounds the line.
      if (text.startsWith("/") && text.length <= MAX_CHAT_LINE_LENGTH)
        return runCommand(this, client, text.slice(1));
      if (!text.startsWith("/")) this.say(client, text, false);
    },
  };

  /** Public chat or, from `/e`, an emote: `text` is trimmed, and one empty or over the limit is dropped. */
  say(client: Client, text: string, emote: boolean) {
    if (!text || text.length > MAX_CHAT_LENGTH) return;
    const { id, username } = client.auth;
    const ignoring = ignoredBy(id);
    // Dropped here, not hidden by the client, so an ignored player's words never reach you.
    this.broadcast(
      CHAT,
      { id: client.sessionId, username, text, emote } satisfies ChatLine,
      { except: this.clients.filter((other) => ignoring.has(other.auth.id)) },
    );
  }

  // Static, so a refused token fails at matchmaking, before any seat is reserved.
  static async onAuth(token: string) {
    return accountForToken(token);
  }

  onCreate() {
    // Not setFixedTimestep(step, 1000/300): its 300 ms timer drifts against its own
    // accumulator and runs two ticks back to back every ~30 ticks (see #17).
    this.setTimestep(
      tickStepper(() => {
        this.sim.tick(this.saveDuelEnd);
        for (const [id, { seat }] of this.dropped) {
          if (!this.sim.lockRunning(id)) seat.reject();
        }
        if (this.sim.state.tick % SAVE_INTERVAL_TICKS === 0)
          this.saveEveryone();
        this.updateViews();
        this.broadcastPatch();
        const events = this.sim.events.splice(0);
        if (
          events.some(
            (event) =>
              event.type === "tradeOffers" ||
              event.type === "duelStarted" ||
              event.type === "duelEnded",
          )
        ) {
          for (const client of this.clients) {
            const visible = events.filter(
              (event) =>
                (event.type !== "tradeOffers" &&
                  event.type !== "duelStarted" &&
                  event.type !== "duelEnded") ||
                event.player === client.sessionId,
            );
            if (visible.length) client.send(EVENTS, visible);
          }
        } else if (events.length) this.broadcast(EVENTS, events);
        // Flush trade cancellation to both players before closing the connection.
        for (const id of this.sim.loggedOut.splice(0)) {
          this.clients.getById(id)?.leave(CloseCode.CONSENTED);
        }
      }),
      TICK_DRIVER_MS,
    );
    // After the timestep, never as a class field: with no step set yet, null starts
    // a 16 ms clock.tick() loop that eats the step's deltaTime and starves it.
    this.patchRate = null;
  }

  async onJoin(client: Client) {
    // Before any wait, so no patch reaches this client before its view filters ground items.
    client.view = new StateView();
    // A login still waiting below has no player yet, and this newer one replaces it.
    for (const other of this.sameAccount(client)) {
      if (!this.sim.state.players.has(other.sessionId))
        other.leave(TAKEN_OVER_CLOSE_CODE);
    }
    while (this.sameAccount(client).some((other) => this.held(other))) {
      await new Promise((tick) => this.clock.setTimeout(tick, TICK_MS));
      if (client.state === ClientState.LEAVING) return;
    }
    const takingOver = this.sameAccount(client);
    // A login kicked above can still be leaving; only one with a character makes this a take-over.
    const loggedInElsewhere = takingOver.some((old) =>
      this.sim.state.players.has(old.sessionId),
    );
    for (const old of takingOver) {
      this.saveAndRemove(old);
      old.leave(TAKEN_OVER_CLOSE_CODE);
    }
    this.sim.addPlayer(
      client.sessionId,
      readSave(client.auth.id),
      client.auth.username,
    );
    recordLastOnline(client.auth.id);
    const missed = [
      ...this.sim.emptiedFor(client.sessionId),
      ...this.sim.duelResultFor(client.sessionId),
    ];
    // Colyseus queues sends during onJoin until the client acknowledges the join.
    if (missed.length) client.send(EVENTS, missed);
    // A take-over is the same player logging in again, so their friends hear nothing.
    if (!loggedInElsewhere) tellFriendedBy(this, client, "logged in");
  }

  /**
   * With no seat held, core goes straight on to onLeave. A shutdown comes through here
   * too: it can't hold a seat, and its onLeave saves everyone before the database closes.
   */
  onDrop(client: Client, code: number) {
    const id = client.sessionId;
    // A duellist's seat is held even with no lock, so the duel can settle their forfeit (#479).
    if (
      code === CloseCode.SERVER_SHUTDOWN ||
      (!this.sim.lockRunning(id) && !this.sim.inDuel(id))
    )
      return;
    this.sim.dropPlayer(id);
    this.dropped.set(id, {
      client,
      seat: this.allowReconnection(client, "manual"),
    });
  }

  onReconnect(client: Client) {
    this.dropped.delete(client.sessionId);
    this.sim.reconnectPlayer(client.sessionId);
    const missed = [
      ...this.sim.duelStateFor(client.sessionId),
      ...this.sim.duelResultFor(client.sessionId),
    ];
    if (missed.length) client.send(EVENTS, missed);
  }

  onLeave(client: Client) {
    this.dropped.delete(client.sessionId);
    // No player means a take-over already removed it, or the login never finished.
    const loggedIn = this.sim.state.players.has(client.sessionId);
    this.saveAndRemove(client);
    if (loggedIn) {
      recordLastOnline(client.auth.id);
      tellFriendedBy(this, client, "logged out");
    }
  }

  /**
   * Adds to each view its own player and the ground items it can see. Visibility only grows until a ground item goes. No view.remove is needed then: a view
   * keeps no list of what it holds, and leaving the map clears the item's view bits.
   */
  private updateViews() {
    for (const client of this.clients) {
      const { view } = client;
      // Their own player, so their bank reaches them alone. Here rather than on join, so a reconnect's view gets it too.
      const own = this.sim.state.players.get(client.sessionId);
      if (view && own && !view.has(own)) view.add(own);
      for (const [id, groundItem] of this.sim.state.groundItems) {
        if (
          view &&
          !view.has(groundItem) &&
          this.sim.canSee(client.sessionId, id)
        )
          view.add(groundItem);
      }
    }
  }

  /** The one definition of online, for chat commands and friends lists (see `World`). */
  onlinePlayers() {
    return this.online().filter((client) =>
      this.sim.state.players.has(client.sessionId),
    );
  }

  /** Each online player's username and whether their connection has dropped, for the admin dashboard. */
  onlineForAdmin() {
    return this.onlinePlayers().map((client) => ({
      username: client.auth.username as string,
      dropped: this.dropped.has(client.sessionId),
    }));
  }

  /**
   * Saves and logs out the named online player at once, ignoring any combat lock. A dropped
   * player's seat is rejected, since leave() can't reach them. Returns the account's own
   * username, or undefined if they aren't online.
   */
  kick(username: string) {
    const client = this.onlineNamed(username);
    if (!client) return undefined;
    const held = this.dropped.get(client.sessionId);
    // CONSENTED, so the client treats it as a logout and doesn't rejoin.
    if (held) held.seat.reject();
    else client.leave(CloseCode.CONSENTED);
    return client.auth.username as string;
  }

  /**
   * One line in the server's own style, for the named online player alone or, with no name,
   * for everyone. Ignore lists and `/r` don't apply. False if the named player isn't online.
   */
  sendServerLine(line: string, toUsername?: string) {
    if (toUsername === undefined) {
      this.broadcast(SERVER_LINE, line);
      return true;
    }
    const client = this.onlineNamed(toUsername);
    client?.send(SERVER_LINE, line);
    return client !== undefined;
  }

  /** The named online player's save as it stands now, built without writing; undefined if they aren't online. */
  liveSaveOf(username: string) {
    const client = this.onlineNamed(username);
    return client && this.sim.saveOf(client.sessionId);
  }

  /** The online player with this username in any case, a dropped one included. */
  private onlineNamed(username: string) {
    const lower = username.toLowerCase();
    return this.onlinePlayers().find(
      (client) => client.auth.username.toLowerCase() === lower,
    );
  }

  private online() {
    return [
      ...(this.leaving ? [this.leaving] : []),
      ...this.clients,
      ...[...this.dropped.values()].map(({ client }) => client),
    ];
  }

  private sameAccount(client: Client) {
    return this.online().filter(
      (other) => other !== client && other.auth.id === client.auth.id,
    );
  }

  /** Dropped and not yet gone counts, or onLeave's save could come after the new login's read. */
  private held(client: Client) {
    return (
      this.dropped.has(client.sessionId) ||
      this.sim.lockRunning(client.sessionId)
    );
  }

  /** Does nothing for a client who was already taken over. */
  private saveAndRemove(client: Client) {
    // The leaver may no longer be listed by the time their duel settles.
    this.leaving = client;
    try {
      this.sim.removePlayer(
        client.sessionId,
        (save) => writeSave(client.auth.id, save),
        this.saveDuelEnd,
      );
    } finally {
      this.leaving = undefined;
    }
  }

  private saveTrade: CompleteTrade = (event, mine, theirs) => {
    const client = this.clients.getById(event.player);
    const other = this.clients.getById(event.other);
    const mySave = this.sim.saveOf(event.player);
    const theirSave = this.sim.saveOf(event.other);
    if (!client || !other || !mySave || !theirSave) return false;

    try {
      writeTrade(
        {
          accountId: client.auth.id,
          otherAccountId: other.auth.id,
          offer: event.yours,
          otherOffer: event.theirs,
        },
        { ...mySave, inventory: mine.items, inventoryCounts: mine.counts },
        {
          ...theirSave,
          inventory: theirs.items,
          inventoryCounts: theirs.counts,
        },
      );
      return true;
    } catch (error) {
      logger.error("Could not save the trade", error);
      return false;
    }
  };

  private saveDuel: SaveDuel = ([one, two]) => {
    const client = this.clients.getById(one.id);
    const opponent = this.clients.getById(two.id);
    const mySave = this.sim.saveOf(one.id);
    const theirSave = this.sim.saveOf(two.id);
    if (!client || !opponent || !mySave || !theirSave) return "unsaved";

    try {
      const saved = writeDuelStakes([
        {
          held: {
            accountId: client.auth.id,
            opponentAccountId: opponent.auth.id,
            stake: one.stake,
          },
          save: {
            ...mySave,
            ...one.at,
            inventory: one.inventory.items,
            inventoryCounts: one.inventory.counts,
          },
        },
        {
          held: {
            accountId: opponent.auth.id,
            opponentAccountId: client.auth.id,
            stake: two.stake,
          },
          save: {
            ...theirSave,
            ...two.at,
            inventory: two.inventory.items,
            inventoryCounts: two.inventory.counts,
          },
        },
      ]);
      return saved ? "saved" : "unsettledStake";
    } catch (error) {
      logger.error("Could not save the duel", error);
      return "unsaved";
    }
  };

  /** A dropped duellist is still in the pen, so both are looked up among everyone online. */
  private saveDuelEnd: SaveDuelEnd = ({ winner, options, players }) => {
    const [one, two] = players.map((payout) => ({
      ...payout,
      client: this.online().find(({ sessionId }) => sessionId === payout.id),
      save: this.sim.saveOf(payout.id),
    }));
    if (!one?.client || !two?.client || !one.save || !two.save) return false;
    const paid = (side: typeof one, save: PlayerSave) => ({
      ...save,
      inventory: side.inventory.items,
      inventoryCounts: side.inventory.counts,
      bank: side.bank.items,
      bankCounts: side.bank.counts,
    });

    try {
      writeDuelEnd(
        {
          accountId: one.client.auth.id,
          opponentAccountId: two.client.auth.id,
          stake: one.stake,
          opponentStake: two.stake,
          options,
          result: winner === undefined ? "draw" : "win",
          winnerAccountId:
            winner === undefined
              ? null
              : (winner === one.id ? one : two).client!.auth.id,
        },
        paid(one, one.save),
        paid(two, two.save),
      );
      return true;
    } catch (error) {
      logger.error("Could not save the end of the duel", error);
      return false;
    }
  };

  /** Saves every online player now; returns how many had a character to save. */
  saveEveryone() {
    const saved = this.online().filter((client) => this.save(client)).length;
    this.lastSaveAt = new Date();
    return saved;
  }

  /** False if the client has no character yet, or no longer. */
  private save(client: Client) {
    const save = this.sim.saveOf(client.sessionId);
    if (save) writeSave(client.auth.id, save);
    return save !== undefined;
  }
}
