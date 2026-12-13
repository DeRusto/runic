import type { GearSlot } from "./gear.ts";

/** One filled slot as the admin dashboard shows it, or null for an empty one. */
export type InspectedSlot = { item: string; count: number } | null;

/** What the admin dashboard shows of a player: live while they are online, else their last save. */
export type PlayerInspection = {
  x: number;
  y: number;
  /** In hundredths of a Hitpoints level, as the simulation keeps it. */
  health: number;
  /** Experience by skill name, in `SKILLS` order. */
  skills: Record<string, number>;
  /** What each gear slot holds, with the count a stacking slot carries. */
  gear: Record<GearSlot, InspectedSlot>;
  inventory: InspectedSlot[];
  bank: InspectedSlot[];
};
