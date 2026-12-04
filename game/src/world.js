// Starlight Cartographer — the star map itself.
// One job: build a seeded world (stars, nebulae, sites, pods, gate) and answer
// questions about it: what is near the ship, what is left to chart.

import { WORLD, SITES, STATION, GATE, PODS, SHOT_SEED } from './config.js';
import { makeRng, range, clamp } from './random.js';

const STAR_COUNT = 260;
const NEBULA_COUNT = 9;

/** A fresh world for `seed`. Sites start uncharted, pods uncollected. */
export function buildWorld(seed) {
  const rng = makeRng(seed);
  const stars = [];
  for (let i = 0; i < STAR_COUNT; i += 1) {
    stars.push({
      x: rng() * WORLD.width,
      y: rng() * WORLD.height,
      r: range(rng, 0.6, 2.2),
      twinkle: range(rng, 0, Math.PI * 2),
      warm: rng() < 0.25,
    });
  }
  const nebulae = [];
  const nebulaHues = ['#274b8f', '#5a2f7a', '#1f6f6b', '#7a3a4a', '#2f4a7a'];
  for (let i = 0; i < NEBULA_COUNT; i += 1) {
    nebulae.push({
      x: rng() * WORLD.width,
      y: rng() * WORLD.height,
      r: range(rng, 260, 520),
      colour: nebulaHues[i % nebulaHues.length],
    });
  }
  const sites = SITES.map((def) => ({
    ...def,
    scanned: false,
    // A little seeded wobble so each seed's map is its own.
    x: def.x + range(rng, -24, 24),
    y: def.y + range(rng, -24, 24),
  }));
  const pods = PODS.map((pod) => ({ ...pod, taken: false }));
  return {
    seed,
    stars,
    nebulae,
    sites,
    pods,
    station: { ...STATION },
    gate: { ...GATE, open: false },
    width: WORLD.width,
    height: WORLD.height,
  };
}

/** How many sites have been charted. */
export function chartedCount(world) {
  return world.sites.filter((site) => site.scanned).length;
}

/** The nearest uncharted site to (x, y), or null when all are charted. */
export function nearestUncharted(world, x, y) {
  let best = null;
  let bestDist = Infinity;
  for (const site of world.sites) {
    if (site.scanned) continue;
    const d = Math.hypot(site.x - x, site.y - y);
    if (d < bestDist) {
      bestDist = d;
      best = site;
    }
  }
  return best;
}

/** The site whose scan ring the ship is inside, or null. */
export function siteInScanRange(world, x, y) {
  for (const site of world.sites) {
    if (site.scanned) continue;
    const d = Math.hypot(site.x - x, site.y - y);
    if (d <= site.radius + 170) return site;
  }
  return null;
}

/** True when the ship is close enough to Haven Relay to refuel. */
export function nearStation(world, x, y) {
  return Math.hypot(world.station.x - x, world.station.y - y) <= 130;
}

/** An untaken pod the ship overlaps, or null. */
export function podAt(world, x, y) {
  for (const pod of world.pods) {
    if (pod.taken) continue;
    if (Math.hypot(pod.x - x, pod.y - y) <= 34) return pod;
  }
  return null;
}

/** The gate end the ship is flying into, or null when the gate is closed. */
export function gateAt(world, x, y) {
  if (!world.gate.open) return null;
  if (Math.hypot(world.gate.a.x - x, world.gate.a.y - y) <= GATE.radius) return 'a';
  if (Math.hypot(world.gate.b.x - x, world.gate.b.y - y) <= GATE.radius) return 'b';
  return null;
}

/** Keep a point inside the world, with a soft margin at the edges. */
export function clampToWorld(x, y) {
  return {
    x: clamp(x, 40, WORLD.width - 40),
    y: clamp(y, 40, WORLD.height - 40),
  };
}

export { SHOT_SEED };
