# Maps

`region.tmj` is the world's one region, in [Tiled](https://www.mapeditor.org)'s JSON format. `region.tsj` is its tileset, and `region.png` is flat stand-in colour: Tiled shows a plain top-down grid, and the game draws the real look.

Open `region.tmj` in Tiled to paint it, or edit it through the `tiled` MCP server. The game loads it with `loadRegion` (`shared/src/regionMap.ts`), which refuses anything it can't use, so a bad map fails at startup.

## Layers

| Layer        | Type    | Holds                                                                                | Rule                            |
| ------------ | ------- | ------------------------------------------------------------------------------------ | ------------------------------- |
| `ground`     | Tiles   | grass, thicket, path, cobble, ashen, water, sea, moss, boardwalk                     | Every cell is filled            |
| `features`   | Tiles   | props, trees, stations, stalls, strongboxes, house walls and doors                   | At most one per tile            |
| `placements` | Objects | the respawn, enemy homes, NPCs, marks, stops, site pools, spots and Wilderness bands | Points snap to individual tiles |

If it's just what stands on a tile, it's a tile in `features`. If it has a name, its own settings, or something refers to it, it's an object in `placements`.

A pooled site has no tile in `features`: its spot is plain ground, and the server puts a site on `active` of a pool's spots at random. When one runs out it disappears, and after its regrow time a full one comes back at a free spot of the same pool. The loader refuses a spot outside every pool and a pool with fewer spots than `active`.

The south wall's double gate at x 18–19, row 63, is open: the town's south road runs through it and on as a 2-wide road along y 64–65 to x 94, then south to the Grimfells (#386). The gate is the only way into the south third. The eastbound road reaches the Grimfells outside the Wilderness. The Grimfells, about 32×24 tiles in the south-east corner of the south third (x 95–126, y 71–94), is hills of thicket and ashen scree with rock outcrops, holding the Duskite vein pool. Pickstead's room is the clear ground at x 97–108, y 72–79. Inside the room, on cobble, the furnace (2×2, x 99–100, y 73–74) and anvil (x 102, y 74) stand beside Brannoc (x 104, y 74) and Wenna (x 106, y 76); Pickstead has no bank and no store (#389). A counter of two barrels and a crate (x 105–107, y 77) makes Wenna's stall. Six Greypine trees stand on the east scree at x 119–121, y 81–89 (#388).

The Wilderness fills x 2–33 in the south-west, with its shallow band at y 71–82 and its deep band at y 83–94. The road continues south through its standing stones. The `wildernessBand` rectangles mark which tiles count as inside, and walkable standing stones mark the outer border. Each band has ten fixed trees and a vein pool with eight active veins across twelve spots. The deep band also holds the one `bloodthornBush` pool, with two active bushes across four spots on small thicket patches in its west half (#393).

The outlaws' ruined camp (#395) fills x 10–17, y 84–87 in the deep band: broken columns, crates, a barrel and a rock, with no NPC, station, stall or bank. Six `outlaw` and two `outlawArcher` homes sit inside it, and outlaws wander only 3 tiles from their homes inside the deep band, so they stay around the camp.

Briarwolves roam the shallow band in three packs. Place each pack as three `enemyHome` points with `enemy: briarwolf` and the same `pack` string. Leave room for all three to take a step together (#394).

The map is 160×96. The Saltfen (#396) fills about 32×32 tiles east of column 127, with a marsh at x 128–152, y 52–83 and sea around it. From the town, take the existing south gate at x 18–19, then head east along y 64–65. The route crosses the former map edge south of the gate wall and stays outside the Wilderness. Sea tiles block walking, and every sea bank tile is a spot in one `sea` fishing pool. Three Saltback homes sit in the marsh north of the path (#398).

The marsh also holds the one `brinewortBush` pool, with three active bushes across six spots on thicket tiles at x 136–146, y 68–78 (#397).

Brackwater (#399) sits where the eastbound road meets the Saltfen shore. A timber boardwalk joins two stilt cottages to the range at x 144–145, y 68. Maelis stands at (148, 68). Brackwater has no bank or store.

Fishing spots are the one pooled site on water: a `fishingSpot` pool's spots must be water tiles, fished from the bank beside them. Every water tile at the Lake's bank is a spot.

Trees are fixed sites: a Birch, Oak, Charwood or Greypine tile in `features` always stands there, shows a stump while it's run out, and grows back in place. A `tree` prop is scenery and can't be chopped. The loader refuses a `tree` pool.

Jory stands at his `stop` objects in turn: the village square at (20, 40), Pickstead at (101, 77), and Brackwater at (145, 65) (#399). A stop is plain ground and blocks only while Jory stands on it. The loader refuses `jory` as an `npc` (#391).

Marta's stalls (#252) are feature tiles with a `stall` property (`food`, `fish` or `gem`), one of each outside the general store. They block like a station.

The strongboxes (#253) are feature tiles with a `strongbox` property (`boneyard` or `hollow`), one in the Boneyard and one in Runestone Hollow. They block like a stall, and the loader refuses a second of either kind.

The shrines (#330) are station tiles: `villageShrine` on the village square and `cairnsShrine` west of the Cairns. Keep the Cairns shrine and the tiles beside it more than 8 tiles from every Cairn warden home, past its wander and leash; the region test checks it.

Whether a feature tile blocks walking comes from its `blocks` property in the tileset, so there's no collision layer to keep in step. Ground tiles have no `blocks`: water always blocks, and every other ground never does. Don't flip or rotate tiles: a tile's rotation comes from `tileHash`.

An object's class is one of these:

| Class            | Needs                                                                                                                                                                                                                          |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `respawn`        | Nothing. There's exactly one                                                                                                                                                                                                   |
| `enemyHome`      | An `enemy` string property: `spider`, `thornling`, `fenwing`, `gorger`, `cairnWarden`, `skeleton`, `skeletonMage`, `imp`, `tarnOx`, `bristleback`, `cinderhorn`, `screeRam`, `briarwolf`, `outlaw`, `outlawArcher`, `saltback` |
| `npc`            | Its name, a villager id from `VILLAGERS`, such as `maelis`                                                                                                                                                                     |
| `mark`           | Its name: a mark id, `drunk`                                                                                                                                                                                                   |
| `stop`           | Its name, one of Jory's stops: `villageSquare`, `pickstead`, or `brackwater`. At most one of each, on ground that does not block.                                                                                              |
| `wildernessBand` | A rectangle snapped to the grid and named `shallow` or `deep`. Bands can cover features and other placements.                                                                                                                  |
| `sitePool`       | A rectangle with `site` (`vein`, `bush`, `fishingSpot`), `kind` and `active` (an int)                                                                                                                                          |
| `siteSpot`       | A point inside a `sitePool`, on a tile that doesn't block, or on water for a fishing spot. Where pools overlap, its name is the `kind` of the pool it belongs to                                                               |

## Before committing

Run this from inside `maps/`, or Tiled rewrites the tileset's image path against the folder you're in. The server writes tile data as one long line; this puts it back to one row per line, so a small edit stays a small diff.

```bash
tiled --export-map json region.tmj region.n.tmj && mv region.n.tmj region.tmj
```
