// Starlight Cartographer — the game itself.
// One job: own the state, the rules (fuel, scans, refuel, the clock, the win)
// and the frame loop; everything drawn lives in render.js.

import { VIEW, SHIP, MISSION, SCORE, SHOT_SEED } from './config.js';
import { buildWorld, nearestUncharted, siteInScanRange, nearStation, podAt, gateAt, chartedCount } from './world.js';
import { createShip, stepShip, shipSpeed, stopShip } from './ship.js';
import { createInput, bindInput, wasPressed, consumePressed, thrustFromKeys, scanHeld, thrustTowardWaypoint, KEY } from './input.js';
import { createLog, addLog } from './log.js';
import { drawFrame, cameraFor } from './render.js';

const DT = 1 / 60;
const STRANDED_SECONDS = 2.5;

/** A fresh state around a built world. The mission starts on the title screen. */
export function createGameState(world, ship, log) {
  return {
    screen: 'title',
    world,
    ship,
    log,
    input: createInput(),
    fuel: SHIP.startFuel,
    ore: 0,
    data: 0,
    timeLeft: MISSION.seconds,
    elapsed: 0,
    score: 0,
    scan: null,
    nearSite: null,
    refuelling: false,
    objective: `CHART 0/${world.sites.length} WORLDS`,
    endReason: '',
    strandedFor: 0,
    camera: { x: 0, y: 0 },
  };
}

/** (Re)start the mission from a fresh world on the same seed. */
export function startMission(state) {
  const seed = state.world.seed;
  state.world = buildWorld(seed);
  state.ship = createShip(state.world.station.x, state.world.station.y + 150);
  state.log = createLog();
  state.fuel = SHIP.startFuel;
  state.ore = 0;
  state.data = 0;
  state.timeLeft = MISSION.seconds;
  state.elapsed = 0;
  state.score = 0;
  state.scan = null;
  state.nearSite = null;
  state.refuelling = false;
  state.strandedFor = 0;
  state.endReason = '';
  state.screen = 'play';
  updateObjective(state);
  addLog(state.log, 'Launch from Haven Relay — 8 worlds to chart.', 'info');
  addLog(state.log, 'Fuel is a decision. The clock is a decision.', 'info');
}

/** Keep the objective line honest about what is left. */
function updateObjective(state) {
  const found = chartedCount(state.world);
  state.objective = found === state.world.sites.length
    ? 'ATLAS COMPLETE'
    : `CHART ${found}/${state.world.sites.length} WORLDS`;
}

/** What the flight is worth right now. */
function liveScore(state) {
  return chartedCount(state.world) * SCORE.perSite + state.ore * SCORE.perOre + state.data * SCORE.perData;
}

function endMission(state, won, reason) {
  state.screen = won ? 'won' : 'lost';
  state.endReason = reason;
  const timeBonus = won ? Math.floor(state.timeLeft) * SCORE.timeBonus : 0;
  const fuelBonus = won ? Math.floor(state.fuel) * SCORE.fuelBonus : 0;
  state.score = liveScore(state) + timeBonus + fuelBonus;
  state.scan = null;
  addLog(state.log, won ? 'Mission complete — the atlas is yours.' : reason, won ? 'good' : 'bad');
}

/** Finish a scan: the world is charted, the log gains a line, the haul lands. */
function completeScan(state, site) {
  site.scanned = true;
  state.fuel = Math.max(0, state.fuel - SHIP.scanCost);
  if (site.resource === 'Ore' || site.resource === 'Ice' || site.resource === 'Gas') {
    state.ore += site.amount;
  } else {
    state.data += site.amount;
  }
  addLog(state.log, `Found: ${site.name} — ${site.resource} ${site.amount}. ${site.blurb}`, 'find');
  if (site.id === 'kethra' && !state.world.gate.open) {
    state.world.gate.open = true;
    addLog(state.log, 'The Shimmer Gate wakes — a shortcut across the map.', 'good');
  }
  updateObjective(state);
  if (chartedCount(state.world) === state.world.sites.length) {
    endMission(state, true, 'Every world charted. The atlas is yours.');
  }
}

/**
 * Advance the rules one fixed tick. `thrust` is the pilot's (or autopilot's)
 * direction; `scanning` is whether the scan key is held. Only runs while
 * the mission is live.
 */
export function stepGame(state, thrust, scanning, dt) {
  if (state.screen !== 'play') return;
  state.elapsed += dt;
  state.timeLeft -= dt;
  if (state.timeLeft <= 0) {
    state.timeLeft = 0;
    endMission(state, false, 'The clock ran out with worlds still uncharted.');
    return;
  }

  // Thrust needs fuel; a dry ship only drifts.
  const push = state.fuel > 0 ? thrust : { x: 0, y: 0 };
  const burned = stepShip(state.ship, push, dt);
  state.fuel = Math.max(0, state.fuel - burned);

  // Refuel at the station.
  state.refuelling = nearStation(state.world, state.ship.x, state.ship.y);
  if (state.refuelling && state.fuel < SHIP.maxFuel) {
    state.fuel = Math.min(SHIP.maxFuel, state.fuel + MISSION.refuelRate * dt);
  }

  // Scoop a supply pod.
  const pod = podAt(state.world, state.ship.x, state.ship.y);
  if (pod) {
    pod.taken = true;
    state.fuel = Math.min(SHIP.maxFuel, state.fuel + MISSION.podFuel);
    addLog(state.log, `Supply pod scooped — fuel +${MISSION.podFuel}.`, 'info');
  }

  // The gate drops the ship out the other end.
  const gate = gateAt(state.world, state.ship.x, state.ship.y);
  if (gate) {
    const other = gate === 'a' ? state.world.gate.b : state.world.gate.a;
    state.ship.x = other.x;
    state.ship.y = other.y;
    stopShip(state.ship);
    addLog(state.log, 'Shimmer Gate — across the map in a blink.', 'good');
  }

  // Scanning: hold the key in range and the survey completes. While a scan
  // runs, the survey thrusters hold the ship near still, so a little drift
  // does not keep resetting the survey.
  state.nearSite = siteInScanRange(state.world, state.ship.x, state.ship.y);
  if (scanning && state.nearSite && state.fuel > 0) {
    if (!state.scan || state.scan.site !== state.nearSite) {
      state.scan = { site: state.nearSite, progress: 0 };
    }
    state.scan.progress += dt / SHIP.scanSeconds;
    const hold = Math.max(0, 1 - 1.5 * dt);
    state.ship.vx *= hold;
    state.ship.vy *= hold;
    if (state.scan.progress >= 1) {
      const done = state.scan.site;
      state.scan = null;
      completeScan(state, done);
    }
  } else {
    state.scan = null;
  }

  // Stranded: no fuel, no speed, nowhere to refuel.
  if (state.fuel <= 0 && shipSpeed(state.ship) < 12 && !state.refuelling) {
    state.strandedFor += dt;
    if (state.strandedFor >= STRANDED_SECONDS) {
      endMission(state, false, 'Stranded — out of fuel, adrift in the dark.');
      return;
    }
  } else {
    state.strandedFor = 0;
  }
  if (state.fuel < 25 && !state._warnedLow) {
    state._warnedLow = true;
    addLog(state.log, 'Warning: fuel low. Reach Haven Relay or a pod.', 'warn');
  }
  if (state.fuel > 40) state._warnedLow = false;
}

/** Read the ?shot= and ?seed= parameters, if the page was opened for one. */
function shotParams() {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  if (!shot) return null;
  return { shot, seed: Number(params.get('seed') || SHOT_SEED) || SHOT_SEED };
}

/** Boot the game: title screen, live play, or one deterministic shot scene. */
export async function boot() {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const shot = shotParams();

  if (shot) {
    // Screenshot mode: build the scene, draw one frame, stop. No loop, no
    // input — the frame is exactly what the rules produced.
    const { buildShotScene } = await import('./shots.js');
    const state = buildShotScene(shot.shot, shot.seed);
    drawFrame(ctx, state, 1200);
    window.__shotReady = true;
    return;
  }

  const world = buildWorld(SHOT_SEED);
  const ship = createShip(world.station.x, world.station.y + 150);
  const state = createGameState(world, ship, createLog());
  state.camera = cameraFor(ship);
  window.__cartographer = state; // debug handle: lets a play-test read the live state
  bindInput(state.input, canvas, (sx, sy) => ({
    x: state.camera.x + (sx / canvas.clientWidth) * VIEW.width,
    y: state.camera.y + (sy / canvas.clientHeight) * VIEW.height,
  }));
  // Clicks on the title or end screens launch / restart; in play they only
  // set a waypoint (bindInput already did that).
  canvas.addEventListener('pointerdown', () => {
    if (state.screen === 'title') startMission(state);
    else if (state.screen === 'won' || state.screen === 'lost') startMission(state);
  });

  let last = performance.now();
  let acc = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const elapsed = Math.min(100, now - last);
    last = now;
    acc += elapsed / 1000;

    const input = state.input;
    if (wasPressed(input, KEY.start) && state.screen === 'title') startMission(state);
    if (wasPressed(input, KEY.restart) && (state.screen === 'won' || state.screen === 'lost' || state.screen === 'pause')) startMission(state);
    if (wasPressed(input, KEY.pause)) {
      if (state.screen === 'play') state.screen = 'pause';
      else if (state.screen === 'pause') state.screen = 'play';
    }
    consumePressed(input);

    if (state.screen === 'play') {
      let steps = 0;
      while (acc >= DT && steps < 5) {
        const keys = thrustFromKeys(input);
        const thrust = keys.x !== 0 || keys.y !== 0
          ? keys
          : thrustTowardWaypoint(input, state.ship) || { x: 0, y: 0 };
        stepGame(state, thrust, scanHeld(input), DT);
        acc -= DT;
        steps += 1;
      }
      if (steps === 5) acc = 0;
    } else {
      acc = 0;
    }
    drawFrame(ctx, state, now);
  }
  requestAnimationFrame(frame);
}

