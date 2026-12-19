import {
  ATTACK_PLAYER_INTENT,
  CHAT,
  combatLevel,
  MAX_CHAT_LINE_LENGTH,
  type PlayerOption,
} from "@runic/shared";
import { printChatLine } from "./bottomBar.ts";
import type { WorldConnection } from "./players.ts";

/** What right-clicking another player offers. Each does what its chat command does, and Message only fills in `/pm`. */
export function playerMenuChoices(room: WorldConnection, id: string) {
  const player = room.state.players.get(id)!;
  const { username } = player;
  // In PLAYER_OPTIONS order, which is the menu's.
  const choices: Record<PlayerOption, () => void> = {
    Trade: () => room.send(CHAT, `/trade ${username}`),
    Follow: () => room.send(CHAT, `/follow ${username}`),
    Attack: () => room.send(ATTACK_PLAYER_INTENT, id),
    Examine: () =>
      printChatLine(`${username}, combat level ${combatLevel(player.skills)}`),
    Message: () => {
      const input = document.getElementById("chat-input") as HTMLInputElement;
      // Setting the value fires no input event, so raise the limit here as bottomBar does.
      input.maxLength = MAX_CHAT_LINE_LENGTH;
      // Setting the value puts the caret at its end.
      input.value = `/pm ${username} `;
      input.focus();
    },
    Duel: () => room.send(CHAT, `/duel ${username}`),
  };
  return Object.entries(choices);
}
