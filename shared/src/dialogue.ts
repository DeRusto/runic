import { JORY } from "./barter.ts";
import { PICKSTEAD_VILLAGERS } from "./pickstead.ts";
import type { Tool } from "./tools.ts";

/** A conversation's line, said by the villager or by the player, whose words the chosen choice puts in their mouth. */
export type DialogueLine = { speaker: "villager" | "you"; text: string };

/** The actions a choice runs without a check that can refuse it, which a visit's `then` may also run. */
export type VisitAction = "giveTools" | "openStore" | "openBank" | "openBarter";

/**
 * What the server does when a choice is picked, once it has checked the player is still beside
 * the villager. `quest` runs the villager's own quest: it starts it, or takes the turn-in the
 * player's stage or its repeats ask for (#231). `buyDrink` sells Wenna's cider, and like a quest it keeps the node when the purchase is refused (#389). `collect` takes the item another villager's
 * quest stage has this villager hand over, as Aldous hands over Marta's parcel.
 */
export type DialogueAction = VisitAction | "quest" | "collect" | "buyDrink";

/** `to` is the node the conversation moves to. */
export type DialogueChoice = {
  text: string;
  to: string;
  action?: DialogueAction;
};

/**
 * Its lines, then its choices. With no choices, `then` names the node whose choices come next,
 * and with neither the conversation ends after the lines.
 */
export type DialogueNode = {
  lines: DialogueLine[];
  choices?: DialogueChoice[];
  then?: string;
};

/** A villager's name and job, as the dialogue box titles them ("Odo, blacksmith"), their conversation from `start`, and the tools their `giveTools` choice gives. */
export type Villager = {
  name: string;
  role: string;
  start: string;
  nodes: Record<string, DialogueNode>;
  tools?: readonly Tool[];
};

const villager = (text: string): DialogueLine => ({
  speaker: "villager",
  text,
});
const you = (text: string): DialogueLine => ({ speaker: "you", text });
const askForAxe = {
  text: "Can I have an axe and a tinderbox?",
  to: "tools",
  action: "giveTools",
} satisfies DialogueChoice;
const askForRod = {
  text: "Can I have a rod?",
  to: "rod",
  action: "giveTools",
} satisfies DialogueChoice;

const openMartasStore = {
  text: "What have you got?",
  to: "store",
  action: "openStore",
} satisfies DialogueChoice;

const seeMyBank = {
  text: "I'd like to see my bank.",
  to: "bank",
  action: "openBank",
} satisfies DialogueChoice;

/** Every villager, by id. Add one by adding a row (village spec §2). */
export const VILLAGERS = {
  // The prototype's lines, kept by the owner (#195), wired through the quest engine (#231):
  // the node the conversation opens with follows the player's progress on Odo's quest.
  odo: {
    name: "Odo",
    role: "blacksmith",
    start: "greet",
    tools: ["pickaxe", "hammer"],
    nodes: {
      greet: {
        lines: [villager("Morning. Odo's the name. I keep the forge.")],
        choices: [
          { text: "Got any work for me?", to: "work" },
          { text: "Can I use your furnace?", to: "furnace" },
          { text: "Have you got any tools?", to: "tools", action: "giveTools" },
          { text: "Bye.", to: "bye" },
        ],
      },
      work: {
        lines: [
          you("Got any work for me?"),
          villager(
            "Could do. I'm out of copper, and my back won't take the walk.",
          ),
          villager(
            "There's a vein past the east road. Bring me one copper ore and the forge is yours to use.",
          ),
        ],
        choices: [
          { text: "I'll fetch it.", to: "accept", action: "quest" },
          { text: "Not right now.", to: "later" },
        ],
      },
      accept: {
        lines: [
          you("I'll fetch it."),
          villager(
            "Good. Take a pickaxe if you're short of one. Mind the spiders.",
          ),
        ],
      },
      later: {
        lines: [you("Not right now."), villager("Forge'll still be here.")],
      },
      furnace: {
        lines: [
          you("Can I use your furnace?"),
          villager("Not till you've shown me you can find your own ore."),
        ],
        then: "greet",
      },
      tools: {
        lines: [
          you("Have you got any tools?"),
          villager(
            "Everyone who comes through gets a pickaxe and a hammer. Here.",
          ),
        ],
      },
      bye: { lines: [you("Bye."), villager("Mind how you go.")] },
      // Odo's quest stage, while the ore is asked for: the server checks the turn-in.
      quest: {
        lines: [
          villager("Any luck with that ore? The vein's past the east road."),
        ],
        choices: [
          { text: "I've got the ore. Here.", to: "ore", action: "quest" },
          { text: "Bye.", to: "bye" },
        ],
      },
      // The ore handed over: the forge is the player's.
      ore: {
        lines: [
          you("I've got the ore. Here."),
          villager(
            "Ha! That's the stuff. The forge is yours. Furnace and anvil, whenever you like.",
          ),
        ],
      },
      // Done, with Odo still taking ore for what he teaches about the veins (#75).
      repeat: {
        lines: [
          villager(
            "That ore keeps the forge hot. Bring me more and I'll teach you a trick or two for the veins.",
          ),
        ],
        choices: [
          { text: "Here's more ore.", to: "oreAgain", action: "quest" },
          { text: "Bye.", to: "bye" },
        ],
      },
      oreAgain: {
        lines: [
          you("Here's more ore."),
          villager("Good stuff. The trick's in the swing."),
        ],
      },
      forge: {
        lines: [
          villager(
            "Forge treating you well? Furnace and anvil are yours whenever you like.",
          ),
        ],
        choices: [
          // The identification chain's offer, once the forge quest and its repeats are done (#232).
          {
            text: "About the strange material the veins give...",
            to: "essence",
            action: "quest",
          },
          { text: "Bye.", to: "bye" },
        ],
      },
      // Odo's second quest (#232): the strange material the veins give, which he names.
      essence: {
        lines: [
          you("About the strange material the veins give..."),
          villager("That! Bring me a piece and I'll tell you what it is."),
        ],
      },
      essenceQuest: {
        lines: [
          villager(
            "Any luck with that strange stuff? The veins give it up now and then.",
          ),
        ],
        choices: [
          {
            text: "I've got a piece. Here.",
            to: "essenceGiven",
            action: "quest",
          },
          { text: "Bye.", to: "bye" },
        ],
      },
      essenceGiven: {
        lines: [
          you("I've got a piece. Here."),
          villager(
            "There it is. Essence, of a kind — the stuff runes are made from.",
          ),
          villager(
            "But I'll want proof it runs through every vein. Keep mining and bring me an essence from each: copper, iron and emberite. Then I'll teach you to know it on sight.",
          ),
        ],
      },
      proofQuest: {
        lines: [
          villager(
            "Proof, remember? An essence from every vein: copper, iron and emberite. Keep mining and they'll turn up.",
          ),
        ],
        choices: [
          { text: "Here are the three.", to: "taught", action: "quest" },
          { text: "Bye.", to: "bye" },
        ],
      },
      taught: {
        lines: [
          you("Here are the three."),
          villager(
            "Same stuff, every vein. Now watch — hold it to the light, like so.",
          ),
          villager(
            "There. From today you'll know it for rune essence, and the veins will give it up as essence too.",
          ),
          villager(
            "You'll make runes of it at the altar in Runestone Hollow, through the Boneyard and past the Emberite. Mind the bones.",
          ),
        ],
      },
      runes: {
        lines: [
          villager(
            "Essence to runes at the altar in Runestone Hollow, out past the Emberite. Mind the bones.",
          ),
        ],
        choices: [{ text: "Bye.", to: "bye" }],
      },
    },
  },
  // Marta's delivery (village spec §10): her store stays open from every node of it.
  marta: {
    name: "Marta",
    role: "storekeeper",
    start: "greet",
    nodes: {
      greet: {
        lines: [
          villager("Marta. I keep the store, for my sins."),
          villager("If it's not nailed down, I'll buy it off you."),
        ],
        choices: [
          openMartasStore,
          { text: "Anything I can help with?", to: "deliveryOffer" },
          { text: "Bye.", to: "bye" },
        ],
      },
      deliveryOffer: {
        lines: [
          you("Anything I can help with?"),
          villager("A delivery of mine never turned up. A whole parcel."),
          villager(
            "The carter swears he left it in the village. Will you find it?",
          ),
        ],
        choices: [
          { text: "I'll find it.", to: "deliveryAccepted", action: "quest" },
          openMartasStore,
          { text: "Bye.", to: "bye" },
        ],
      },
      deliveryAccepted: {
        lines: [
          you("I'll find it."),
          villager("Bless you. Try Aldous at the bank first."),
          villager("Folk leave all sorts with him."),
        ],
      },
      parcelWait: {
        lines: [villager("Any sign of my parcel? Try Aldous at the bank.")],
        choices: [openMartasStore, { text: "Bye.", to: "bye" }],
      },
      parcelReturn: {
        lines: [villager("Is that my parcel you've found?")],
        choices: [
          {
            text: "Here's your parcel.",
            to: "deliveryDone",
            action: "quest",
          },
          openMartasStore,
          { text: "Bye.", to: "bye" },
        ],
      },
      deliveryDone: {
        lines: [villager("My parcel, safe and sound. I owe you one.")],
        choices: [openMartasStore, { text: "Bye.", to: "bye" }],
      },
      // No lines, so the box closes as the store window opens.
      store: { lines: [] },
      bye: { lines: [you("Bye."), villager("Don't track mud in next time.")] },
    },
  },
  aldous: {
    name: "Aldous",
    role: "banker",
    start: "greet",
    nodes: {
      greet: {
        lines: [
          villager("Aldous, banker. Whatever you leave with me stays put."),
          villager("Spiders don't rob banks. Not yet, anyway."),
        ],
        choices: [seeMyBank, { text: "Bye.", to: "bye" }],
      },
      // While Marta's delivery wants the parcel (village spec §10).
      parcel: {
        lines: [
          villager("You'll be after Marta's parcel. The carter left it here."),
          villager("I've no idea why. I'm a bank, not a post office."),
        ],
        choices: [
          {
            text: "I'll take it to Marta.",
            to: "parcelGiven",
            action: "collect",
          },
          seeMyBank,
          { text: "Bye.", to: "bye" },
        ],
      },
      parcelGiven: {
        lines: [
          you("I'll take it to Marta."),
          villager("Here. Mind you don't drop it in the well."),
        ],
      },
      // No lines, so the box closes as the bank window opens.
      bank: { lines: [] },
      bye: { lines: [you("Bye."), villager("Safe roads.")] },
    },
  },
  // The Forester (#206). Bram is the build ticket's flavour name.
  bram: {
    name: "Bram",
    role: "forester",
    start: "greet",
    tools: ["axe", "tinderbox"],
    nodes: {
      greet: {
        lines: [
          villager("Bram. I look after the trees hereabouts."),
          villager(
            "Birch along the thicket, oak out east, and worse in the Boneyard.",
          ),
        ],
        choices: [
          askForAxe,
          { text: "Any work going?", to: "trailOffer" },
          { text: "Bye.", to: "bye" },
        ],
      },
      trailOffer: {
        lines: [
          you("Any work going?"),
          villager("The trail through the thicket's gone to ruin."),
          villager(
            "Come back with three quest points and I'll trust you on my trail.",
          ),
          villager("First, three birch logs for new markers. Cut them here."),
        ],
        choices: [
          { text: "I'll fetch them.", to: "markers", action: "quest" },
          askForAxe,
          { text: "Bye.", to: "bye" },
        ],
      },
      markers: {
        lines: [
          villager("Have you three birch logs for the markers?"),
          villager("Any birch on the thicket's edge will do."),
        ],
        choices: [
          { text: "Here are the birch logs.", to: "torches", action: "quest" },
          askForAxe,
          { text: "Bye.", to: "bye" },
        ],
      },
      torches: {
        lines: [
          villager("Good straight wood. Now two torches to light the way."),
          villager(
            "Make them at the smithy's workbench, once your Crafting is 5.",
          ),
          villager("Each takes a birch log and a rope of two spider silk."),
        ],
        choices: [
          { text: "Here are the torches.", to: "trailDone", action: "quest" },
          askForAxe,
          { text: "Bye.", to: "bye" },
        ],
      },
      trailDone: {
        lines: [villager("Markers up, torches lit. Folk can find their way.")],
        choices: [askForAxe, { text: "Bye.", to: "bye" }],
      },
      tools: {
        lines: [
          you("Can I have an axe and a tinderbox?"),
          villager(
            "Here. The axe for the trees, the tinderbox for what you cut down.",
          ),
        ],
      },
      bye: { lines: [you("Bye."), villager("Mind the roots.")] },
    },
  },
  // The Fisher (#206). Tamsin is the build ticket's flavour name.
  tamsin: {
    name: "Tamsin",
    role: "fisher",
    start: "greet",
    tools: ["rod"],
    nodes: {
      greet: {
        lines: [
          villager("Tamsin. I fish the Lake, when the fish let me."),
          villager("Look for the ripples. That's where they're biting."),
        ],
        choices: [
          askForRod,
          { text: "Need a hand?", to: "supperOffer" },
          { text: "Bye.", to: "bye" },
        ],
      },
      supperOffer: {
        lines: [
          you("Need a hand?"),
          villager("Come with two quest points and I'll put you to work."),
          villager("Bring me three raw perch. Let's see what you've caught."),
        ],
        choices: [
          { text: "I'll bring them.", to: "catch", action: "quest" },
          askForRod,
          { text: "Bye.", to: "bye" },
        ],
      },
      catch: {
        lines: [villager("Have you three raw perch for me to look over?")],
        choices: [
          { text: "Here are the raw perch.", to: "meal", action: "quest" },
          askForRod,
          { text: "Bye.", to: "bye" },
        ],
      },
      meal: {
        lines: [
          villager("Fine perch. Bring three cooked ones and we'll eat here."),
          villager("Plain or Delicious will do. Save the berries and herbs."),
        ],
        choices: [
          {
            text: "Here are the cooked perch.",
            to: "supperDone",
            action: "quest",
          },
          askForRod,
          { text: "Bye.", to: "bye" },
        ],
      },
      supperDone: {
        lines: [villager("Good supper. The Lake's kind to us today.")],
        choices: [askForRod, { text: "Bye.", to: "bye" }],
      },
      rod: {
        lines: [
          you("Can I have a rod?"),
          villager(
            "Take this one. Perch at first; the trout and pike come with practice.",
          ),
        ],
      },
      bye: { lines: [you("Bye."), villager("Tight lines.")] },
    },
  },
  shrineKeeper: {
    name: "Nessa",
    role: "shrine keeper",
    start: "greet",
    nodes: {
      greet: {
        lines: [
          villager("I'm Nessa. I tend this shrine and the graves beyond it."),
        ],
        choices: [{ text: "Can I help?", to: "wardensOffer" }],
      },
      wardensOffer: {
        lines: [
          villager("I trust this rite to folk with four quest points or more."),
          villager(
            "Help defeat three Cairn wardens, then offer one heavy bone at this shrine.",
          ),
        ],
        choices: [{ text: "I'll help.", to: "wardens", action: "quest" }],
      },
      wardens: {
        lines: [
          villager("The wardens roam east of here. Help put three to rest."),
        ],
      },
      shrineOffering: {
        lines: [
          villager("Offer one heavy bone here. One you already have will do."),
        ],
      },
      cairnsDone: {
        lines: [villager("You've given the dead a little peace. Thank you.")],
        choices: [{ text: "Is there more to do?", to: "restoreOffer" }],
      },
      restoreOffer: {
        lines: [
          you("Is there more to do?"),
          villager(
            "A mound near the wardens' ground has crumbled. Chip five cairnstone fragments from the mounds; they won't mind.",
          ),
        ],
        choices: [
          { text: "I'll gather them.", to: "fragments", action: "quest" },
        ],
      },
      fragments: {
        lines: [villager("Have you five cairnstone fragments for the mound?")],
        choices: [
          {
            text: "Here are the fragments.",
            to: "restoredDone",
            action: "quest",
          },
        ],
      },
      restoredDone: {
        lines: [
          villager("The mound stands whole again. Rest well, all of you."),
        ],
      },
    },
  },
  // Runestone Hollow's runekeeper (spec §3): an old hermit who tends the stones, quiet and
  // cryptic, whose quest opens the altar. The name is the owner's pick, after the Hollow.
  hollis: {
    name: "Hollis",
    role: "runekeeper",
    start: "greet",
    nodes: {
      greet: {
        lines: [
          villager("Mm. Another pair of feet on the moss."),
          villager("I keep the stones. They were here before the bones were."),
        ],
        choices: [
          { text: "What is this place?", to: "place" },
          { text: "Can I use the altar?", to: "altar" },
          { text: "Bye.", to: "bye" },
        ],
      },
      place: {
        lines: [
          you("What is this place?"),
          villager(
            "The Hollow. Old hands cut runes here, long before your village had a well.",
          ),
          villager(
            "The stones still remember the shapes. Listen and you'll hear.",
          ),
        ],
        then: "greet",
      },
      altar: {
        lines: [
          you("Can I use the altar?"),
          villager("The altar is not a forge. It answers to an offering."),
          villager(
            "Bring me five pieces of the Hollow's own essence, from the violet rocks, and the bone sigil a Mage carries.",
          ),
        ],
        choices: [
          { text: "I'll bring them.", to: "offering", action: "quest" },
          { text: "Not yet.", to: "notYet" },
        ],
      },
      offering: {
        lines: [
          you("I'll bring them."),
          villager(
            "The rocks give their essence only to one who is looking for it. You are, now.",
          ),
          villager("And mind the Mages. They remember too."),
        ],
      },
      notYet: {
        lines: [you("Not yet."), villager("The stones are patient. So am I.")],
      },
      // Hollis's quest stage, while the offering is asked for: the server checks the turn-in.
      offeringQuest: {
        lines: [
          villager(
            "Five Hollow essence and a bone sigil. The stones are listening.",
          ),
        ],
        choices: [
          { text: "Here is the offering.", to: "opened", action: "quest" },
          { text: "Bye.", to: "bye" },
        ],
      },
      opened: {
        lines: [
          you("Here is the offering."),
          villager("Yes. The stones know you now."),
          villager(
            "Lay essence on the altar and it will take a rune's shape. Go gently.",
          ),
        ],
      },
      keeper: {
        lines: [
          villager(
            "The altar knows you. Essence on the slab, and the stones do the rest.",
          ),
        ],
        choices: [{ text: "Bye.", to: "bye" }],
      },
      bye: { lines: [you("Bye."), villager("Mind the Mages.")] },
    },
  },
  ...PICKSTEAD_VILLAGERS,
  maelis: {
    name: "Maelis",
    role: "eel-fisher",
    start: "greet",
    nodes: {
      greet: {
        lines: [
          villager(
            "Welcome to Brackwater. The tide floods the Saltfen, so we keep our houses up on posts.",
          ),
          villager(
            "Look for rings at the sea spots along the shore. Bring your usual rod and Fishing 25. You'll catch mullet first, then sea bass and conger as you get better.",
          ),
          villager(
            "There's a range right here if you want to cook your catch.",
          ),
        ],
        choices: [{ text: "Bye.", to: "bye" }],
      },
      bye: {
        lines: [you("Bye."), villager("Watch the tide on your way out.")],
      },
    },
  },
  jory: JORY,
} satisfies Record<string, Villager>;

export type VillagerId = keyof typeof VILLAGERS;

/** A villager's conversation nodes, looked up by any node name. */
export const nodesOf = (villager: VillagerId): Villager["nodes"] =>
  VILLAGERS[villager].nodes;

/** The node whose choices a conversation offers once `node`'s lines are said, or undefined when it ends there. */
export function choicesNodeOf(villager: VillagerId, node: string) {
  const nodes = nodesOf(villager);
  if (nodes[node]?.choices) return node;
  return nodes[node]?.then;
}

/** The actions a right-click shortcut may run without the talk: Trade, Bank and Barter. Tools are given only when asked (village spec §2). */
const SHORTCUT_ACTIONS: readonly unknown[] = [
  "openStore",
  "openBank",
  "openBarter",
];

/** Whether `action` is a shortcut and some choice in `villager`'s conversation runs it, so the shortcut may skip the talk. */
export function offers(villager: VillagerId, action: unknown) {
  if (!SHORTCUT_ACTIONS.includes(action)) return false;
  const nodes = nodesOf(villager);
  return Object.values(nodes).some(({ choices }) =>
    choices?.some((choice) => choice.action === action),
  );
}
