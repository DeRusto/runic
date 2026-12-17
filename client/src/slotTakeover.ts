import type { OpenMenu } from "./characterSheet.ts";

type SlotMenu = Parameters<OpenMenu>[1];

/** How a window or spell handles an occupied inventory slot. */
export type SlotTakeover = {
  click: "menu" | ((slot: number, item: string) => void);
  menu: (slot: number, item: string) => SlotMenu;
};

export type InventoryClicks = ReturnType<typeof createInventoryClicks>;

/** Routes one room's inventory clicks and keeps Coin-turn and its controls in sync. */
export function createInventoryClicks(openMenu: OpenMenu) {
  const windows = new Map<"trade" | "villager", SlotTakeover>();
  let coinTurn: SlotTakeover | undefined;
  let dismissMenu: ReturnType<OpenMenu>;
  const observers: ((armed: boolean) => void)[] = [];

  const invalidateMenu = () => {
    dismissMenu?.();
    dismissMenu = undefined;
  };
  const setCoinTurn = (selection: SlotTakeover | undefined) => {
    invalidateMenu();
    if (coinTurn === selection) return;
    coinTurn = selection;
    for (const observe of observers) observe(!!coinTurn);
  };

  const ownerFor = () =>
    coinTurn ?? windows.get("trade") ?? windows.get("villager");
  const showMenu = (event: MouseEvent, choices: SlotMenu) => {
    invalidateMenu();
    if (choices.length) dismissMenu = openMenu(event, choices);
  };

  return {
    invalidateMenu,
    openWindow(owner: SlotTakeover, kind: "trade" | "villager" = "villager") {
      windows.set(kind, owner);
      setCoinTurn(undefined);
    },
    closeWindow(owner: SlotTakeover, kind: "trade" | "villager" = "villager") {
      if (windows.get(kind) !== owner) return;
      windows.delete(kind);
      setCoinTurn(undefined);
    },
    reset() {
      windows.clear();
      setCoinTurn(undefined);
    },
    setCoinTurn,
    coinTurnArmed: () => !!coinTurn,
    onCoinTurnChange(observe: (armed: boolean) => void) {
      observers.push(observe);
      observe(!!coinTurn);
    },
    click(event: MouseEvent, slot: number, item: string, fallback: () => void) {
      if (!item) return;
      const owner = ownerFor();
      if (!owner) return fallback();
      if (owner.click !== "menu") return owner.click(slot, item);
      const choices = owner.menu(slot, item);
      if (choices.length === 1) choices[0]![1]();
      else showMenu(event, choices);
    },
    menu(
      event: MouseEvent,
      slot: number,
      item: string,
      fallback: () => SlotMenu,
    ) {
      if (!item) return;
      const owner = ownerFor();
      showMenu(event, owner ? owner.menu(slot, item) : fallback());
    },
  };
}
