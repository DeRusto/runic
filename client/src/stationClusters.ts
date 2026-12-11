import type { Tile } from "@runic/shared";

/** The most tiles apart, along either axis, two tiles of one station can stand; a kind's stations stand further apart than this. */
const SAME_STATION_REACH = 4;

/** `tiles` of one station kind split into the stations they make: tiles within reach of one another, step by step, belong together. */
export function clusterStationTiles<T extends Tile>(tiles: T[]): T[][] {
  const clusters: T[][] = [];
  for (const tile of tiles) {
    const near = clusters.filter((cluster) =>
      cluster.some(
        (other) =>
          Math.abs(other.x - tile.x) <= SAME_STATION_REACH &&
          Math.abs(other.y - tile.y) <= SAME_STATION_REACH,
      ),
    );
    const merged = [...near.flat(), tile];
    for (const cluster of near) clusters.splice(clusters.indexOf(cluster), 1);
    clusters.push(merged);
  }
  return clusters;
}
