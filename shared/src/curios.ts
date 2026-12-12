/** A curio's words and store value. */
type Curio = {
  /** What its tooltip says. */
  description: string;
  /** Its value in coins; the store pays 40% of it, so 2 to 13 sells for 1 to 5 coins. */
  value: number;
};

/**
 * Every curio, grouped by the enemy that leaves it, commonest first (#382). A curio has no use
 * beyond its description and a few coins at the general store; the funniest of each enemy's is
 * the rarest and the best paid.
 */
export const CURIOS = {
  // Spider
  webbedFly: {
    description: "A fly wrapped for later. Later never came.",
    value: 3,
  },
  silkDoily: {
    description: "Too neat to be an accident, and too ugly to be on purpose.",
    value: 13,
  },
  // Thornling
  driedThorn: {
    description: "It came out of you. You may keep it.",
    value: 3,
  },
  thornlingSeed: {
    description: "Plant it and nothing grows. The Thornlings are relieved.",
    value: 5,
  },
  leafSonnet: {
    description:
      "A leaf with one thorn pushed through it. To a Thornling, this is a love poem.",
    value: 13,
  },
  // Fenwing
  smoothPebble: {
    description: "Swallowed to help with digestion, and kept for its looks.",
    value: 2,
  },
  shinyButton: {
    description: "From a coat no Fenwing has ever worn.",
    value: 5,
  },
  lostEarring: {
    description: "One of a pair. The Fenwing was saving up for the other.",
    value: 13,
  },
  // Gorger
  chewedBoot: {
    description: "Tried, and found wanting.",
    value: 2,
  },
  bentSpoon: {
    description: "Bent when the Gorger tried to eat the bowl as well.",
    value: 5,
  },
  dietPlan: {
    description: "Page one says: eat less. The other pages have been eaten.",
    value: 13,
  },
  // Skeleton
  looseTooth: {
    description: "It wobbles. So did its owner.",
    value: 3,
  },
  rustedKey: {
    description: "It opens nothing any more, and has stopped trying.",
    value: 6,
  },
  funnyBone: {
    description: "It doesn't laugh at your jokes either.",
    value: 13,
  },
  // Skeleton Mage
  candleStub: {
    description: "Burned down to the wick and one last spell.",
    value: 3,
  },
  crackedMonocle: {
    description: "For reading the very small print of necromancy.",
    value: 8,
  },
  misspelledScroll: {
    description:
      "A fireball spell with one letter wrong. Cast, it makes a small fern.",
    value: 13,
  },
  // Cairn warden
  tarnishedBadge: {
    description: "It names a post nobody told the Warden had closed.",
    value: 6,
  },
  visitorLedger: {
    description: "Every line reads 'nobody', in very neat handwriting.",
    value: 8,
  },
  complaintLetter: {
    description:
      "To whoever is in charge of the dead. 'Again' is underlined four times.",
    value: 13,
  },
  // Imp
  tinyPitchfork: {
    description: "Three prongs, all bent your way.",
    value: 5,
  },
  spentMatch: {
    description: "Struck once. The Imp kept it for sentimental reasons.",
    value: 3,
  },
  prankList: {
    description: "Number seven is your name. One to six are crossed out.",
    value: 13,
  },
  // Tarn Ox
  oxBell: {
    description: "It rings once, at the wrong moment.",
    value: 6,
  },
  daisyChain: {
    description: "Someone made it for the ox. The ox ate half.",
    value: 4,
  },
  grudgeList: {
    description: "It is blank. The Tarn Ox forgives you.",
    value: 13,
  },
  // Bristleback
  bristleBrush: {
    description: "Grown, not made. It still flinches.",
    value: 5,
  },
  acornHoard: {
    description: "Saved for winter, and lost in a fight.",
    value: 3,
  },
  tuskPolish: {
    description: "Half used. The Bristleback was vain about its tusks.",
    value: 13,
  },
  // Cinderhorn
  charredHornTip: {
    description: "Still warm, and it will be for some time.",
    value: 8,
  },
  smokeRing: {
    description: "Blown with care, and it should not have lasted this long.",
    value: 13,
  },
  // Scree Ram
  hornShaving: {
    description: "Filed from a horn on the rock it was proud of.",
    value: 8,
  },
  gravelPouch: {
    description:
      "Heavy, and full of the hillside. The Scree Ram saves what it likes.",
    value: 5,
  },
  headbuttWaiver: {
    description: "Signed at the bottom with a hoofprint. You signed nothing.",
    value: 13,
  },
  // Briarwolf
  gnawedBuckle: {
    description: "The belt came off first.",
    value: 5,
  },
  chewedWarningSign: {
    description: "Only the words 'Do not feed' are left.",
    value: 13,
  },
  // Outlaw
  loadedDice: {
    description: "Always lands on the side that owes you.",
    value: 5,
  },
  ransomNote: {
    description: "Demands a ransom of two apples. Nobody was taken.",
    value: 8,
  },
  misspelledWantedPoster: {
    description: "Wanted for crimes against spelling, mostly its own.",
    value: 13,
  },
  // Outlaw archer
  frayedBowstring: {
    description: "Held together by hope and one knot.",
    value: 5,
  },
  mismatchedFletching: {
    description: "Three feathers, three birds. The arrow flew crooked anyway.",
    value: 8,
  },
  thirdPlaceRibbon: {
    description: "From the Greypine fair. There were three archers.",
    value: 13,
  },
  // Saltback
  saltCrust: {
    description: "A flake of salt thick enough to have a tide line.",
    value: 5,
  },
  bentEelHook: {
    description: "Bent straight. Whatever pulled on it got away.",
    value: 8,
  },
  tideTable: {
    description: "Someone has written BITE beside every low tide.",
    value: 13,
  },
} as const satisfies Record<string, Curio>;
export type CurioId = keyof typeof CURIOS;

/** Whether `item`, a base id, is a curio. */
export const isCurio = (item: string): item is CurioId =>
  Object.hasOwn(CURIOS, item);
