import { Client, CloseCode } from "@colyseus/sdk";
import {
  GATHERING,
  loadRegion,
  respawnTile,
  siteId,
  TAKEN_OVER_CLOSE_CODE,
} from "@runic/shared";
import { DefaultLoadingManager } from "three";
import regionMap from "../../maps/region.tmj?raw";
import regionTileset from "../../maps/region.tsj?raw";
import { addBarButtons } from "./barButtons.ts";
import { addObstacles } from "./obstacles.ts";
import { addMarks } from "./marks.ts";
import { addStalls } from "./stalls.ts";
import { showEmptied } from "./emptied.ts";
import { addStrongboxes } from "./strongboxes.ts";
import { addVillagers } from "./villagers.ts";
import { addJory } from "./jory.ts";
import { showBottomBar } from "./bottomBar.ts";
import { loadCharacters, loadEnemies } from "./characters.ts";
import { walkOnClick } from "./clicks.ts";
import { showBuffs } from "./delicious.ts";
import { showDialogueBox } from "./dialogueBox.ts";
import { showEnemies } from "./enemies.ts";
import { showFires } from "./fires.ts";
import { showFights } from "./fights.ts";
import { showGatheringSites } from "./gatheringSites.ts";
import { showGroundItems } from "./groundItemSacks.ts";
import { showMounds } from "./moundClicks.ts";
import { showJournal } from "./journal.ts";
import { forgetToken, joinWorld } from "./login.ts";
import { refreshTip } from "./tooltip.ts";
import { showForfeitButton } from "./forfeitButton.ts";
import { showLogoutConfirm } from "./logoutConfirm.ts";
import { watchPanels } from "./panels.ts";
import { showPileWindow } from "./pileWindow.ts";
import { showPlayers, type WorldConnection } from "./players.ts";
import { isTakenOver, rejoin, servedVersion } from "./reconnect.ts";
import { addRegionMeshes } from "./regionMeshes.ts";
import { focusOn, scene } from "./scene.ts";
import { showSmithingPanel } from "./smithingPanel.ts";
import { showSocialPanel } from "./socialPanel.ts";
import { addStations } from "./stations.ts";

const loading = document.getElementById("loading")!;
let loaded = 0;
// Every model loader uses the default manager; its total grows as files are found, so never step back.
DefaultLoadingManager.onProgress = (_url, done, total) => {
  // A glTF can count as done before its own textures are found, so only the models settling make 100.
  loaded = Math.max(loaded, Math.min(99, Math.round((done / total) * 100)));
  loading.querySelector("i")!.style.width = `${loaded}%`;
  loading.setAttribute("aria-valuenow", String(loaded));
};

const { tiles, pools } = loadRegion(regionMap, regionTileset);
// Every spot gets a site drawn on it, gone until the server puts one there.
const spots = pools.flatMap(({ skill, kind, spots }) =>
  spots.map(({ x, y }) => {
    Object.assign(tiles[y]![x]!, { [GATHERING[skill].site]: kind });
    return siteId({ x, y });
  }),
);
const strongboxes = addStrongboxes(tiles);
const obstacleUnder = addObstacles(tiles);
const respawn = respawnTile(tiles);
focusOn(respawn.x, respawn.y);
const [
  newFigure,
  newEnemy,
  regionMeshes,
  standingVillagerUnder,
  markUnder,
  stalls,
  jory,
] = await Promise.all([
  loadCharacters(),
  loadEnemies(),
  addRegionMeshes(scene, tiles),
  addVillagers(tiles),
  addMarks(tiles),
  addStalls(tiles),
  addJory(),
])
  // Loads still in flight after a failure would look for a bar that is gone.
  .finally(() => (DefaultLoadingManager.onProgress = () => {}))
  .catch((error) => {
    loading.dataset.failed = "";
    loading.setAttribute("role", "alert");
    loading.removeAttribute("aria-label");
    loading.textContent = "Could not load the game. Reload to try again.";
    throw error;
  });
for (const id of spots) regionMeshes.setSiteLook(id, "gone");
/** The villager under a click: one standing on the map's tiles, or Jory wherever his round has him. */
const villagerUnder: typeof standingVillagerUnder = (raycaster) =>
  standingVillagerUnder(raycaster) ?? jory.under(raycaster);
// The splash stays behind the login form until the first join settles.
loading.remove();
const { setSiteLook, siteModel, stationModels, moundModels, setMoundRestored } =
  regionMeshes;
const stationUnder = addStations(tiles, stationModels);
watchPanels();

const status = document.getElementById("status")!;
const logout = document.getElementById("logout")!;
const client = new Client(location.origin);
addBarButtons();

/** Everything that shows a room tidies up after itself in that room's onLeave. */
function enterWorld(room: WorldConnection) {
  status.textContent = "";
  const { sayOverhead, otherPlayerUnder } = showPlayers(room, newFigure, tiles);
  const openMenu = showBottomBar(room, sayOverhead, tiles);
  const enemyUnder = showEnemies(room, newEnemy);
  jory.follow(room);
  walkOnClick(
    room,
    tiles,
    enemyUnder,
    showGatheringSites(room, tiles, spots, setSiteLook, siteModel),
    stationUnder,
    showFires(room),
    showSmithingPanel(room),
    villagerUnder,
    markUnder,
    stalls.stallUnder,
    strongboxes.strongboxUnder,
    obstacleUnder,
    showGroundItems(room, enemyUnder),
    // It opens only with the player on the pile, which the following camera settles at the screen's
    // centre; projecting the pile now would use the camera still on its way there.
    showPileWindow(room, () => ({ x: innerWidth / 2, y: innerHeight / 2 })),
    otherPlayerUnder,
    openMenu,
    showMounds(room, moundModels, setMoundRestored),
  );
  showSocialPanel(room);
  showJournal(room);
  showFights(room);
  showBuffs(room);
  showEmptied(room, {
    stall: stalls.wares,
    strongbox: strongboxes.closedLooks,
  });
  showDialogueBox(room);
  // On the frame after every panel's own handler, as the bottom bar draws its slots on the next frame.
  room.onStateChange(() => requestAnimationFrame(refreshTip));

  logout.hidden = false;
  showLogoutConfirm(room);
  showForfeitButton(room);
  // If the SDK can't get back in, onLeave rejoins.
  room.onDrop(() => (status.textContent = "Reconnecting…"));
  room.onReconnect(() => (status.textContent = ""));
  // The server decides whether a log out goes through, so the token stays until it does.
  room.onLeave(async (code) => {
    logout.hidden = true;
    // Its controls would send to the room just left. A rejoin's showBottomBar brings it back.
    document.getElementById("bar")!.hidden = true;
    document.getElementById("sheet")!.hidden = true;
    document.onkeydown = null;
    if (code === CloseCode.CONSENTED) {
      forgetToken();
      location.reload();
    } else if (code === TAKEN_OVER_CLOSE_CODE) {
      showTakenOver();
    } else {
      status.textContent = "Reconnecting…";
      await enter(() =>
        rejoin(
          import.meta.env.VITE_BUILD_VERSION,
          servedVersion,
          () => joinWorld(client),
          () => location.reload(),
        ),
      );
    }
  });
}

function showTakenOver() {
  status.textContent = "Logged in somewhere else. Reload to play here.";
}

/** A newer login can replace this one while its join still waits on a lock. */
async function enter(join: () => Promise<WorldConnection>) {
  try {
    enterWorld(await join());
  } catch (error) {
    if (!isTakenOver(error)) throw error;
    showTakenOver();
  } finally {
    document.getElementById("splash")?.remove();
  }
}

await enter(() => joinWorld(client));
