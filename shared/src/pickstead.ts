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
          villager("New here? Ask about the veins before you swing at one."),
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
            "Duskite, mostly. Dark ore, stubborn, and it takes a practised arm. Work a vein dry and give it a while: it fills back in.",
          ),
          villager(
            "Bluestone turns up in the seams often enough, and now and then a gem. I've seen a Murkstone, a Gloamglass, and one Nightheart in all my years.",
          ),
        ],
        then: "greet",
      },
      smelt: {
        lines: [
          you("Where do I smelt it?"),
          villager(
            "Furnace and anvil by the road, help yourself. Duskite goes in as it comes. Bluestone and Emberite together give a brighter metal, if you've the knack.",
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
            "South-west of the road lies the Wilderness. Outlaws out there, and no law. Folk who fall in it don't get their things back.",
          ),
          villager(
            "East of here they talk of the Saltfen: salt marsh, and the sea past it. I haven't been.",
          ),
        ],
        then: "greet",
      },
      bye: { lines: [you("Bye."), villager("Come back thirsty.")] },
    },
  },
} satisfies Record<string, Villager>;
