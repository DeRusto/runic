# Improved items are compound id strings, not item objects

An improved item carries its Quality and Virtue in its id: the base id, then the Quality, then the Virtue, all in one string (for example `copperChestplate:uncommon:fortitude`). Every place an item lives already holds one string id: inventory slots, the worn-gear fields and save columns (eleven since the ammo slot, whose count sits in a column of its own), and ground items. So a compound id needs no change to the save schema, the synced schema or ground items, and old saves need no conversion, since a plain id is a common item. We ruled out a separate table entry for every item, Quality and Virtue, which multiplies hundreds of entries across the metal tiers. We also ruled out items that carry their own data as objects, which would change the shape of every inventory slot, gear field, save column and ground item for the sake of two values.

## Consequences

- One shared helper splits an id into its base id, Quality, Virtue and reagent variant. Every lookup that reads gear stats, stack size, gates, names, icons or the worn look goes through it and reads the base id.
- An improved item meets the same gate, wears the same look and keeps the same base stats as its common form. Only the Virtue and how the item is named and framed differ.
- Worn gear syncs to every player in the room, so they all see a player's Quality and Virtue. This is intended.
- Brightember and Duskite arrows and throwing knives can roll improved (#387). Each batch has one Quality and Virtue. Inventory, bank and worn stacks match the whole id, so each stack holds a single version. Earlier tiers of arrows and throwing knives stay common (Ranged spec §2).
- A reagent variant (#217's gossamer cloak) rides the same string as one more segment, after the Virtue where there is one: `copperMightCape:uncommon:fortitude:gossamer`, or `copperMightCape:gossamer` on a common cape. The helper reads the segments by what they name, not by position, so a variant can stand without a Quality before it.
