import { Decoder, Encoder, Metadata } from "@colyseus/schema";
import { SKILLS } from "@runic/shared";
import { expect, test } from "vitest";
import { Player, Skills, WorldState } from "./worldState.ts";

/** The names of a schema's synced fields, in the order Colyseus numbers them. */
const syncedFieldsOf = (schema: typeof Player | typeof Skills) =>
  Object.keys(Metadata.getFields(schema));

test("every row in SKILLS is a synced field of a player's skills, so a new skill needs no schema edit", () => {
  expect(syncedFieldsOf(Skills)).toEqual(SKILLS.map(([, field]) => field));
});

test("the player schema keeps well under Colyseus's cap on synced fields, with skills and gear as one field each", () => {
  const fields = syncedFieldsOf(Player);
  expect(fields.length).toBeLessThanOrEqual(30);
  expect(fields).toContain("skills");
  expect(fields).toContain("equipment");
  expect(fields.filter((field) => field.endsWith("Xp"))).toEqual([]);
});

test("each player gets their own skills, and experience earned in them reaches clients", () => {
  const server = new WorldState();
  server.players.set("a", new Player());
  server.players.set("b", new Player());
  const encoder = new Encoder(server);
  const client = new WorldState();
  const decoder = new Decoder(client);
  decoder.decode(encoder.encodeAll());

  server.players.get("a")!.skills.miningXp = 50;
  decoder.decode(encoder.encode());
  expect(client.players.get("a")!.skills.miningXp).toBe(50);
  expect(client.players.get("b")!.skills.miningXp).toBe(0);
});
