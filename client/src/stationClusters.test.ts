import { describe, expect, it } from "vitest";
import { clusterStationTiles } from "./stationClusters.ts";

const at = (x: number, y: number) => ({ x, y });

describe("clusterStationTiles", () => {
  it("should keep the tiles of one station together", () => {
    const furnace = [at(36, 37), at(37, 37), at(36, 38), at(37, 38)];
    expect(clusterStationTiles(furnace)).toEqual([furnace]);
  });

  it("should split two stations of one kind that stand far apart", () => {
    const smithy = [at(36, 37), at(37, 37)];
    const pickstead = [at(99, 73), at(100, 73)];
    expect(clusterStationTiles([...smithy, ...pickstead])).toEqual([
      smithy,
      pickstead,
    ]);
  });

  it("should keep a station whose parts stand a few tiles apart as one", () => {
    const altar = [at(10, 10), at(8, 11), at(12, 11)];
    expect(clusterStationTiles(altar)).toHaveLength(1);
  });
});
