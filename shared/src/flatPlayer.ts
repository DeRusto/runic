/** What a synced schema turns into as plain data; a plain object is already that. */
type Plain<T> = T extends { toJSON(): infer J } ? J : T;

/** A synced schema's fields as a plain object. Spreading the schema itself copies nothing: its values sit behind accessors. */
const plainOf = <T extends object>(value: T): Plain<T> =>
  ("toJSON" in value && typeof value.toJSON === "function"
    ? value.toJSON()
    : { ...value }) as Plain<T>;

/** A copy of a player, synced or plain, with its skill experience lifted beside its own fields, for the shared rules that read a player as one flat object (#349). Read-only: writes to it reach nobody. */
export const flatPlayerOf = <P extends { skills: object }>(
  player: P,
): Omit<Plain<P>, "skills"> & Plain<P["skills"]> => {
  const { skills, ...fields } = plainOf(player) as { skills?: unknown };
  void skills;
  return { ...fields, ...plainOf(player.skills) } as Omit<Plain<P>, "skills"> &
    Plain<P["skills"]>;
};
