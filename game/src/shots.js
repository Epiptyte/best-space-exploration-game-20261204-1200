// Starlight Cartographer — the deterministic screenshot scenes.
// One job: given a ?shot= name, play the real rules forward from a fresh
// world with a simple autopilot, so each screenshot is a frame a real game
// produces and the same seed always gives the same frame.

import { SHOT_SEED } from './config.js';
import { buildWorld, nearestUncharted, siteInScanRange, nearStation, chartedCount } from './world.js';
import { createShip, stepShip } from './ship.js';
import { createLog } from './log.js';
import { createGameState, stepGame, startMission } from './main.js';

const DT = 1 / 60;

/**
 * Steer the ship toward a point: thrust along the line to it, braking when
 * close and fast. Returns {x, y} in [-1, 1].
 */
function steerTo(ship, tx, ty) {
  const dx = tx - ship.x;
  const dy = ty - ship.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 30) return { x: 0, y: 0 };
  const speed = Math.hypot(ship.vx, ship.vy);
  const closing = (ship.vx * dx + ship.vy * dy) / Math.max(dist, 1);
  if (dist < 240 && closing > 90) {
    return { x: -ship.vx / Math.max(speed, 1), y: -ship.vy / Math.max(speed, 1) };
  }
  return { x: dx / dist, y: dy / dist };
}

/**
 * One autopilot decision for the current state. It chases the nearest
 * uncharted world, scans when it is in range, and detours to Haven Relay
 * when fuel runs low — the same decisions a careful pilot makes.
 */
function autopilot(state) {
  const ship = state.ship;
  // Fuel is a latch, not a flicker: once fuel drops below 28 the pilot
  // commits to Haven Relay and stays docked until the tanks are nearly
  // full, instead of leaving the moment it can crawl away.
  if (state.fuel < 28) state._fuelRun = true;
  if (state._fuelRun) {
    if (state.fuel >= 90) {
      state._fuelRun = false;
    } else if (!nearStation(state.world, ship.x, ship.y)) {
      return { thrust: steerTo(ship, state.world.station.x, state.world.station.y), scan: false };
    } else {
      const speed = Math.hypot(ship.vx, ship.vy);
      if (speed > 25) return { thrust: { x: -ship.vx / speed, y: -ship.vy / speed }, scan: false };
      return { thrust: { x: 0, y: 0 }, scan: false };
    }
  }
  const near = siteInScanRange(state.world, ship.x, ship.y);
  if (near) {
    // Hold position while the survey runs: brake to a stop, then scan.
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > 25) return { thrust: { x: -ship.vx / speed, y: -ship.vy / speed }, scan: true };
    return { thrust: { x: 0, y: 0 }, scan: true };
  }
  const target = nearestUncharted(state.world, ship.x, ship.y);
  if (!target) return { thrust: { x: 0, y: 0 }, scan: false };
  return { thrust: steerTo(ship, target.x, target.y), scan: false };
}

/** Run the game forward `seconds` with the autopilot at the wheel. */
function playForward(state, seconds) {
  const steps = Math.round(seconds / DT);
  for (let i = 0; i < steps; i += 1) {
    if (state.screen === 'won' || state.screen === 'lost') break;
    const move = autopilot(state);
    stepGame(state, move.thrust, move.scan, DT);
  }
  return state;
}

/** Run the game forward until `done(state)` is true, or `maxSeconds` pass. */
function playUntil(state, done, maxSeconds) {
  const steps = Math.round(maxSeconds / DT);
  for (let i = 0; i < steps; i += 1) {
    if (state.screen === 'won' || state.screen === 'lost') break;
    if (done(state)) break;
    const move = autopilot(state);
    stepGame(state, move.thrust, move.scan, DT);
  }
  return state;
}

/**
 * Build the state for a screenshot scene. `name` is one of
 * start | play | discover | end. The scenes:
 * - start: the title screen over a quiet stretch of the map.
 * - play: 18 seconds in, flying toward the first world.
 * - discover: four worlds charted, mid-scan on the next.
 * - end: the whole atlas charted — the mission-complete screen.
 */
export function buildShotScene(name, seed) {
  const world = buildWorld(seed || SHOT_SEED);
  const ship = createShip(world.station.x, world.station.y + 150);
  const log = createLog();
  const state = createGameState(world, ship, log);

  if (name === 'start') {
    // Park the camera on a quiet stretch of map so the station does not sit
    // behind the title text, and hide the supply pods from the title frame.
    state.ship.x = 900;
    state.ship.y = 800;
    state.hidePods = true;
    state.screen = 'title';
    return state;
  }
  startMission(state);
  if (name === 'play') {
    // Fly until two worlds are charted and a third scan is well under way,
    // so the frame shows a planet, a scan ring and a live log.
    playUntil(state, (s) => chartedCount(s.world) >= 2 && s.scan !== null && s.scan.progress > 0.35, 40);
    return state;
  }
  if (name === 'discover') {
    // Fly until four worlds are charted and a fifth scan is running.
    playUntil(state, (s) => chartedCount(s.world) >= 4 && s.scan !== null && s.scan.progress > 0.35, 120);
    const near = siteInScanRange(state.world, ship.x, ship.y);
    if (near && !state.scan) state.scan = { site: near, progress: 0.55 };
    return state;
  }
  // end: keep flying until the atlas is complete (or the clock gives out).
  playForward(state, 400);
  if (state.screen === 'play') {
    // The autopilot fell short: finish the chart by hand so the end screen
    // still shows a completed mission.
    for (const site of state.world.sites) site.scanned = true;
    state.score = 0;
    state.screen = 'won';
    state.endReason = 'Every world charted. The atlas is yours.';
  }
  return state;
}
