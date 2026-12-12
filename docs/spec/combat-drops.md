# Runic: Combat drops

**Status: built.** Terms are defined in `GLOSSARY.md`. This is milestone 4 of the Phase 8 map (#88), planned in spec #293 from the owner's decision in #272. Spiders leave silk, and five other enemies started leaving bones or heavy bones. The Fenwing later joined them (#300). The same loot rule applies to these drops: each player who damaged an enemy rolls its loot table, and what they win lands on the enemy's tile as their own ground item for the first minute, with a chat line (#71).

The drop values live in the `loot` and `bone` fields of `shared/src/enemies.ts`; where this page and that file disagree, the file wins and this page is fixed.

## 1. Spider silk

Every Spider kill leaves 1 or 2 spider silk for each player who damaged it, at even odds (#272, #295). The Spider's loot table holds one material row at chance 1, so it takes no chance roll, and each damager rolls only the count. Rope takes two silk at the workbench, so a player has enough for one rope after about one and a half kills.

| Enemy  | Item        | Chance     | Count       |
| ------ | ----------- | ---------- | ----------- |
| Spider | Spider silk | every kill | 1 or 2, even |

A player who swung at the Spider but never landed a hit earns neither silk nor legs.

## 2. Bones and Heavy Bones

Each player who damaged an enemy rolls its loot table and then independently rolls for one bone item, if the enemy has a bone field (#272, #296). The bone lands on the enemy's tile, belongs to that player for the first minute, and gets its own chat line. A Skeleton can leave both bones and an Emberbone on the same kill.

| Enemy | Bone item | Chance | Other loot |
| ----- | --------- | ------ | ---------- |
| Skeleton | Bones | 2 in 3 | Emberbone (1 in 4) |
| Skeleton Mage | Heavy bones | 2 in 3 | Bone sigil (1 in 3, only for players Hollis asks it of) |
| Tarn Ox | Bones | 2 in 3 | Tarn hide and raw tarn ox (every kill) |
| Bristleback | Bones | 2 in 3 | Bristle hide and raw bristleback (every kill) |
| Cinderhorn | Heavy bones | 2 in 3 | Cinder hide and raw cinderhorn (every kill) |
| Saltback | Heavy bones | 2 in 3 | Saltback hide and raw Saltback (every kill), curios, and a Duskite hoard roll for elites (#398) |
| Fenwing | Bones | 2 in 3 | 3 to 6 feathers and raw fenwing (every kill) |
| Spider | None | | Spider silk and one raw spider leg (every kill) |
| Imp | None | | Coins (1 in 3, see §4) and curios (#382) |

Both stack to 20 in the inventory and can be banked. Their store values are 4 coins for bones and 8 for heavy bones. Marta pays 1 and 3 coins respectively. Phase 9 adds their use in Prayer.

## 3. Raw Cuts

Every damager earns one raw cut from a Fenwing, Tarn Ox, Spider, Bristleback or Cinderhorn, alongside the loot in §2. These drops use guaranteed material rows with a fixed count of one, so they take no random rolls. Each elite damager earns two cuts under the usual material rule. The Tarn Ox always returns ordinary. Raw cuts stack to 20. Those five cuts serve as [Cooking materials](cooking.md). Marta values raw Tarn Ox, Fenwing, Spider legs, Bristleback and Cinderhorn at 3, 4, 5, 8 and 12 coins respectively.

The Saltback leaves one raw cut per damager, or two when elite. Raw Saltback has a store value of 20 coins and sells for 8 (#398).

## 4. Coins and elemental runes

Each damager has a one-in-three chance to win coins from a carrier (#383). Both ends of each range sit below the comparable strongbox's range. The four carriers have dedicated coin rows. The Gorger's coins come from its bag.

| Carrier       | Coins    | Strongbox        |
| ------------- | -------- | ---------------- |
| Imp           | 3 to 8   | Boneyard         |
| Skeleton      | 5 to 15  | Boneyard         |
| Skeleton Mage | 10 to 25 | Runestone Hollow |
| Cairn warden  | 20 to 50 | Boneyard         |

Each Skeleton Mage damager also has a one-in-two chance to win 1 to 3 runes of one element. Air, water, earth and fire have equal weight. Only casters have rune rows, and these give elemental runes. Elites roll each coin and rune row twice per damager.
