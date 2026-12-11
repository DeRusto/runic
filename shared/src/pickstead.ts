import type { DialogueLine, Villager } from "./dialogue.ts";

// Defined here, not imported from dialogue.ts, which imports this file.
const villager = (text: string): DialogueLine => ({
  speaker: "villager",
  text,
});
const you = (text: string): DialogueLine => ({ speaker: "you", text });

const buyCider = {
  text: "A cider, please.",
  to: "cider",
  action: "buyDrink",
} as const;

/** Pickstead's two villagers (#389): neither keeps a bank or a coin store, and Wenna's one drink is all she sells. */
export const PICKSTEAD_VILLAGERS = {
  brannoc: {
    name: "Brannoc",
    role: "foreman",
    start: "greet",
    nodes: {
      greet: {
        lines: [
          villager("Brannoc. I run the diggings, such as they are."),
          villager("Newcomer? Ask about the veins before you swing at one."),
        ],
        choices: [
          { text: "What's in these hills?", to: "veins" },
          { text: "Where do I smelt it?", to: "smelt" },
          { text: "Bye.", to: "bye" },
        ],
      },
      veins: {
        lines: [
          you("What's in these hills?"),
          villager(
            "Duskite, a dark ore that wants Mining 30. The veins hold three mines each and fill again in time.",
          ),
          villager(
            "Half the mines give a lump of bluestone as well. Now and then a gem: Murkstone, Gloamglass, or a Nightheart if you're lucky.",
          ),
        ],
        then: "greet",
      },
      smelt: {
        lines: [
          you("Where do I smelt it?"),
          villager(
            "The furnace and the anvil by the road are free to use. Bring a hammer. Emberite and bluestone make Brightember; Duskite ore makes Duskite.",
          ),
        ],
        then: "greet",
      },
      bye: { lines: [you("Bye."), villager("Mind the scree.")] },
    },
  },
  wenna: {
    name: "Wenna",
    role: "barkeep",
    start: "greet",
    nodes: {
      greet: {
        lines: [
          villager("Wenna. Cider's all I pour, and it's all I've got."),
          villager("No meals here. Cook your own."),
        ],
        choices: [
          buyCider,
          { text: "Heard any rumours?", to: "rumours" },
          { text: "Bye.", to: "bye" },
        ],
      },
      cider: {
        lines: [you("A cider, please."), villager("Here you are.")],
        then: "greet",
      },
      rumours: {
        lines: [
          you("Heard any rumours?"),
          villager(
            "South-west of the road, the Wilderness. Outlaws there attack on sight, and anyone who falls drops everything but their toolbelt.",
          ),
          villager(
            "Past the Grimfells, east, folk speak of the Saltfen: a salt marsh, and the sea beyond it. I haven't been.",
          ),
        ],
        then: "greet",
      },
      bye: { lines: [you("Bye."), villager("Come back thirsty.")] },
    },
  },
} satisfies Record<string, Villager>;
