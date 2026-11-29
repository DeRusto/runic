/** What a synced schema turns into as plain data; a plain object is already that. */
type Plain<T> = T extends { toJSON(): infer J } ? J : T;

/** A synced schema's fields as a plain object. Spreading the schema itself copies nothing: its values sit behind accessors. */
const plainOf = <T extends object>(value: T): Plain<T> =>
  ("toJSON" in value && typeof value.toJSON === "function"
    ? value.toJSON()
    : { ...value }) as Plain<T>;

/** A player, synced or plain, with its skill experience and its worn gear in child schemas. */
type NestedPlayer = { skills: object; equipment: object };

/** What `flatPlayerOf` gives for `P`. */
export type FlatPlayer<P extends NestedPlayer> = Omit<
  Plain<P>,
  "skills" | "equipment"
> &
  Plain<P["skills"]> &
  Plain<P["equipment"]>;

/** A copy of a player with its skill experience and worn gear lifted beside its own fields, for the shared rules that read a player as one flat object (#349). Read-only: writes to it reach nobody. */
export const flatPlayerOf = <P extends NestedPlayer>(
  player: P,
): FlatPlayer<P> => {
  const { skills, equipment, ...fields } = plainOf(player) as {
    skills?: unknown;
    equipment?: unknown;
  };
  void skills;
  void equipment;
  return {
    ...fields,
    ...plainOf(player.skills),
    ...plainOf(player.equipment),
  } as FlatPlayer<P>;
};
