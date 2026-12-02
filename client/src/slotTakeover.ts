import type { OpenMenu } from "./characterSheet.ts";

type SlotMenu = Parameters<OpenMenu>[1];

/** How a window or spell handles an occupied inventory slot. */
export type SlotTakeover = {
  click: (slot: number, item: string) => void;
  menu: (slot: number, item: string) => SlotMenu;
};

export type InventoryClicks = ReturnType<typeof createInventoryClicks>;

/** Routes one room's inventory clicks and keeps Coin-turn and its controls in sync. */
export function createInventoryClicks(openMenu: OpenMenu) {
  let windowOwner: SlotTakeover | undefined;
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

  return {
    openWindow(owner: SlotTakeover) {
      windowOwner = owner;
      setCoinTurn(undefined);
    },
    closeWindow(owner: SlotTakeover) {
      if (windowOwner !== owner) return;
      windowOwner = undefined;
      setCoinTurn(undefined);
    },
    reset() {
      windowOwner = undefined;
      setCoinTurn(undefined);
    },
    setCoinTurn,
    coinTurnArmed: () => !!coinTurn,
    onCoinTurnChange(observe: (armed: boolean) => void) {
      observers.push(observe);
      observe(!!coinTurn);
    },
    click(slot: number, item: string, fallback: () => void) {
      if (!item) return;
      const owner = coinTurn ?? windowOwner;
      if (owner) owner.click(slot, item);
      else fallback();
    },
    menu(
      event: MouseEvent,
      slot: number,
      item: string,
      fallback: () => SlotMenu,
    ) {
      if (!item) return;
      invalidateMenu();
      const owner = coinTurn ?? windowOwner;
      dismissMenu = openMenu(
        event,
        owner ? owner.menu(slot, item) : fallback(),
      );
    },
  };
}
