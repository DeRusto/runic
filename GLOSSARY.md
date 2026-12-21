# Runic

A multiplayer online RPG for a small group of friends: a shared, persistent world on a tile grid, where players train skills.

## Language

### World

**Region**:
One contiguous, walkable piece of the world, made of tiles. The first playable slice has exactly one.
_Avoid_: Map, zone, level

**Area**:
A named part of a region that players walk into from the rest of it, such as the Village, the Lake, the Cairns or the Wilderness.
_Avoid_: Zone

**Village**:
The part of a region where players spawn and respawn, and gather to talk.
_Avoid_: Town, hub, spawn

**Thicket**:
The part of a region where bushes grow, and players pick berries and herbs to train Herblaw.
_Avoid_: Forest, woods

**Field**:
The part of a region where enemies roam. The Boneyard and the Cairns are fields.
_Avoid_: Wilderness, combat zone

**Boneyard**:
The field where Skeletons roam.
_Avoid_: Graveyard, dungeon

**The Cairns**:
The field north-east of the village, above the Boneyard, where Cairn wardens roam among stone burial mounds (#302).

**Burial mound**:
A stone mound in the Cairns that blocks walking and counts as a tall tile for shots (#302). Clicking one gives a cairnstone fragment while Nessa's second quest asks for them, and the mound stays whole (#372). One of them, the damaged burial mound, shows damaged until the player finishes that quest.

**Runestone Hollow**:
The ruined valley east of the Boneyard, floored with moss and set with broken columns and standing stones, where the altar stands. Its only way in is a gap in the trees behind the Emberite veins, so the walk there crosses the Boneyard. It is not part of the Boneyard.
_Avoid_: Stone circle, shrine

**Hollis**:
The runekeeper: an old hermit who tends the stones of Runestone Hollow, standing just inside its gap. Their quest, after Odo's essence quest, asks for five Hollow essence and a Skeleton Mage's **bone sigil**, and opens the altar.
_Avoid_: Keeper (alone), hermit

**The Grimfells**:
The hills in the south-east of the region, the safe area for levels 25 to 35, where Duskite veins, Greypine trees and Scree Rams are found, with Pickstead among them. Players reach it from the current land without crossing the Wilderness (#379).
_Avoid_: Quarry Hills (its working name), mountains

**Wilderness**:
The area along the region's south edge, south-west of the Grimfells, where players may fight each other and anyone who dies drops everything but the Toolbelt. A line of standing stones marks its border. It deepens southward in two bands, shallow (levels 20 to 30) and deep (30 to 40), each with denser veins and trees than the safe areas, and the deep band holds the outlaws' ruined camp and a herb found nowhere else (#378).
_Avoid_: Wild, PvP zone, field

**Wilderness border**:
The closed line of standing stones around the Wilderness. Players walk between the stones and see a chat line each time they cross the border or move between its bands: "You enter the Wilderness. Players within 8 combat levels may attack you." on entering the shallow band, "You enter the deep Wilderness. Players within 15 combat levels may attack you." on entering the deep band, the shallow line again on stepping back into the shallow band, and "You leave the Wilderness." on leaving (#392, #474).

**Wilderness level gap**:
The most two players' combat levels may differ for them to fight in the Wilderness: 8, or 15 when both stand in the deep band. The server checks the gap and the border before every due swing, shot or cast. If the attack breaks either rule, it ends and the server tells the attacker why (#451, #473).
_Avoid_: Level range, PvP range

**Player opponent**:
The other player in a Wilderness fight. A swing, shot or cast pairs the two players even if it misses. The pairing ends when either player dies, respawns or leaves the game, or when a full combat lock passes without another attack between them. Enemies can still join the fight (#473).

**Duel**:
A fight two players agree to in a Duel pen, for a stake and options they set in the Duel window. Either player asks from Duel on the player menu or with `/duel <name>`, and the other answers the same way within 100 ticks (30 seconds), under the trade request's rules. Both players must stand on the Duel Arena grounds ("You can only duel at the Duel Arena."), and a pen must be free ("The arena is full."). When both players accept the confirm screen, the server holds their stakes and moves them to opposite sides of a free pen. Duellists can attack each other at any combat level and only their opponent can hit them (#477). The chosen options apply to both duellists from the moment they enter the pen (#480). No prayer also switches off any prayers already active. A restricted attack stops before spending arrows, knives or runes. A duellist at 0 health loses, and the other wins both stakes; when both reach 0 on the same tick, the duel is a draw and each stake returns to its owner. Winnings go to the inventory first and then to the bank; what fits in neither drops at the Arena gate and can despawn like any dropped item. Losing costs only the stake: the loser drops nothing, keeps all experience, loses their active prayers and returns to full health. Both duellists then move to the Arena gate, and each finished duel is logged (#478).

A duellist can forfeit with the Forfeit button, which shows while the duel runs, or with `/forfeit` ("You're not in a duel." outside one), and loses the stake as if they had been beaten (#479). A duellist whose connection drops stays in the pen and can still be hit. If their combat lock runs out with the duel still going, that counts as their forfeit, and so does leaving the world mid-duel. A forfeiting loser, like any loser, loses active prayers and returns at full health. If both duellists forfeit before the duel settles, it is a draw and each stake returns to its owner. A duellist who was disconnected when the duel ended sees the result line on reconnecting or logging in again, and stands at the Arena gate with the stake settled, unless the server could not save the result: then both stakes stay held (#478). A duellist who reconnects into a running duel is told it has started, so the Forfeit button shows again.
_Avoid_: Challenge, PvP match

**Duel window**:
The trade window titled "Duel". Each player's offer is their stake, offered and withdrawn like a trade offer, with no cap, and an empty stake is allowed. An options row holds six duel options, all starting off: no food, no potions, no prayer, no magic, no ranged and no gear changes. Toggling one clears both acceptances and stays highlighted for the other player until the next change. Closing the window or its cancellation speaks of the duel. The confirm screen lists both stakes and the chosen options, and has no room check, since stakes leave and nothing arrives until the duel ends. The final Accept is refused with "The arena is full." when every pen has filled since the window opened (#476). A stake held from an earlier duel prevents a new duel from starting. If the server cannot save the stakes, it cancels the duel with "The duel could not be saved. No stakes were taken." (#477).

**Duel Arena**:
The grounds between the Wilderness and the Grimfells, outside the Wilderness border, where duels are asked for and fought. Players can visit the gate and walk around four fenced pens (#475). A running duel occupies its pen.

**Duel pen**:
A fenced enclosure on the Duel Arena grounds. The fence blocks walking in both directions. The pen has room for the duellists to start on separate tiles.

**Arena gate**:
The walkable tile at the entrance to the Duel Arena grounds. Both duellists come out here when a duel ends. A server restart voids a running duel. The server returns each held stake to its owner’s inventory first, then to their bank, and anyone saved inside a pen logs in at the Arena gate (#481).

**Pickstead**:
The small mining town in the Grimfells, with a furnace and an anvil but no bank. Brannoc and Wenna live there, and Jory visits on his rounds (#379).
_Avoid_: Village (that is where players spawn), camp

**Brannoc**:
The foreman, the villager in Pickstead who explains the Grimfells' veins to players (#379).
_Avoid_: Miner, overseer

**Wenna**:
The barkeep, the villager in Pickstead who sells a drink that heals a little and passes on rumours about the Wilderness and the areas beyond (#379).
_Avoid_: Innkeeper (the Inn is the village's building), tavern keeper

**Wenna's drink**:
The cider, the one drink Wenna sells, for 10 coins from her talk. It heals 300 a tick for 4 ticks, 1,200 in all, where cooked Pike heals 2,000, so it tops up without replacing Cooking. Only Wenna sells it, and nothing makes it (#389).
_Avoid_: Ale, potion (a potion is mixed and buffs)

**The Saltfen**:
The salt marsh and tidal shore on the region's east edge, the safe area for levels 35 to 45, where sea spots, the Herblaw-30 marsh plant and a band-40 hide beast are found, with Brackwater among them. The region grows east to hold it, and players reach it from the village side and the Grimfells without crossing the Wilderness (#380).
_Avoid_: Marsh, swamp, bog

**Brackwater**:
The stilt hamlet on the Saltfen shore. Fishers can cook their catch at its range. Maelis lives there, and Jory visits on his round. Brackwater has no bank or store (#399).
_Avoid_: Village (that is where players spawn), fishing village

**Boardwalk**:
The raised timber decking that leads from the Saltfen road to Brackwater's cottages and range (#399).

**Maelis**:
The eel-fisher, the villager in Brackwater who explains the fen and the sea spots to players (#380).
_Avoid_: Fisher (that is Tamsin), angler

**Inn**:
The village's south-west building, with the range outside its door.
_Avoid_: Tavern, pub

**Lake**:
The body of water in the region, where players fish from the bank. Water can't be walked on. It is one kind of water among those a region may hold, alongside a river or the sea.
_Avoid_: Pond, mere

**Sea**:
The salt water along the Saltfen's shore, the region's second kind of water after the Lake. It can't be walked on, and players fish it from the shore at sea spots (#380).
_Avoid_: Ocean, coast (that is the land beside it)

**Smithy**:
The part of the village where the furnace, anvil, workbench and Blacksmith stand.
_Avoid_: Forge, workshop

**Bush**:
A site in a thicket that can be picked. Every bush belongs to a site pool: one that runs out disappears from its spot, and after a while a full bush comes back at another. Comes in seven kinds: a **berry bush** anyone can pick, the **herb**, **dewpetal**, **nightbloom** and **emberbloom** bushes that need a higher Herblaw level, the **brinewort** bush of the Saltfen marsh, and the **bloodthorn** bush that grows only in the Wilderness's deep band.
_Avoid_: Node, resource, plant

**Vein**:
A site that can be mined for ore. Every vein belongs to a site pool: one that runs out disappears from its spot, and after a while a full vein comes back at another. A vein is not a rock, which is a prop.
_Avoid_: Ore rock, node, resource

**Site pool**:
An area where a kind of site appears at some of its spots at a time; when one runs out, it comes back at another. The region's Copper, Iron, Emberite and Duskite veins, its five kinds of bush, and the Lake's fishing spots each have one.
_Avoid_: Spawn area, zone

**Spot**:
One of the tiles in a site pool where a site can appear. With no site on it, a spot is its plain tile: ground that players can walk on, or water for a fishing spot.
_Avoid_: Spawn point, node

**Tree**:
A tile in the world that can be chopped for logs with an axe; it runs out after use, shows as a **stump** that still blocks walking, and grows back in the same place. Comes in four kinds: **Birch** (Woodcutting 1), **Oak** (10), **Charwood** (20) and **Greypine** (30, found in the Grimfells; it holds 3 chops and regrows in 700 ticks) (#388). Only trees placed as trees can be chopped; the rows of trees that wall the region are props.
_Avoid_: Choppable tree, node, resource

**Fishing spot**:
A site on the water at the edge of the bank, fished from the land beside it, that shows as rippling water. It sits on a spot of the shore's site pool, runs out after use, and comes back at another spot along the shore.
_Avoid_: Fishing pool, fishing hole, school

**Sea spot**:
A fishing spot on the sea, found only along the Saltfen's shore and fished with the same rod. It needs Fishing 25, and gives the level-25 sea fish unless the player's level lets a better one come up (#380).
_Avoid_: Saltwater spot, net spot

**Furnace**:
A small building in the smithy where a player turns ore into bars. Not a house.
_Avoid_: Smelter, forge

**Anvil**:
A fixed tile where a player turns bars into gear.
_Avoid_: Forge

**Range**:
A cauldron over a fire, with a table beside it, outside the inn's door. Players cook fish, meat and spider legs here, either plain or with extra ingredients. A meal can burn or come out Delicious.
_Avoid_: Stove, oven, cooker

**Fire**:
A cooking station a player lights with a tinderbox from one log, on the tile they stand on. It burns for a while that depends on the log — birch, oak or charwood — cooks like the range with a higher chance of burning food, and is then simply gone, leaving nothing. It gives light, never blocks walking, and only one burns on a tile.
_Avoid_: Campfire, bonfire

**Workbench**:
A fixed place in the smithy, beside the furnace and north of the anvil, where a player crafts: leftovers and rare finds become the game's utilities, and a cape gains its reagent's gift (#225).
_Avoid_: Crafting table, work table

**Altar**:
A stone slab in Runestone Hollow, with a ring stone behind it and an obelisk on either side, where a player turns rune essence into runes (#232). It opens once Hollis's quest is done, asks no level of its own, gives no tools, and never runs out; the walk there is part of the gate. Its old place on the Boneyard's far side is a ring of rocks around bare ground. The altar only makes runes: the place to pray is a shrine.
_Avoid_: Stone circle, rune stone, prayer altar

**Station**:
A furnace, an anvil, a range, a workbench or an altar: a fixed place where a player makes something. A shrine is a fixed place of the same sort, where a player prays instead. It never runs out, and any number of players can share one. A fire is a station too, but the one a player places, and the only one that runs out. The Blacksmith is not a station.
_Avoid_: Workstation, crafting table

**Villager**:
A named person who stands on one tile and talks to players. Most live in the village, and some work outside it, such as the Forester at the edge of the thicket. Jory alone travels, standing at one stop at a time. Each has one job they offer while talking. Players cannot attack villagers.
_Avoid_: NPC, townsfolk, character

**Blacksmith**:
Odo, the villager at the smithy, who gives players whichever of a pickaxe and a hammer they don't have, for free, when they ask in conversation, and whose copper-ore quest opens the smithy's furnace and anvil to them.
_Avoid_: Smith, vendor

**Conversation**:
A talk with a villager in the dialogue box above the bar: the villager's lines and the player's choices, which the server checks the player is still beside the villager to carry out. Walking away or being hit ends it, and a blocked hit counts.
_Avoid_: Chat (that is the chat box), dialog

**Forester**:
Bram, the villager at the edge of the thicket, near the village. He gives players a free axe and tinderbox when they ask and do not have them, and offers the quest "Blazing the trail".
_Avoid_: Woodcutter (too close to Woodcutting, the skill), woodsman

**Fisher**:
Tamsin, the villager on the Lake's bank where the path reaches it. She gives players a free fishing rod when they ask for one and do not have one, and offers the quest "Supper on the shore".
_Avoid_: Fisherman, angler

**Storekeeper**:
Marta, the villager who runs the general store, and owns the stalls outside it. She offers the quest "Marta's missing delivery" from the first conversation.
_Avoid_: Shopkeeper, merchant, vendor

**Shrine keeper**:
Nessa, the villager beside the Cairns shrine. She offers "Rest for the wardens" with at least four quest points (#368), then "Mending the mound" once that is done, at any skill level (#372).

**Banker**:
Aldous, the villager who runs the bank. While Marta's delivery waits on him, he hands the player her **parcel**.
_Avoid_: Teller, clerk

**General store**:
The one store in the village. It buys any item but coins from a player and sells what is on its shelf.
_Avoid_: Shop, market

**Shelf**:
What the general store has for sale, the same for every player: its own stock, which refills over time, and the items players have sold to it, which run down over time.
_Avoid_: Stock list, inventory

**Bank**:
Where a player keeps items they aren't carrying, opened through the banker. Each player has their own 96 slots, kept for good. A slot holds one piece of gear, or any number of one material, food or coins. If a restart returns a duel stake to a full bank, the bank holds the extra items until withdrawals free slots (#481).
_Avoid_: Vault, storage, chest

**Value**:
What an item costs at the general store, in coins. The store pays less than an item's value when it buys, but never less than 1 coin for one item, unless the item is trash.
_Avoid_: Price, worth

**Trash**:
An item with a value of 0. The general store takes it but pays nothing for it.
_Avoid_: Junk, vendor trash

**Curio**:
An item an enemy leaves that has no use beyond its description and a few coins at the general store. Each enemy has its own two or three, found now and then, and the funniest is the rarest. Unlike trash, a curio has a value. The curios, by enemy:

- Spider: Webbed fly, Silk doily.
- Thornling: Dried thorn, Thornling seed, Leaf sonnet.
- Fenwing: Smooth pebble, Shiny button, Lost earring.
- Gorger: Chewed boot, Bent spoon, Diet plan.
- Skeleton: Loose tooth, Rusted key, Funny bone.
- Skeleton Mage: Candle stub, Cracked monocle, Misspelled scroll.
- Cairn warden: Tarnished badge, Visitor ledger, Complaint letter.
- Imp: Tiny pitchfork, Spent match, Prank list.
- Tarn Ox: Ox bell, Daisy chain, Grudge list.
- Bristleback: Bristle brush, Acorn hoard, Tusk polish.
- Cinderhorn: Charred horn tip, Smoke ring.
- Scree Ram: Horn shaving, Gravel pouch, Headbutt waiver.
- Saltback: Salt crust, Bent eel hook, Tide table.
- Briarwolf: Gnawed buckle, Chewed warning sign.
- Outlaw: Loaded dice, Ransom note, Misspelled wanted poster.
- Outlaw archer: Frayed bowstring, Mismatched fletching, Third-place ribbon.

_Avoid_: Flavour item, trinket, junk

**Counter**:
The part of the general store's window where a player sets out a trade: what they will buy from the shelf, what they will sell from their inventory, and the coins each way. Nothing changes hands until the player makes the deal.
_Avoid_: Cart, basket, trade window

**Tray**:
One of the counter's two lists: what the player will buy from the shelf, or what they will sell from their inventory. Each line is an item and a count, which the player can take back before the deal.
_Avoid_: Cart, basket, offer

**Deal**:
Settling both trays at once with the store window's Deal button: sales first, so their coins pay for the buys. The server refuses it, and nothing changes hands, if the player can't pay, has no room, or the shelf no longer has enough of what they buy.
_Avoid_: Purchase, transaction, checkout

**Prop**:
A fixed piece of scenery on a tile that players can't interact with, such as a rock or a tree in the rows that wall the region. Some block walking and some don't. A bush, a vein and a tree that can be chopped are not props.
_Avoid_: Decoration, doodad, object

**House**:
A building in the village, drawn from the tiles it stands on. It blocks walking and players can't go inside.
_Avoid_: Building, home

**Enemy**:
A creature in a field that players fight to train Attack and Strength.
_Avoid_: Mob, monster, NPC

**Elite**:
A tougher enemy of the same kind that can appear when a non-docile enemy returns after death. It has double health, higher Accuracy and a higher max hit. Among enemies, only elites can land critical hits (#304). Its gear and material loot roll twice for each damager, and its bone kind drops every kill if it has one (#303). It also has a row no ordinary enemy has: gear at its own tier, 1 in 4 for each damager and often improved (#377).

**Enemy level**:
The level an enemy kind fights at, set with its other numbers when it is built: the Skeleton is level 12 and the Cinderhorn level 20. Players don't see it yet. The elite row's metal tier follows it (#385).
_Avoid_: Combat level (a player's)

**Elite row**:
The loot row only an elite rolls, after its doubled ordinary loot and its bones. Each damager gets a piece 1 time in 4, at the highest metal tier whose gate is at or below the enemy level. A piece is improved 40% of the time, and one improved piece in five is rare. Each enemy sets which pieces it gives, such as rings and amulets for the Skeleton Mage; one that sets none gives swords, bows, chestplates and helmets. Arrows are never on it (#377, #385).

**Beast**:
An enemy that is a creature rather than an armed person or caster: the Spider, Thornling, Fenwing, Gorger, Briarwolf and the four hide creatures, the Tarn Ox included. It leaves what it is made of, and never something it would have to use, such as runes or a sword in its hand (#376).

**Hoard**:
Something a beast swallowed or got caught in its hide, web or thorns. An elite beast's elite row piece lands as one, and its finder is told it came from the beast's hoard (#377).

**Spider**:
The weaker enemy: a large spider that fights back only when attacked, unlike a Skeleton.
_Avoid_: Thornback (its old name)

**Fenwing**:
A long-legged bird on the Lake shore that fights back in melee. It leaves feathers every kill and sometimes leaves bones (#300).

**Thornling**:
A knee-high thorny creature in the middle field. It fights back with ranged shots from up to four tiles and leaves no loot (#299).

**Gorger**:
A slime in the middle field that oozes toward reachable players within three tiles. Each player who damages it gets one pick from its bag when it dies (#301).

**Cairn warden**:
An armoured dead guardian in the Cairns. It attacks reachable players within four tiles and may leave heavy bones for each damager (#302).

**Skeleton**:
The harder enemy: an armed skeleton that attacks players who come near, unlike a Spider. It can leave an Emberbone.
_Avoid_: Undead, boss

**Docile creature**:
An enemy that never fights back, never chases and never wanders: it stands where it starts while it is hit. Only the Tarn Ox is one now. It shares the safe-area **hide creature** ladder with the Bristleback, Cinderhorn, Scree Ram and Saltback. Each leaves its hide with every player who damaged it.
_Avoid_: Passive mob, harmless enemy

**Tarn Ox**:
The docile creature that grazes by the Lake's shore, the hide band 1's: its tarn hide works into the Copper and Bronze leather pieces.
_Avoid_: Cow, ox (alone)

**Bristleback**:
The hide creature that roots in the field, the hide band 10's: its bristle hide works into the Iron and Steel pieces. It never starts a fight, but once hit it headbutts back at its band's strength, and chases only 2 tiles.
_Avoid_: Boar, pig

**Cinderhorn**:
The hide creature that grazes at the Boneyard's edge, the hide band 20's: its cinder hide works into the Emberite pieces. Like the Bristleback, it bites back only once hit, at its band's strength, and chases only 2 tiles.
_Avoid_: Ox of ash, fire beast

**Scree Ram**:
The hide creature that grazes in herds in the Grimfells, away from Pickstead, the hide band 30's. Like the Cinderhorn, it bites back only once hit and chases only 2 tiles, and it has an elite form (#379).
_Avoid_: Goat, mountain ram

**Saltback**:
A scaled band-40 hide creature in the Saltfen. A landed hit makes it fight back, and it chases two tiles from the attacker's tile. It leaves Saltback hide, raw Saltback, heavy bones and curios. Its elite can leave Duskite gloves or boots from its hoard (#398).

**Saltback gloves and Saltback boots**:
Level-40 Leatherworking pieces made at the workbench from two Saltback hides and one Duskite bar each. Both require Defense 40. The gloves take 9% and the boots 10% off a hit (#398).

**Outlaw**:
The enemy of the Wilderness's deep band, band 30: an armed person who attacks every player on sight whatever their level. Most swing a blade, and a few, the Outlaw archers, shoot a bow from 5 tiles. They gather at the ruined camp, carry coins, food and gear below the Duskite tier, and the elite outlaw's row gives Duskite gear (#378, #395).
_Avoid_: Bandit, brigand, player killer

**Ruined camp**:
The deep band's heart, where the outlaws gather: broken columns, crates and barrels with no NPC, station, stall or bank, so every haul is carried out (#378, #395).
_Avoid_: Hideout, fort

**Briarwolf**:
A band-20 beast that roams the Wilderness's shallow band in packs of three. It attacks any player within notice range, whatever their level. It leaves Briarwolf hide, bones and curios, and an elite can leave an Emberite piece from its hoard (#394).

**Pack**:
A group of enemies of one kind whose homes share a pack name in the map. Its members roam together, inside the Wilderness band of their homes, and can fight the same player, while no other pack of that kind joins in. The enemy's stats set how many homes each pack has.
_Avoid_: Group, herd

**Hide**:
The skin a hide creature leaves with each of its killers, one to a player, every kill. It stacks like ore, and Leatherworking works two of a band's hides into its pieces.
_Avoid_: Pelt, leather (that's what the pieces are made of)

**Leash**:
How far an enemy follows a player who walks away. It measures from the attacker’s tile on the last attack that renewed the chase. A miss renews the chase for most enemies. A Saltback needs a landed hit. If the enemy noticed the player first, it measures from its own notice tile until someone attacks it. Past that distance it gives up, walks home and recovers.
_Avoid_: Aggro range, chase radius

**Tick**:
The fixed step the world moves in; every move, swing, pick and timer happens on a tick.
_Avoid_: Frame, turn, cycle

### Quests

**Quest**:
Work a villager asks of a player, done one stage at a time. Odo's quests open his forge and teach essence identification. Hollis's offering opens the rune altar. Tamsin's supper asks for raw perch followed by cooked perch, and Bram's trail asks for birch logs followed by torches. Marta's delivery sends the player to Aldous for her parcel and back. Nessa's quest asks the player to help defeat three Cairn wardens after accepting, then offer one heavy bone at the Cairns shrine, and her second quest asks for five cairnstone fragments from the burial mounds. Each quest has a row in the shared quests table, and the server tracks each player's progress. A villager's quests run as one chain in table order.
_Avoid_: Mission, task (that's the Action), errand

**Stage**:
One step of a quest. The journal describes the work for the current stage. A stage can advance through dialogue, a turn-in, an item handoff, an enemy defeat, or a shrine offering. The server checks progress.
_Avoid_: Step, phase, objective

**Parcel**:
Marta's missing delivery, a quest item that Aldous hands over while her quest waits on him and that Marta takes back to finish it. One fills a slot. The store won't buy it, Coin-turn won't turn it, and a drop or a death loses it, so Aldous hands over another.
_Avoid_: Package, delivery (that's the quest)

**Turn-in**:
The items a stage's completion asks the player to hand over from their inventory, such as Odo's copper ore. A villager may still take turn-ins after their quest is done, each paying experience.
_Avoid_: Delivery, hand-in

**Quest points**:
What finishing a quest awards, kept per player and shown in the journal. Marta's delivery needs none and pays one. Tamsin offers "Supper on the shore" at a total of two quest points, Bram offers "Blazing the trail" at three, and Nessa offers "Rest for the wardens" at four.
_Avoid_: QP, quest score

**Journal**:
The panel a player opens with J or the Journal button on the bottom bar. It lists each quest they have started with its current stage, and the quest points they have earned.
_Avoid_: Quest log, quest list

### Skills

**Skill**:
A trainable ability with its own experience and level, raised by doing the matching activity.
_Avoid_: Stat, attribute, profession

**Total level**:
The sum of a player's levels across the 23 registered skills, at most 2,277.
_Avoid_: Overall level, combat level

**Combat level**:
How strong a fighter a player is, worked out from their combat skills: a base of Defense, Blocking, Hitpoints and half Prayer, plus the best of melee (Attack and Strength), Ranged and Magic. A fresh player is 3.

**Mastery**:
A skill with no activity of its own: it gains a 7% share of the experience that lands in every other skill, counted separately for each. Quest experience and experience moved by a split earn no share.

**Attack**:
The skill that raises how often a player's melee swing lands, and gates which swords they can wield; trained by dealing melee damage, as the stance directs.
_Avoid_: Accuracy (that's gear's points), Combat

**Strength**:
The skill that raises a player's max hit in melee, by 100 every 20 levels; trained by dealing melee damage, as the stance directs.
_Avoid_: Power, damage skill, Combat

**Stance**:
How a player fights, chosen on the character sheet's Gear tab, which shows only the stances of the weapon in hand. Each style keeps its own, so swapping a sword for a bow brings back the Ranged stance last chosen, and swapping back brings back the melee one. Melee's are Balanced, which splits each hit's melee experience evenly between Attack and Strength, Attack taking the odd point of an odd total, Precise, which gives it all to Attack, and Forceful, which gives it all to Strength; they change only where experience goes, never the hit itself. Ranged's are Steady, Rapid and Longrange (#280). A new player starts Balanced and Steady.
_Avoid_: Combat style, attack style (style means melee, Ranged or Magic)

**Steady**:
The default Ranged stance: all of a shot's ranged experience goes to Ranged, and the weapon keeps its own reach and fire rate (#268). A save from before Ranged's stances starts Steady.
_Avoid_: Accurate, normal

**Rapid**:
The Ranged stance that attacks 2 ticks sooner than the weapon's own interval, so a bow fires every 6 ticks and knives every 4; all of a shot's ranged experience goes to Ranged (#268, #270).
_Avoid_: Fast, quick

**Longrange**:
The Ranged stance that reaches 2 tiles further than the weapon's own reach, so a bow shoots from 8 tiles and knives from 6, and splits a shot's ranged experience evenly between Ranged and Defense, Ranged taking the odd point of an odd total (#268, #270).
_Avoid_: Long range, defensive

**Combat** (retired):
The one melee skill before Phase 8, which raised both how often and how hard a player hit. Attack and Strength replaced it (#88): each took a full copy of every player's Combat experience, with no Mastery share, so nobody lost a level. Combat level keeps its name and still means the level worked out from the combat skills.

**Ranged**:
The skill that gates bows, arrows and throwing knives and sets how often and how hard a ranged attack lands (#268, #279). A shot pays 6 experience per 100 damage dealt, rounded once per shot, with none for overkill, to Ranged or split with Defense as the Ranged stance directs, and Hitpoints the same again. A save from before it starts at 0 experience.
_Avoid_: Archery, Range

**Magic**:
The skill that gates staves and combat spells and sets how often and how hard a cast lands (Magic spec §2, §5). Each cast pays its combat spell's base experience, hit or miss, plus 6 per 100 damage dealt with none for overkill; Hitpoints gets the damage part again. A save from before it starts at 0 experience.
_Avoid_: Spellcraft, sorcery, Runecrafting (that makes the runes)

**Hitpoints**:
The skill that sets a player's maximum health; trained by dealing damage. Players start at level 10.
_Avoid_: HP skill, vitality, constitution

**Health**:
How much damage a player can still take before dying; at most 100 for each Hitpoints level, plus the Fortitude on their worn gear.
_Avoid_: Hitpoints (that's the skill), life

**Defense**:
The skill that makes a player harder to hit, by giving Avoidance; trained by being attacked, whether the swing lands or misses, and by the share of each shot's experience that the Longrange stance gives it, which is half, less the odd point.
_Avoid_: Armour, defence

**Avoidance**:
How many percentage points come off an enemy's chance to hit a player, from Defense, the Avoidance Virtue on worn gear, an Avoidance potion and an Avoidance prayer. An enemy always keeps at least a 5% chance.
_Avoid_: Dodge, evasion

**Accuracy**:
Points an entity adds to its own chance to hit, against a player's Avoidance. The Skeleton Mage has 10 Accuracy, and the other enemies have 0. A ring, a bow and a staff add their Accuracy to the player's side (#238, #268, Magic spec §2), and so does an Accuracy prayer (Prayer spec §5).
_Avoid_: Precision, attack bonus

**Style**:
How a fighter fights: melee, ranged or magic. A player's style is the weapon in hand when the hit resolves, so a sword or bare hands fight in melee, a bow or throwing knives at range, and a staff with magic (#271, #317). Each enemy has one fixed style in its stats (#271). The Thornling fights at range (#299), and the Skeleton Mage fights with magic (#335).
_Avoid_: Combat style, attack type, stance (each style has its own stances)

**Ranged enemy**:
An enemy with a shot reach in its stats, whatever its style: the Thornling shoots in the ranged style, and the Skeleton Mage casts in the magic style (#335). While fighting, it stands and attacks when its target is within reach and in sight. It follows its path toward the target if either condition fails. A shot or cast rolls like a swing and spends no ammunition.

**Skeleton Mage**:
Runestone Hollow's magic enemy, and Runic's first. It casts from up to 5 tiles, and each landed cast holds the player for 6 ticks. It chases players it notices within 3 tiles by a walking route. It can leave a bone sigil for Hollis's quest (#335).

**Combat triangle**:
The rule that melee beats ranged, ranged beats magic and magic beats melee (#72, #271). A player with a staff fights on its magic side, so a cast lands 10 points more often on a melee enemy and 10 less often on a ranged one (#317). A fighter whose style beats the other side's gains 10 points to land each hit, and one whose style is beaten loses 10, on the Accuracy and Avoidance scale. It applies to both sides of every swing and shot, changes how often a hit lands and never how hard, and leaves armour alone. An enemy's chance to hit still never falls below 5%.
_Avoid_: Rock-paper-scissors, style bonus, counter

**Blocking**:
The skill that makes a shield block more often; trained by blocking. It doesn't decide who can use a shield.
_Avoid_: Shield skill, parry

**Block**:
When a shield stops an enemy's hit that would have landed, so it does no damage. Only a player with a shield can block.
_Avoid_: Parry, dodge, miss

**Herblaw**:
The gathering skill trained by picking berries, herbs and potion plants from bushes, and by mixing potions.
_Avoid_: Herbalism, herblore

**Foraging**:
Former skill; became Herblaw, with its experience.

**Mining**:
The skill trained by taking ore from veins and smelting it into bars at a furnace.
_Avoid_: Gathering, quarrying

**Gathering skill**:
A skill trained by taking items from a **site**, a tile that runs out and grows back, either where it was or at another spot of its site pool: Herblaw from bushes, Mining from veins, Woodcutting from trees and Fishing from fishing spots. It names the family, and is no other name for any one skill.
_Avoid_: Resource skill, harvesting

**Making skill**:
A skill trained by turning materials into a product at a place it names: Mining's smelting at the furnace, Smithing and Jewelsmithing at the anvil, Cooking at the range or a fire, Crafting, Fletching and Leatherworking at the workbench, and Runecrafting at the altar. It names the family, and is no other name for any one skill. Mixing a potion is not one: it needs no place and takes no time.
_Avoid_: Production skill, artisan skill

**Smithing**:
The skill trained by turning bars into gear, arrowheads and throwing knives at an anvil. Smelting ore into bars is Mining.
_Avoid_: Crafting, forging

**Cooking**:
The skill trained by cooking raw fish and cuts at the range or a fire. The recipe sets the level and experience, and the player's Cooking level affects the chances of a burn and a Delicious meal.
_Avoid_: Chef work, cookery

**Firemaking**:
The skill trained by lighting fires from logs. It gates each log's fire, and pays the fire's experience when it appears.
_Avoid_: Burning

**Crafting**:
The skill trained by making the game's utilities and working reagents into capes at the workbench: rope from spider silk, torches from a log and a rope, vials from a gem, staves from a log and, from oak up, a gem (Magic spec §2), and the Gossamer cloak from a cape and silk (#225). It gates each product and pays its experience.
_Avoid_: Handicraft, construction

**Fletching**:
The skill trained by making the archer's stock at the workbench: arrow shafts from a log, arrows from shafts, arrowheads and feathers, and bows from a log and a rope (#228). It gates each product and pays its experience.
_Avoid_: Woodwork, carpentry

**Runecrafting**:
The skill trained by making runes from rune essence at the altar. It gates each rune and pays its experience, and a make never fails (#232). Once it is at a rune's doubling level, one essence makes two of that rune. It makes six runes: the four elementals and Magic's focus and fury runes (Magic spec §4).
_Avoid_: Magic, spellcraft

**Leatherworking**:
The skill trained by making the hands, feet and capes from hides at the workbench, two of the band's hides a piece and a rope for a cape. It gates each piece at its tier and pays its experience.
_Avoid_: Tanning, tailoring

**Jewelsmithing**:
The skill trained by making the necks and rings from bars and gems at the anvil, a bar alone at Copper and Bronze and with the tier-matched gem from Iron up. It gates each piece at its tier and pays its experience.
_Avoid_: Jewelcrafting, goldsmithing

**Identification**:
The one-off act of learning what the strange material really is, taught by Odo's second quest (#232). Finishing it sets the player's flag at once: every strange material they hold, bank included, turns to rune essence, and the veins' essence find gives essence from then on.
_Avoid_: Uncovering, appraisal

**Agility**:
The skill trained only by crossing obstacles, on a course or a shortcut. It gates each shortcut and raises the chance that a player's landed hits are critical. It does not count toward combat level. Runic has no run energy, and Agility adds none (#234).
_Avoid_: Running, stamina

**Obstacle**:
A crossing between a marked start tile and a landing tile that earns Agility experience. The crossing takes a fixed number of ticks. During those ticks the player cannot act or take a hit, and other players can cross the same obstacle. A shortcut can fail near its required level and cost a little health, but it never kills the player.
_Avoid_: Hurdle as the general term for an obstacle. Hurdle is also the name of one Southfield obstacle.

**Course**:
A loop of obstacles crossed in order. Each obstacle pays experience, and finishing the loop pays a lap bonus.
_Avoid_: Track, circuit

**Shortcut**:
An obstacle that leads somewhere: most open a pocket of the region that can't be reached any other way, and a few cut a long walk short. Each needs an Agility level. Some must first be **rigged** with a rope, which is spent once and keeps that shortcut open for that player for good.
_Avoid_: Passage, agility route

**Thieving**:
The skill trained by stealing: pickpocketing villagers and marks, taking from stalls, and opening strongboxes. Each target needs a Thieving level. Loot is its only reward. It does not count toward combat level, and players never steal from each other (#235).
_Avoid_: Stealing (as the skill's name), larceny

**Pickpocket**:
Stealing from a person, a villager or a mark, mostly for coins, now and then for an item that fits them. The banker is never a target. Failing costs a small hit that never kills, then a stun. After a few successes a person's pockets are empty for that player alone for a while, so one target can't pay forever (#61).
_Avoid_: Steal from, rob

**Mark**:
A person who stands in the region only to be pickpocketed, with no job to offer, such as Pell, the drunk outside the inn. A mark is not a villager; Jory was one until he took to the road (#391).
_Avoid_: Victim, target (alone), NPC

**Pell**:
The drunk, the first mark, who stands outside the inn's door. Pickpocketing him needs Thieving 1 and pays a few coins, and now and then a cooked perch as well (#250).
_Avoid_: Drunkard, the sot

**Jory**:
The travelling pedlar, a villager who travels on a fixed round with his pack, from the village square to Pickstead to Brackwater and back, and barters with players wherever he stands (#379, #380). Like Marta and Odo he can also be pickpocketed: that needs Thieving 10 and pays coins, and now and then a rope as well (#251).
_Avoid_: Peddler, trader, merchant

**Barter**:
Jory's job: a short list of swaps, one item for another with no coins, that changes each time he arrives somewhere. A barter never gives current-tier bars or gear (#379): no bar or piece of gear of Emberite or a higher tier, the tiers Smithing alone gives (#391). The client sends only which swap the player picked; the server checks they hold what Jory asks for.
_Avoid_: Trade (that is between players), deal, exchange

**Round**:
Jory starts at the village square, moves to Pickstead, then to Brackwater, and returns to the square. He stays 10 minutes at each stop and moves to the next at once, so a round takes 30 minutes (#399). His round and barter list start over when the server does.
_Avoid_: Route, patrol, schedule

**Stop**:
One of the tiles on Jory's round where he stands and barters. A stop is plain ground while he is away (#391).
_Avoid_: Station (that is where a player makes something), post

**Stun**:
A few ticks after a failed pickpocket when the player can't act or move and clicks are ignored. Enemies can still hit them.
_Avoid_: Freeze, daze

**Busy**:
A player held for a set number of ticks, who can't act or move while the server ignores their clicks. Each use says whether enemies can still hit the player: a stun says yes, and Agility's crossing says no (#236).
_Avoid_: Locked (that's the combat lock), frozen

**Stall**:
One of the Storekeeper's carts outside the general store, holding food, fish or gems, that a player steals items from. It empties for that player alone, for a while. If a player fails, the Storekeeper catches them: no loot, no hit, and that stall is closed to them for a while.
_Avoid_: Market stall, cart, booth

**Strongbox**:
A locked box out where the danger is, in the Boneyard or Runestone Hollow, that a player opens for gems, runes and coins. Its runes are an even pick of all six (Magic spec §4). It empties for that player alone, for a long while. If a player fails, a trap springs that hits harder than a failed pickpocket and can kill.
_Avoid_: Chest (that's the bank's avoided word), coffer

### Players

**Account**:
A friend's login: a username and password. Each account has exactly one player, who goes by the account's username.
_Avoid_: User, profile, character slot

**Save**:
What the server keeps of a player between logins: where they stand, their health, each skill's experience, their inventory, bank, worn gear, tools and pinned skills. A new account has none until its first save.
_Avoid_: Profile, record, snapshot

**Admin**:
An account flagged to use the admin dashboard, where it sees who is online and runs admin commands such as kicking a player or cutting an account off. It logs in with its normal username and password.
_Avoid_: Moderator, operator, GM

**Admin command**:
One thing an admin does to the game from the admin dashboard: kick, cut off, restore, reset password, broadcast, private message, restart or save now.
_Avoid_: Admin action

**Cut off**:
Said of an account barred from logging in, by an admin, until restored.
_Avoid_: Banned, suspended

**Invite code**:
The one shared secret a friend must give to create an account.
_Avoid_: Referral, key

**Action**:
The one thing a player is currently doing (walking, picking, mining, chopping, fishing, smithing, lighting or fighting); a new click replaces it.
_Avoid_: Task, job, activity

**Attack target**:
The enemy or player a fighting action is aimed at. The server records which kind it is. The synced target is the enemy's id or the player's session id. Attack on the player menu targets a player; retaliation still targets enemies only.

**Lighting**:
Making a fire from a log with a tinderbox, on the player's own tile. It takes a few ticks, and the log is burnt at once: a new click during the lighting loses it. Firemaking pays its experience when the fire appears.
_Avoid_: Ignite, burn (that's what a fish can do)

**Inventory**:
The fixed set of slots a player carries items in. A slot holds one piece of gear, or a stack.
_Avoid_: Bag, backpack

**Stack**:
Up to 20 of the same material, food, arrows or throwing knives in one inventory slot. Arrows and throwing knives are the only gear that stacks: arrows in the inventory and the ammo slot, and knives in the inventory and the weapon slot. All other gear holds one to a slot.
_Avoid_: Pile, bundle

**Chat command**:
A chat line that starts with `/`, such as `/pm`. The server reads it as an instruction instead of saying it aloud. Most mistakes get a line in the sender's own chat box only; a line past the length limit is dropped without one. `/help` lists every command with its usage, and `/who` lists every online player.
_Avoid_: Slash command

**Emote**:
A chat line sent with `/e <text>` that acts something out. It reads `<name> <text>` in bold, such as "**DeRusto dances**", in the chat box of every player who doesn't ignore the sender. Otherwise it behaves exactly like public chat: the same length limit, sent while dead, and shown over the sender's head.
_Avoid_: Action, `/me`

**Online**:
Said of a player whose character is in the world, including one whose connection dropped while a combat lock holds them there. A login still waiting to enter the world is not online yet. Private messages, follow and the friends list all use this one meaning.
_Avoid_: Connected, logged in

**Private message**:
A chat line sent with `/pm <name> <message>` to one online player. It shows in the sender's chat box (`To <name>:`) and in that player's (`From <name>:`), unless that player ignores the sender, and nowhere else, never over anyone's head. `/r <message>` sends one to the last player whose private message reached you during this login.
_Avoid_: PM (outside the command), whisper, DM

**Friends list**:
The accounts a player has added with `/friend <name>` and not removed with `/unfriend <name>` or `/ignore <name>`, kept on the server across logins. Adding is one-sided: the friend is not asked or told. The social panel (O) shows each friend as online or offline, and the player's chat box gets a line when a friend logs in or out.
_Avoid_: Buddy list, contacts

**Ignore list**:
The accounts a player has added with `/ignore <name>` and not removed with `/unignore <name>`, kept on the server across logins. The server drops their public chat, emotes and private messages before they reach this player, and the ignored player is not told: they still see their own lines. Ignoring a friend takes them off the friends list. The social panel (O) lists the names, with no status.
_Avoid_: Block list, mute

**Follow**:
An action started with `/follow <name>`: the player walks after another online player at walking speed and stops on a tile next to them, never on theirs. The target is not told. It ends with `/unfollow`, a new walk, gather or fight, the death of either player, the target logging out, or the target adding the follower to their ignore list. A dead target, or one who has the follower on their ignore list, cannot be followed, and the refusal does not say why.
_Avoid_: Trail, shadow

**Player menu**:
What right-clicking another player opens at the cursor: Trade, Follow, Attack, Examine, Message and Duel, in that order. Trade sends `/trade <name>`, Follow sends `/follow <name>` and Duel sends `/duel <name>`, each with the same errors as its command. Message types `/pm <name> ` into the player's chat box and sends nothing. Examine prints the other player's name and combat level in the player's own chat box. Attack asks the server to attack them. The server allows attacks between duel opponents (#477) and between players within the Wilderness level gap (#472). A refusal appears in the player's chat box. Right-clicking yourself opens nothing.
_Avoid_: Context menu, player options

**Trade window**:
The two-screen offer and confirm window two players use to swap items and coins. It opens for both at once when a trade request is answered while the two are within 4 tiles of each other, and closing it, from either side, cancels the trade for both with a chat line each. The offer screen shows both offers and lets each player change their own. Changing either offer clears both acceptances. Once both players accept, they check both offers in plain text and accept again to swap.
_Avoid_: Trade screen, exchange, Counter (that is the general store's)

**Trade offer**:
The non-quest items and coins a player puts forward in the trade window. Counts come from the player's inventory, where the items stay while offered. Each player can withdraw from their own offer. The other player sees the most recent change highlighted until the next change.

**Trade log**:
The record of completed trades. Each entry names both accounts, lists both trade offers and records when the players traded.

**Recent trades**:
The trade log entries in an admin's player drawer. It shows up to 20 completed trades for that player, newest first, with the time, the partner and what each side gave.

**Trade cancellation**:
Ending a trade without exchanging items. Closing the trade window, asking to walk or take another action, taking a hit, losing connection or logging out cancels the trade for both players. Both windows close and the server sends each player a chat line with the reason. Chat leaves the trade open.

**Trade request**:
An ask to trade, made from Trade on the player menu or with `/trade <name>`, and answered the same way by the asked player within 100 ticks (30 seconds). The asker and the asked must be within 4 tiles of each other, a diagonal step counting one, and neither may be in a combat lock, Busy or already trading. Answering opens the trade window at once when the two are still within 4 tiles, and nobody is walked anywhere; from farther away the answer is refused with "You need to be closer to trade." A trade request is answered only by asking to trade, so asking to duel never answers it.
_Avoid_: Trade invite, trade offer (an offer is what a player puts in the window)

**Drop**:
Moving some or all of one inventory slot onto the tile the player stands on, where it becomes one ground item. The amount comes from the amount menu, and the rest stays in the slot.
_Avoid_: Discard, destroy, delete

**Amount menu**:
The right-click choices **1**, **5**, **10**, **X** and **All** that Drop, and later the bank and the general store, offer on a stack. X asks for a number, and an amount larger than the stack takes all of it. A lone item offers the plain choice instead.
_Avoid_: Quantity picker, split menu

**Ground item**:
One item or stack lying on a tile. Only the player it belongs to can see and take it for the first minute, then everyone can, and it vanishes after three minutes. A recovered arrow or throwing knife joins a matching stack on that tile while the shooter still owns it, restarting both timers. All other drops form their own ground items. A stack taken into an inventory joins a matching stack there.
_Avoid_: Floor item

**Loot**:
What an enemy leaves when it dies: a ground item on the enemy's tile for each player who won it, belonging to that player for the first minute.
_Avoid_: Drop, reward

**Loot table**:
An enemy's **loot** by category (gear, material, quest, curio, coin or rune). Each player who damaged it rolls the whole table: each of a category's picks gives one of its items at the category's chance, chosen by weight, as a fixed count or a count from a range. If the enemy can leave bones, each player who damaged it rolls for them separately after rolling its loot table.
_Avoid_: Drop table

**Coin row**:
A loot table row for an enemy that carries coins. Its count range follows the enemy's band and sits below the comparable strongbox's range. The Gorger can leave coins as one of the picks from its bag (#383).

**Rune row**:
A caster's loot table row. Each successful pick gives a few air, water, earth or fire runes (#383).

**Pile**:
All the ground items on one tile. A tile holds any number of them.
_Avoid_: Heap, stack

**Food**:
An item that heals the player who eats it over the next few ticks. Berries, cooked fish, cooked cuts and prepared dishes are food. Raw fish, raw cuts, herbs and Marta's spice blend, onions and carrots are Cooking materials.
_Avoid_: Consumable, potion

**Delicious**:
The food Quality a meal can gain at the range or a fire. It gives the same base healing as the common meal and starts a short extra heal that runs through combat. Eating another Delicious meal refreshes that extra heal. The item's name appears in gold.
_Avoid_: Perfect, tasty, golden

**Healing pool**:
The health a player's eaten food has yet to give back, as healing ticks waiting in eating order. Each food gives its own amount per healing tick, one food's ticks at a time, so more food heals for longer but not faster.
_Avoid_: Heal over time, buff

**Dewpetal**:
A pale blue flower picked from its own bush in the deeper Thicket, at Herblaw 5. A potion plant: mixed with a vial into the Might potion. Not food.
_Avoid_: Dew flower, petal

**Nightbloom**:
A violet flower picked from its own bush in the deeper Thicket, at Herblaw 15. A potion plant: mixed with a vial into the Fortitude potion. Not food.
_Avoid_: Night flower

**Emberbloom**:
An ember-orange flower picked from its own bush in the deepest Thicket, at Herblaw 20. A potion plant: mixed with a vial into the Avoidance potion. Not food.
_Avoid_: Ember flower

**Bloodthorn**:
A blood-red thorn picked from its own bush in the Wilderness's deep band, at Herblaw 35, and nowhere else. A potion plant: mixed with a vial into the Bloodthorn potion. Not food (#393).
_Avoid_: Redthorn, wilderness herb

**Bloodthorn potion**:
The one potion the Wilderness gives, mixed at Herblaw 35. Drinking it starts all three Virtues at once for two minutes: +300 to the hit, +50% max health and +3 to Avoidance, each more than any safe potion gives. Like every potion, drinking again refreshes it and it is not saved on logout (#393).
_Avoid_: Wilderness potion, super potion

**Brinewort**:
A grey-green marsh plant picked from its own bush in the Saltfen, at Herblaw 30. Not mixed with a vial: used on a finished Might, Fortitude or Avoidance potion, it makes that potion's strong form. Not food (#397).
_Avoid_: Saltwort

**Strong potion**:
A **Strong might**, **Strong fortitude** or **Strong avoidance** potion, made at Herblaw 30 by mixing one Brinewort into one finished plain potion of that Virtue; mixing pays experience like any other mix. It carries the same Virtue for the same two minutes at a larger size (+200 to the hit, +40% max health, +2 to Avoidance), above the plain potion and below the Bloodthorn potion. Drinking one refreshes any potion buff, never stacking (#397).
_Avoid_: Super potion, greater potion

**Vial**:
A small empty bottle the general store sells from day one, and Crafting makes a second supply of from a cinderglass at the workbench (#225). One holds a potion while it is mixed, and is used up with the plant.
_Avoid_: Flask, bottle

**Potion**:
A drink mixed from one vial and one potion plant, and drunk like food is eaten. Drinking one starts its Virtue on the drinker for two minutes: Might adds to the hit, Fortitude raises max health, Avoidance adds a point of Avoidance. Drinking again refreshes it, never stacks it, and it runs through combat. It is not food: it heals nothing, the Virtue is the whole of it, and what a Fortitude bonus hasn't spent is lost when it runs out.
_Avoid_: Elixir, draught, consumable

**Mixing**:
Making a potion, anywhere in the inventory and with no station: using a vial on a potion plant. The plant's pick gate is the Herblaw level it needs, it pays 1.5 of the plant's pick experience, and the making engine's level and materials refusals apply. The base herb mixes nothing: it is Cooking material.
_Avoid_: Brewing, crafting

**Material**:
An item that goes into making something: ore, finds, bars, logs, fish, Emberbones, bones and heavy bones. An item can count as a material before it has a use.
_Avoid_: Resource, ingredient

**Ore**:
The raw metal a player takes from a vein. A successful mine gives 1 or 2.
_Avoid_: Rock, stone

**Log**:
The wood a player takes from a tree: birch, oak, charwood or greypine logs. A successful chop gives 1. Logs stack like ore.
_Avoid_: Wood, lumber, timber

**Greypine**:
The tree of the Grimfells, chopped at Woodcutting 30 for greypine logs. Its logs make the level-30 bow and the level-30 staff (#388).

**Fish**:
What a player catches at a fishing spot with a rod: **Perch** (Fishing 1), **Trout** (10) or **Pike** (20) at the Lake, and **Mullet** (25), **Sea bass** (30) or **Conger** (40) at a sea spot (#380, #396). Every lake spot can give any of the lake fish, and every sea spot any of the sea fish. The range cooks each sea fish into its own food. A catch is the spot's lowest fish unless the player's level lets a better fish come up instead. Fish are caught raw, so they are a material, not food, and can't be eaten until the range cooks them. A successful catch gives 1, and fish stack like ore.
_Avoid_: Raw fish

**Find**:
A material a vein sometimes gives along with its ore on a successful mine: tin from Copper and Iron veins, coal from Iron veins, gems from Emberite and Duskite veins, and bluestone from Duskite veins; and, from every vein, the essence find at 1 in 5, which is a strange material until the player identifies it (#232). A find is always 1.
_Avoid_: Drop, extra, byproduct, bonus

**Gem**:
A rare find from an Emberite or Duskite vein, rarest last. An Emberite vein gives Ashstone, Cinderglass or Heartflame; a Duskite vein gives Murkstone, Gloamglass or Nightheart, split 70%, 25% and 5% the same way. Jewelsmithing uses Murkstone for Brightember pieces and Gloamglass for Duskite pieces.
_Avoid_: Jewel, stone

**Duskite vein**:
The vein of the Grimfells, mined at Mining 30 for Duskite ore. It holds 3 mines and regrows in 700 ticks. On half its mines it also gives a **bluestone** (coal's rate), a gem on 1 in 20 (Emberite's rate: Murkstone, Gloamglass or Nightheart), and the essence find. Like every vein it is a site in a pool (#386).
_Avoid_: Duskite rock, Duskite node

**Bluestone**:
The find a Duskite vein gives on half its mines, a blue ore that stacks like coal. Brightember bars are smelted from Emberite ore and bluestone (#379).

**Bar**:
Metal made at a furnace from ore, plus a find for Bronze (tin) and Steel (coal), ready to become gear at an anvil.
_Avoid_: Ingot

**Strange material**:
The essence find's masked face, before the player identifies it (#232): a dull piece the veins give without telling what it is. It stacks like ore and is worth little at the store.
_Avoid_: Mystery item, unknown material

**Rune essence**:
The essence unmasked, once Odo's second quest teaches identification (#232): the stuff runes are made from. One essence makes one rune at the altar, or two once the player's Runecrafting is at that rune's doubling level.
_Avoid_: Essence (alone), pure essence

**Quest essence**:
An essence a vein gives only while a quest asks for it, and only until the player holds as many as it asks for. Odo's proof asks for one each of **copper essence**, **iron essence** and **emberite essence**, each from its own tier's veins at a 1 in 5 chance a successful mine. Hollis asks for five **Hollow essence**, from the essence rocks at 1 in 4. It is worth a coin at the store and is no use to anyone but the villager who asked.
_Avoid_: Proof piece, quest ore

**Rune**:
A small carved stone made at the altar from one rune essence, paid in Runecrafting experience and bought by the store (#232). Six exist, by their Runecrafting gate: the **air rune** (1), **focus rune** (1), **water rune** (5), **earth rune** (10), **fury rune** (15) and **fire rune** (20) (Magic spec §4).
_Avoid_: Talisman (there are none), magic stone

**Emberbone**:
A material needed to make Emberite gear. Each player who damages a Skeleton has a one-in-four chance to find an Emberbone when it dies. It can also come from a Gorger's bag, at one chance in a hundred per pick (#301).
_Avoid_: Trophy, token

**Prayer**:
A combat skill trained by burying bones, or by offering them at a shrine. Its level adds to Combat level at half weight, sets the maximum number of prayer points and gates the prayers. A **prayer** is one of twelve boosts a player turns on from the Prayer tab, which drains prayer points while it runs: three steps each of the Accuracy, Might and Avoidance prayers, and three wards (Prayer spec §5). Active prayers switch off at 0 points, on death and on logout.

**Prayer points**:
A pool of ten points per Prayer level. New players start full. The current amount is saved, and one point returns every twenty ticks while no prayer is active. Praying at a shrine refills twenty a tick. Each active prayer drains its own rate per 200 ticks, and the rates add up.

**Shrine**:
A small open stone shrine where a player prays to refill prayer points twenty a tick, or offers bones (#330). Two stand on the region: the village shrine on the village square's south-east corner, and the Cairns shrine just west of the Cairns, beyond every Cairn warden's reach. A shrine blocks walking but not shots, never runs out, and any number of players can share one.
_Avoid_: Prayer altar, chapel, temple

**Offer**:
The shrine action that gives up every bone and heavy bone in the bag, one every two ticks in bag order, for 15 Prayer experience a bone and 40 a heavy bone, about three times what burying pays. It stops when the bag holds no more bones or the player moves or clicks elsewhere, and is refused with no bones.
_Avoid_: Sacrifice, donate

**Accuracy prayer**:
A prayer ladder that adds points to the player's chance to land with every style, on the same scale as worn Accuracy: Sure Hand adds 3 at Prayer 1, True Aim 6 at Prayer 10 and Far Sight 10 at Prayer 20. Only one step runs at a time.
_Avoid_: Attack prayer, clarity

**Might prayer**:
A prayer ladder that adds to a landed hit with every style, on top of a Might potion: Firm Grip adds 50 at Prayer 4, Stone Fist 100 at Prayer 13 and Giant's Wrath 150 at Prayer 22. Only one step runs at a time.
_Avoid_: Strength prayer, damage prayer

**Avoidance prayer**:
A prayer ladder that adds to the player's Avoidance against every enemy, which still keeps its 5% chance: Light Step adds 3 at Prayer 7, Quick Shadow 6 at Prayer 16 and Mist Walker 10 at Prayer 25. Only one step runs at a time.
_Avoid_: Defense prayer, dodge prayer

**Ward**:
A prayer that halves the landed hits of one enemy style, after armour and rounding up, so a landed hit never falls to 0. Ward of Arrows guards against ranged enemies at Prayer 28, Ward of Steel against melee at 31 and Ward of Runes against magic at 34, each draining 40 points per 200 ticks. A ward leaves the enemy's chance to hit, blocking and crits alone, and Ward of Runes does not stop a Skeleton Mage's hold. One ward runs at a time, beside any boost prayers.
_Avoid_: Protection prayer, shield prayer

**Bury**:
An inventory action that takes two ticks and consumes one bone on completion. Bones give 5 Prayer experience and heavy bones give 13. A new action can interrupt the burial.

**Bones**:
A stackable material left by Skeletons, Tarn Oxen, Bristlebacks and Fenwings. Each player who damaged the enemy has a two-in-three chance of finding one on its tile, separate from its other loot. Burying one gives 5 Prayer experience, and offering one at a shrine 15. Each bone has a store value of 4 coins and sells to the store for 1.

**Cairnstone fragment**:
A stackable quest item chipped from a burial mound, one per click every eight ticks, only while Nessa's "Mending the mound" asks for it and until the player holds five. Turning in five restores the damaged burial mound. Coin-turn never turns it, and a store pays one coin for it (#372).

**Heavy bones**:
A stackable material left by Skeleton Mages, Cinderhorns and Cairn wardens at the same chance as bones. Burying one gives 13 Prayer experience, and offering one at a shrine 40. Each heavy bone has a store value of 8 coins and sells to the store for 3.

**Spider silk**:
A thread a Spider leaves behind, needed to make rope and to augment capes. Every Spider kill leaves 1 or 2, at even odds, for each player who damaged it (#272).
_Avoid_: Web, thread

**Rope**:
A length spun from two spider silk at the workbench. It rigs the Bramble swing and the Crag line, two of Agility's shortcuts: the first crossing spends one, and that shortcut stays rigged for that player for good. It also goes into torches, bows and capes, and sells at the general store.
_Avoid_: Cord, line

**Torch**:
A stick made at the workbench from a birch log and a rope. Nothing uses it yet: it waits for a dark place to light, gives no light of its own, and sells at the general store until then.
_Avoid_: Lamp, candle

**Arrow shaft**:
A stick split from a log at the workbench, ten to the log. A log of any tier makes the same shafts (#228).
_Avoid_: Shaft (alone), stick

**Feather**:
Part of the arrow recipe. Fenwings leave feathers, and the general store sells them (#228, #300).
_Avoid_: Plume, quill

**Throwing knife**:
A ranged weapon smithed from one bar at the anvil, plus an Emberbone at Emberite. Matching knives fit together in the weapon slot, up to 200. Each attack spends one from that stack (#228, #279).
_Avoid_: Dagger, knife (alone)

**Gear**:
What a player equips to fight better: a weapon (a sword raises how hard they hit, a bow how often, and a staff how often it lands), arrows in the ammo slot, a shield, which gives them a chance to block, or armour. It never wears out.
_Avoid_: Equipment

**Bow**:
A weapon fletched at the workbench from a log and a rope: the birch bow, the oak bow, the charwood bow and the Greypine bow (#388), from their own wood. It goes in the weapon slot, gated on Ranged at 1, 10, 20 and 30, and adds 5, 10, 15 or 20 points of Accuracy; it carries no hit bonus, since the arrow decides how hard a shot hits (#268). A bow worn before the Ranged gate came stays worn. Bows can roll improved versions, as can Brightember and Duskite arrows.
_Avoid_: Ranged weapon, longbow

**Staff**:
A weapon crafted at the workbench: the birch staff from a birch log, the oak staff from an oak log and an ashstone, the charwood staff from a charwood log and a cinderglass, and the Greypine staff from a Greypine log and a Gloamglass (#388), at Crafting 1, 10, 20 and 30. It goes in the weapon slot, gated on Magic at 1, 10, 20 and 30, adds 5, 10, 15 or 20 points of Accuracy, and carries no hit bonus, since the combat spell carries it. A shield can be worn with it. Staves roll improved versions on Crafting. A staff in hand fights in the magic style, casting the picked combat spell from up to 8 tiles every 10 ticks (Magic spec §2, §5).
_Avoid_: Wand, rod (that is the fishing tool)

**Ability bar**:
The ten numbered slots above the inventory. Each slot can hold a spell, food, potion or prayer shortcut. Click a slot or press its number to use it. A prayer shortcut turns its prayer on or off. The bar saves with the player (Magic spec §11, Prayer spec §6).

**Spellbook**:
The character sheet's fourth tab, beside Gear, Skills and Appearance. It lists the combat spells in gate order with each one's Magic gate, runes, hit bonus and effect, then the utility spells with their gate, runes and what they do. It greys spells above the player's Magic level and highlights the picked combat spell. Clicking a combat spell picks it, and clicking a utility spell casts it (Magic spec §6, §9).
_Avoid_: Spell list, magic tab

**Combat spell**:
A spell a staff casts at an enemy: a dart or a surge of air, water, earth or fire, eight in all. Each has a Magic gate, a hit bonus a landed cast adds, base experience every cast pays, and the runes every cast spends, hit or miss. A player picks one in the Spellbook or on the ability bar, and it stays picked, through logging out, until they pick another; a new player has none (Magic spec §5).
_Avoid_: Attack spell, offensive spell, spell (alone, once utility spells come)

**Dart**:
The lesser combat spell of an element, spending a focus rune with its elemental runes: air dart at Magic 1, water dart at 5, earth dart at 10 and fire dart at 20 (Magic spec §5).
_Avoid_: Bolt, strike

**Surge**:
The greater combat spell of an element, spending a fury rune with its elemental runes, with a higher gate and hit bonus than its dart: air surge at Magic 15, water surge at 25, earth surge at 30 and fire surge at 35 (Magic spec §5).
_Avoid_: Blast, wave

**Utility spell**:
A spell cast from the Spellbook with any weapon in hand, for travel or trade rather than a fight: Village teleport, Coin-turn and Hollow teleport. Each has a Magic gate, pays its Magic experience and spends its runes on every cast. Casting one replaces the player's current action, as a click does, and a refused cast names why and spends nothing (Magic spec §9).
_Avoid_: Spell (alone), skill spell, non-combat spell

**Village teleport**:
The utility spell that moves the caster to the village square, onto the respawn tile, at Magic 12 for 3 air runes and 1 fury rune, paying 15 experience. The combat lock refuses it (Magic spec §9).
_Avoid_: Home teleport, recall

**Hollow teleport**:
The utility spell that moves the caster just inside Runestone Hollow's gap, onto the tile west of Hollis, at Magic 28 for 3 earth runes, 1 air rune and 1 fury rune, paying 25 experience. It needs Hollis's quest done, and the combat lock refuses it (Magic spec §9).
_Avoid_: Altar teleport

**Coin-turn**:
The utility spell that turns one item into the general store's buy price in coins, anywhere, at Magic 20 for 3 fire runes and 1 focus rune, paying 10 experience. The player clicks the spell, then an inventory slot, and one item leaves that slot. It refuses coins, quest items (Odo's proof essences, the Hollow essence and the bone sigil) and anything else the store does not buy. The combat lock does not stop it (Magic spec §9).
_Avoid_: Alchemy, sell spell

**Hold**:
Being kept on one's tile for a few ticks, with attacks in reach still allowed. A landed earth spell holds an enemy for 6 ticks from a dart or 12 from a surge (Magic spec §8). A landed Skeleton Mage cast holds a player for 6 ticks: a walk click, or an attack or action that needs a step, is refused with "You are held and can't move.", while eating, drinking and casting still work (Magic spec §10). A later hold restarts the timer and never stacks. The label above the held figure reads Held.

**Weaken**:
The effect of a landed air spell. The enemy loses 5 Accuracy points from a dart or 10 from a surge, for 20 ticks. The label above it reads Weakened (Magic spec §8).

**Slow**:
The effect of a landed water spell. The enemy's next swing comes 4 ticks late from a dart or 8 from a surge. The label above it reads Slowed (Magic spec §8).

**Burn**:
The effect of a landed fire spell. It deals three hits, one every two ticks, each for 10% of the cast’s damage from a dart or 20% from a surge. It can kill and pays Magic and Hitpoints experience for damage dealt. The label above the enemy reads Burning (Magic spec §8).

**Focus rune**:
A rune for Magic spells, made at the altar from rune essence at Runecrafting 1 for 5 experience, two to an essence from Runecrafting 2 (Magic spec §4).
_Avoid_: Mind rune

**Fury rune**:
A rune for Magic spells, made at the altar from rune essence at Runecrafting 15 for 16 experience, two to an essence from Runecrafting 30 (Magic spec §4).
_Avoid_: Chaos rune, death rune

**Improved item**:
Gear of uncommon or rare Quality, which carries a Virtue. Making gives one, and so can a piece of gear in an enemy's loot, at the 4% a maker at the gate gets (#376, #384). Brightember and Duskite arrows and throwing knives can roll improved too (#387); the earlier tiers' ammo, which enemies drop, never does. One roll applies to a batch, and only matching Quality and Virtue stack together.
_Avoid_: Magic item, enchanted item, rare item (rare is one Quality)

**Quality**:
A step on the ladder an item is made at: common, uncommon or rare. A common item has no Virtue, an uncommon one has a Virtue, and a rare one has a Virtue at double the size. Food can also come out Delicious. Quality never changes an item's base stats, gate or look. Its colour shows in the item's name.
_Avoid_: Rarity, grade, tier (that's the metal)

**Virtue**:
The named boost an improved item gives one number combat reads: Fortitude raises max health, Might raises the hit, and Avoidance lowers an enemy's chance to hit. The Virtues on worn gear add up. A Virtue never raises a skill level, so it never changes combat level or meets a gate.
_Avoid_: Bonus (a sword's hit bonus and Mastery's share use that word), affix, enchantment

**Armour**:
Gear worn on the body that reduces the damage of hits that land, by a percentage. It doesn't make a hit less likely to land: that's Defense.
_Avoid_: Protection, plate

**Cape**:
Gear worn on the back: small armour, on the hands' line, and the slot an augmentation works on. Leatherworking makes one of three Virtues for each tier (#217), and a common cape carries its Virtue at half its uncommon size, an uncommon one at full and a rare one at double (#238). Its warmth stat stays dormant until a place needs it.
_Avoid_: Cloak (that's the Gossamer cloak), mantle

**Gloves**:
The hands' gear, made from hides at the workbench: small armour on its own line, 1–7% by tier (#217, #238, #387).
_Avoid_: Gauntlets, mitts

**Boots**:
The feet's gear, made from hides at the workbench: small armour on the helmet's line, 2–8% by tier (#217, #238, #387).
_Avoid_: Shoes, foot armour

**Amulet**:
The neck's gear, made from bars and gems at the anvil: Avoidance in tenths of a point, 5–16 by tier (#217, #238).
_Avoid_: Necklace, pendant, talisman (there are none)

**Ring**:
The hand's gear, made from bars and gems at the anvil: Accuracy in points added to the wearer's chance to hit, 5–16 by tier (#238).
_Avoid_: Band, signet

**Gossamer cloak**:
A cape that has taken its reagent's gift: the first augmentation turns a cape and one spider silk into it at the workbench. It keeps the cape's Quality and Virtue and adds a little Avoidance, and reads as the cape in every way but its name and that bonus (#217, #225).
_Avoid_: Cape (that's what it was)

**Augmentation**:
A reagent worked into a piece of gear at the workbench, owned by Crafting: the gear and its reagent become the gear's variant, which keeps the gear's Quality and Virtue and adds the reagent's gift. The Gossamer cloak is the first; more reagents later mean more of them (#217, #225).
_Avoid_: Enchanting, upgrade

**Gear slot**:
Where a piece of gear goes when it is equipped, out of the inventory. A player has eleven: weapon, shield, head, body, legs, hands, feet, cape, neck, ring and ammo. Each holds one item, but the weapon slot and the ammo slot keep a count, so a stack moves whole when it goes on, comes off or drops on death.
_Avoid_: Equipment slot

**Ammo slot**:
The eleventh gear slot, which holds one stack of arrows of one tier, up to 20, and nothing else. Arrows gate on Ranged by tier and carry the hit bonus a bow shot adds. Each shot spends one, hit or miss, and when the last goes the slot refills with up to 20 more of the same arrow from the inventory. Equipping more of the worn arrow tops the slot up to 20, and another tier swaps the stacks. It keeps its arrows while a sword is in hand, and drops its whole stack on death (#269).
_Avoid_: Quiver, ammunition slot

**Reach**:
How far a ranged weapon shoots, counted in tiles with a diagonal step as one: a bow reaches 6 and throwing knives 4, and Longrange adds 2 to either. A player who attacks an enemy out of reach or out of sight walks until it is in both, then shoots; with no tile they can walk to that has it in both, the attack is cancelled and the chat says so. A melee swing has no reach; it needs the player next to the enemy (#270).
_Avoid_: Range (the cooking station), distance

**Sight**:
Whether a shot can fly from the shooter to the target: the straight line between their tiles crosses no tall tile, even at a corner. Water, bushes, doors and every other low tile let it pass (#270, #278).
_Avoid_: Line of fire, LOS

**Tall tile**:
A tile a shot cannot pass: a house wall, a tree (a prop, or a Woodcutting tree that is not a stump), a rock (a prop, an ore vein or an essence vein), one of Runestone Hollow's columns or standing stones, or a burial mound in the Cairns (#302).
_Avoid_: Wall (alone), obstacle (that's Agility's)

**Panel**:
A window that opens over the world: the character sheet, the smithing panel, the social panel, the journal or the pile window. Any number can be open at once, each dragged by its title bar, and Escape closes the one in front. The inventory and the bottom bar are not panels.
_Avoid_: Window (alone), dialog, menu

**Tooltip**:
The one dark box that shows beside the cursor on every hover in the game. An item's tooltip gives its name and kind, then its stats if it has any.
_Avoid_: Slot tip, hover text, title

**Character sheet**:
The panel a player opens to see their gear slots, Toolbelt and all their skills.
_Avoid_: Equipment screen, paper doll

**Pinned skill**:
A skill a player has chosen to show on the bottom bar, up to six. Every skill always shows on the character sheet, pinned or not.
_Avoid_: Favourite skill, tracked skill

**Smithing panel**:
The panel a player opens by clicking a station, to choose what to make there.
_Avoid_: Crafting menu, recipe list

**Social panel**:
The panel a player opens with O or the Social button on the bottom bar. It has two tabs: the friends list, with each friend shown online or offline, and the ignore list, with an Unignore button beside each name.
_Avoid_: Friends panel, friends window

**Tier**:
One of the metals, from lowest to highest: Copper (1), Bronze (5), Iron (10), Steel (15), Emberite (20), Brightember (25) and Duskite (30). A tier's bars and gear, and its ore where it has veins, all share its level gate. Only Copper, Iron, Emberite and Duskite have veins; Bronze, Steel and Brightember bars are smelted from another tier's ore and a find (Brightember from Emberite ore and bluestone, a Duskite vein's find).
_Avoid_: Grade, rank

**Brightember**:
The level-25 metal. One Emberite ore and one bluestone smelt into a Brightember bar at a furnace (#387).

**Duskite**:
The level-30 metal. One Duskite ore smelts into a Duskite bar at a furnace (#387).

**Tinderbox**:
A tool the Forester gives players alongside the axe, free on ask in conversation. Lighting a fire takes one, along with a log.
_Avoid_: Fire striker, lighter

**Tool**:
What a player must own to do some work: a pickaxe for Mining, an axe for Woodcutting, a fishing rod for Fishing, a hammer at an anvil, a tinderbox for Firemaking. Owning one is enough: a tool has no tiers and never changes how fast work goes. A tool is never lost and takes no inventory slot.
_Avoid_: Gear, equipment

**Toolbelt**:
The tools a player owns. It has no limit and grows as tools are added, unlike the inventory.
_Avoid_: Tool inventory, bag

**Respawn**:
Returning to the village with full health after dying. Levels and experience stay; the inventory and worn gear drop where the player fell, and only the Toolbelt is kept (#119). A duel death is never a Respawn: the loser keeps everything but their stake and leaves at the Arena gate (#478).
_Avoid_: Revive, resurrect

**Combat lock**:
The short time after combat during which a player cannot log out.
_Avoid_: Logout timer, combat tag
