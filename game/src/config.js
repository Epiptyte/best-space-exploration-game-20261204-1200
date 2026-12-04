// Starlight Cartographer — tuning constants and the star map's fixed layout.
// One job: every number the rest of the game agrees on lives here.

export const VIEW = { width: 1280, height: 800 };

export const WORLD = { width: 3400, height: 2200 };

export const SHIP = {
  radius: 14,
  accel: 260, // pixels per second squared while thrusting
  maxSpeed: 220,
  drag: 0.35, // per second, gentle drift decay
  turn: 0, // the ship always points along its velocity; no turning stat
  fuelBurn: 2.4, // fuel per second of thrust
  scanCost: 3, // fuel spent when a scan completes
  scanSeconds: 2.0, // how long a scan takes while holding still in range
  scanRange: 170, // distance from a site's centre where scanning works
  startFuel: 100,
  maxFuel: 100,
};

export const MISSION = {
  seconds: 300, // 5 minutes on the clock
  refuelRate: 16, // fuel per second while docked at Haven Relay
  dockRange: 130, // distance from the station where refuelling works
  podFuel: 25, // fuel a drifting supply pod restores
  podRadius: 16,
};

export const SCORE = {
  perSite: 100,
  perOre: 2,
  perData: 3,
  fuelBonus: 1, // per fuel left at mission complete
  timeBonus: 2, // per second left at mission complete
};

// The survey targets. Each one is a place worth flying to: a name of its own,
// a resource it yields, and the line the discovery log prints when charted.
export const SITES = [
  { id: 'virelle', name: 'Virelle', kind: 'ice', x: 520, y: 430, radius: 34, resource: 'Ice', amount: 40, colour: '#9fd8ff', dark: '#3d7ea6', blurb: 'Glacier fields under a thin blue sky. Ice here is drinking water for three colonies.' },
  { id: 'solmaris', name: 'Solmaris', kind: 'ore', x: 1500, y: 380, radius: 38, resource: 'Ore', amount: 60, colour: '#e8a34c', dark: '#8a5a1d', blurb: 'Rust-red mesas, rich in ferrous ore. The survey drones hum when they fly low here.' },
  { id: 'thessa', name: 'Thessa', kind: 'data', x: 2620, y: 500, radius: 30, resource: 'Data', amount: 50, colour: '#b78cff', dark: '#5f3fa8', blurb: 'A dead relay spire still broadcasts its archive. Its logs name a route nobody has flown.' },
  { id: 'kethra', name: 'Kethra Deep', kind: 'anomaly', x: 2920, y: 1520, radius: 30, resource: 'Relic', amount: 80, colour: '#ff7ad9', dark: '#8a2f6d', blurb: 'Something below the crust bends starlight. Charting it wakes the Shimmer Gate.' },
  { id: 'ostra', name: 'Ostra Vale', kind: 'relic', x: 2100, y: 1860, radius: 32, resource: 'Relic', amount: 45, colour: '#e86a6a', dark: '#8a2f2f', blurb: 'Ruined arches in a crimson valley. The builders left no name, only a star chart.' },
  { id: 'novera', name: 'Novera', kind: 'gas', x: 1080, y: 1720, radius: 48, resource: 'Gas', amount: 55, colour: '#f2d06b', dark: '#8a6d1d', blurb: 'A banded gas giant. Skimming its upper clouds fills the tanks with volatiles.' },
  { id: 'ilyn', name: 'Ilyn', kind: 'ore', x: 420, y: 1520, radius: 30, resource: 'Ore', amount: 50, colour: '#7dd8a0', dark: '#2f7a4d', blurb: 'Green-veined rock, easy to crack and rich in nickel. A quiet, generous world.' },
  { id: 'peldrin', name: 'Peldrin', kind: 'ice', x: 1900, y: 1020, radius: 28, resource: 'Ice', amount: 35, colour: '#cfe8ff', dark: '#5a7a99', blurb: 'A snowball world with geysers that sing. The ice cores read like tree rings.' },
];

export const STATION = {
  name: 'Haven Relay',
  x: 1700,
  y: 1120,
  radius: 26,
  colour: '#ffd166',
};

// The Shimmer Gate only exists after Kethra Deep is charted. Flying into one
// end drops the ship out of the other, across the map.
export const GATE = {
  a: { x: 300, y: 210 },
  b: { x: 3080, y: 1980 },
  radius: 34,
};

// Drifting supply pods: small fuel caches a pilot can scoop up mid-route.
export const PODS = [
  { x: 980, y: 800 },
  { x: 2350, y: 900 },
  { x: 1500, y: 1600 },
  { x: 650, y: 1050 },
];

export const SHOT_SEED = 7;

export const PALETTE = {
  space: '#070b1a',
  spaceEdge: '#0d1430',
  hud: '#e8ecff',
  hudDim: '#9aa3c7',
  panel: 'rgba(10, 16, 38, 0.78)',
  panelLine: 'rgba(150, 170, 230, 0.35)',
  fuel: '#ffb454',
  fuelLow: '#ff5d5d',
  accent: '#7ee7ff',
  good: '#7dd8a0',
  warn: '#ffb454',
  bad: '#ff5d5d',
};
