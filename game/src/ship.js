// Starlight Cartographer — the survey ship.
// One job: the ship's motion. Thrust adds velocity, drift carries it on,
// and every second of thrust burns fuel.

import { SHIP } from './config.js';
import { clamp } from './random.js';

/** A fresh ship, parked beside Haven Relay. */
export function createShip(x, y) {
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 2, // nose up; it follows the direction of travel
    thrusting: false,
    flame: 0, // 0..1, how hard the engine is visibly burning
  };
}

/**
 * Step the ship one fixed tick. `thrust` is {x, y} in [-1, 1] (a direction
 * the pilot is pushing). Returns the fuel burned this tick.
 */
export function stepShip(ship, thrust, dt) {
  const mag = Math.hypot(thrust.x, thrust.y);
  let burned = 0;
  if (mag > 0.01) {
    const nx = thrust.x / Math.max(mag, 1);
    const ny = thrust.y / Math.max(mag, 1);
    ship.vx += nx * SHIP.accel * dt;
    ship.vy += ny * SHIP.accel * dt;
    ship.thrusting = true;
    ship.flame = Math.min(1, ship.flame + dt * 8);
    burned = SHIP.fuelBurn * dt;
  } else {
    ship.thrusting = false;
    ship.flame = Math.max(0, ship.flame - dt * 6);
  }
  // Drag: the ship keeps drifting, just a little slower each second.
  const decay = Math.max(0, 1 - SHIP.drag * dt);
  ship.vx *= decay;
  ship.vy *= decay;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP.maxSpeed) {
    ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
    ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  // Bounce softly off the edge of the charted map.
  if (ship.x < 40) { ship.x = 40; ship.vx = Math.abs(ship.vx) * 0.5; }
  if (ship.x > 3360) { ship.x = 3360; ship.vx = -Math.abs(ship.vx) * 0.5; }
  if (ship.y < 40) { ship.y = 40; ship.vy = Math.abs(ship.vy) * 0.5; }
  if (ship.y > 2160) { ship.y = 2160; ship.vy = -Math.abs(ship.vy) * 0.5; }
  if (speed > 12) ship.angle = Math.atan2(ship.vy, ship.vx);
  return burned;
}

/** Current speed in pixels per second. */
export function shipSpeed(ship) {
  return Math.hypot(ship.vx, ship.vy);
}

/** Kill the ship's drift (used when a gate jump drops it somewhere new). */
export function stopShip(ship) {
  ship.vx = 0;
  ship.vy = 0;
  ship.flame = 0;
}
