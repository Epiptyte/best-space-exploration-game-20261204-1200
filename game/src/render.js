// Starlight Cartographer — everything the eye sees.
// One job: draw the world, the ship, the HUD and the screens on one canvas.
// All art is drawn here in code; no image is ever loaded.

import { VIEW, WORLD, PALETTE, MISSION } from './config.js';
import { chartedCount } from './world.js';
import { shipSpeed } from './ship.js';
import { logEntries } from './log.js';

const FONT_TITLE = 'bold 64px "Trebuchet MS", "Segoe UI", sans-serif';
const FONT_END = 'bold 50px "Trebuchet MS", "Segoe UI", sans-serif';
const FONT_BIG = 'bold 30px "Trebuchet MS", "Segoe UI", sans-serif';
const FONT_HUD = 'bold 17px ui-monospace, "Cascadia Mono", Menlo, Consolas, monospace';
const FONT_HUD_SMALL = '14px ui-monospace, "Cascadia Mono", Menlo, Consolas, monospace';
const FONT_LOG = '15px ui-monospace, "Cascadia Mono", Menlo, Consolas, monospace';
const FONT_BODY = '17px "Trebuchet MS", "Segoe UI", sans-serif';

/** A tiny deterministic hash, so a site's surface marks never wobble. */
function hash2(a, b) {
  let h = (a * 374761393 + b * 668265263) ^ 0x5bf03635;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Where the camera sits so the ship stays centred, clamped to the map. */
export function cameraFor(ship) {
  const x = Math.max(0, Math.min(WORLD.width - VIEW.width, ship.x - VIEW.width / 2));
  const y = Math.max(0, Math.min(WORLD.height - VIEW.height, ship.y - VIEW.height / 2));
  return { x, y };
}

/** Draw one full frame for `state`. */
export function drawFrame(ctx, state, nowMs) {
  const cam = cameraFor(state.ship);
  state.camera = cam;
  drawSpace(ctx, state.world, cam, nowMs);
  drawGate(ctx, state.world, cam);
  if (!state.hidePods) drawPods(ctx, state.world, cam, nowMs);
  drawStation(ctx, state.world, cam, nowMs);
  for (const site of state.world.sites) drawSite(ctx, site, cam, nowMs);
  drawWaypoint(ctx, state, cam);
  drawShip(ctx, state.ship, cam);
  if (state.scan) drawScanRing(ctx, state, cam);
  drawHud(ctx, state);
  drawLogPanel(ctx, state);
  drawHint(ctx, state);
  if (state.screen === 'title') drawTitle(ctx, state, nowMs);
  if (state.screen === 'pause') drawPause(ctx);
  if (state.screen === 'won' || state.screen === 'lost') drawEnd(ctx, state, nowMs);
}

/** The deep-space backdrop: gradient, nebulae, twinkling stars. */
function drawSpace(ctx, world, cam, nowMs) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  g.addColorStop(0, PALETTE.spaceEdge);
  g.addColorStop(1, PALETTE.space);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  for (const neb of world.nebulae) {
    const sx = neb.x - cam.x;
    const sy = neb.y - cam.y;
    if (sx < -neb.r || sx > VIEW.width + neb.r || sy < -neb.r || sy > VIEW.height + neb.r) continue;
    const rg = ctx.createRadialGradient(sx, sy, 0, sx, sy, neb.r);
    rg.addColorStop(0, neb.colour + '2e');
    rg.addColorStop(1, neb.colour + '00');
    ctx.fillStyle = rg;
    ctx.fillRect(sx - neb.r, sy - neb.r, neb.r * 2, neb.r * 2);
  }
  for (const star of world.stars) {
    const sx = star.x - cam.x;
    const sy = star.y - cam.y;
    if (sx < 0 || sx > VIEW.width || sy < 0 || sy > VIEW.height) continue;
    const tw = 0.55 + 0.45 * Math.sin(nowMs / 700 + star.twinkle);
    ctx.globalAlpha = tw;
    ctx.fillStyle = star.warm ? '#ffe9c4' : '#dfe8ff';
    ctx.beginPath();
    ctx.arc(sx, sy, star.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** A planet or site: a shaded disc, surface marks, a name tag, a scan ring. */
function drawSite(ctx, site, cam, nowMs) {
  const sx = site.x - cam.x;
  const sy = site.y - cam.y;
  if (sx < -90 || sx > VIEW.width + 90 || sy < -90 || sy > VIEW.height + 90) return;
  const r = site.radius;
  // Soft glow, brighter for uncharted sites so the eye finds them.
  const glow = ctx.createRadialGradient(sx, sy, r * 0.4, sx, sy, r * 2.1);
  glow.addColorStop(0, site.colour + (site.scanned ? '22' : '44'));
  glow.addColorStop(1, site.colour + '00');
  ctx.fillStyle = glow;
  ctx.fillRect(sx - r * 2.1, sy - r * 2.1, r * 4.2, r * 4.2);
  // Body: lit from the top-left.
  const body = ctx.createRadialGradient(sx - r * 0.35, sy - r * 0.4, r * 0.1, sx, sy, r);
  body.addColorStop(0, site.colour);
  body.addColorStop(0.75, site.dark);
  body.addColorStop(1, '#0a0e1f');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.fill();
  // Surface marks: craters for rock worlds, bands for the gas giant.
  ctx.save();
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.clip();
  if (site.kind === 'gas') {
    for (let i = 0; i < 5; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.18)';
      ctx.fillRect(sx - r, sy - r + (i * 2 * r) / 5, r * 2, r / 5);
    }
  } else {
    for (let i = 0; i < 6; i += 1) {
      const cx = sx + (hash2(site.x, i) - 0.5) * r * 1.3;
      const cy = sy + (hash2(site.y, i + 9) - 0.5) * r * 1.3;
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath();
      ctx.arc(cx, cy, 2 + hash2(i, site.y) * r * 0.14, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // The anomaly shimmers.
  if (site.kind === 'anomaly' && !site.scanned) {
    ctx.strokeStyle = `rgba(255,122,217,${0.35 + 0.3 * Math.sin(nowMs / 300)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx, sy, r + 6 + 3 * Math.sin(nowMs / 300), 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
  // Uncharted sites wear a dashed ring: a place worth reaching.
  if (!site.scanned) {
    ctx.strokeStyle = 'rgba(232,236,255,0.55)';
    ctx.setLineDash([6, 6]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(sx, sy, r + 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  } else {
    ctx.strokeStyle = PALETTE.good;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx, sy, r + 6, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Name tag, skipped when it would be clipped at the screen's edge.
  if (sx > 80 && sx < VIEW.width - 80 && sy > 30 && sy < VIEW.height - 40) {
    ctx.font = FONT_HUD_SMALL;
    ctx.textAlign = 'center';
    ctx.fillStyle = site.scanned ? PALETTE.good : PALETTE.hud;
    const label = site.scanned ? `✓ ${site.name}` : `${site.name} — ${site.resource}`;
    ctx.fillText(label, sx, sy + r + 24);
  }
}

/** Haven Relay: a small ring station with a docking beacon. */
function drawStation(ctx, world, cam, nowMs) {
  const s = world.station;
  const sx = s.x - cam.x;
  const sy = s.y - cam.y;
  if (sx < -90 || sx > VIEW.width + 90 || sy < -90 || sy > VIEW.height + 90) return;
  ctx.strokeStyle = s.colour;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(sx, sy, s.radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,209,102,0.25)';
  ctx.beginPath();
  ctx.arc(sx, sy, s.radius - 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = s.colour;
  ctx.fillRect(sx - 3, sy - s.radius - 14, 6, 10);
  ctx.fillRect(sx - 3, sy + s.radius + 4, 6, 10);
  const pulse = 0.5 + 0.5 * Math.sin(nowMs / 400);
  ctx.globalAlpha = 0.4 + 0.5 * pulse;
  ctx.beginPath();
  ctx.arc(sx, sy, s.radius + 12 + pulse * 6, 0, Math.PI * 2);
  ctx.strokeStyle = s.colour;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.font = FONT_HUD_SMALL;
  ctx.textAlign = 'center';
  ctx.fillStyle = s.colour;
  ctx.fillText('HAVEN RELAY — REFUEL', sx, sy + s.radius + 30);
}

/** The Shimmer Gate, once Kethra Deep has woken it. */
function drawGate(ctx, world, cam) {
  if (!world.gate.open) return;
  for (const end of [world.gate.a, world.gate.b]) {
    const sx = end.x - cam.x;
    const sy = end.y - cam.y;
    if (sx < -80 || sx > VIEW.width + 80 || sy < -80 || sy > VIEW.height + 80) continue;
    const g = ctx.createRadialGradient(sx, sy, 2, sx, sy, world.gate.radius);
    g.addColorStop(0, 'rgba(255,122,217,0.85)');
    g.addColorStop(0.6, 'rgba(140,80,255,0.45)');
    g.addColorStop(1, 'rgba(140,80,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, sy, world.gate.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ff7ad9';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx, sy, world.gate.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.font = FONT_HUD_SMALL;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffb3e6';
    ctx.fillText('SHIMMER GATE', sx, sy + world.gate.radius + 20);
  }
}

/** Drifting supply pods: small amber canisters. */
function drawPods(ctx, world, cam, nowMs) {
  for (const pod of world.pods) {
    if (pod.taken) continue;
    const sx = pod.x - cam.x;
    const sy = pod.y - cam.y;
    if (sx < -40 || sx > VIEW.width + 40 || sy < -40 || sy > VIEW.height + 40) continue;
    const bob = Math.sin(nowMs / 500 + pod.x) * 3;
    ctx.fillStyle = '#ffb454';
    ctx.fillRect(sx - 8, sy - 5 + bob, 16, 10);
    ctx.fillStyle = '#7a4d12';
    ctx.fillRect(sx - 8, sy - 5 + bob, 4, 10);
    ctx.fillRect(sx + 4, sy - 5 + bob, 4, 10);
    if (sx > 70 && sx < VIEW.width - 70 && sy > 70 && sy < VIEW.height - 30) {
      ctx.font = FONT_HUD_SMALL;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd9a0';
      ctx.fillText('FUEL +25', sx, sy + 24 + bob);
    }
  }
}

/** The ship: a slim survey dart with a visible engine flame. */
function drawShip(ctx, ship, cam) {
  const sx = ship.x - cam.x;
  const sy = ship.y - cam.y;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(ship.angle);
  if (ship.flame > 0.05) {
    const len = 16 + ship.flame * 20;
    const fg = ctx.createLinearGradient(-10, 0, -10 - len, 0);
    fg.addColorStop(0, 'rgba(255,220,120,0.95)');
    fg.addColorStop(0.5, 'rgba(255,140,60,0.7)');
    fg.addColorStop(1, 'rgba(255,80,40,0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(-10, -5);
    ctx.lineTo(-10 - len, 0);
    ctx.lineTo(-10, 5);
    ctx.closePath();
    ctx.fill();
  }
  // Hull.
  ctx.fillStyle = '#eef2ff';
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.lineTo(-10, -9);
  ctx.lineTo(-6, 0);
  ctx.lineTo(-10, 9);
  ctx.closePath();
  ctx.fill();
  // Amber stripe and cockpit.
  ctx.fillStyle = '#ffb454';
  ctx.fillRect(-4, -2, 8, 4);
  ctx.fillStyle = '#7ee7ff';
  ctx.beginPath();
  ctx.arc(7, 0, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** The click-set waypoint: a small crosshair the ship is steering toward. */
function drawWaypoint(ctx, state, cam) {
  const wp = state.input.waypoint;
  if (!wp || state.screen !== 'play') return;
  const sx = wp.x - cam.x;
  const sy = wp.y - cam.y;
  ctx.strokeStyle = 'rgba(126,231,255,0.8)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(sx, sy, 10, 0, Math.PI * 2);
  ctx.moveTo(sx - 16, sy);
  ctx.lineTo(sx + 16, sy);
  ctx.moveTo(sx, sy - 16);
  ctx.lineTo(sx, sy + 16);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(126,231,255,0.25)';
  ctx.beginPath();
  ctx.moveTo(state.ship.x - cam.x, state.ship.y - cam.y);
  ctx.lineTo(sx, sy);
  ctx.stroke();
}

/** The scan progress ring around the ship while a scan runs. */
function drawScanRing(ctx, state, cam) {
  const { site, progress } = state.scan;
  const sx = site.x - cam.x;
  const sy = site.y - cam.y;
  ctx.strokeStyle = 'rgba(126,231,255,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(sx, sy, site.radius + 16, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = PALETTE.accent;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(sx, sy, site.radius + 16, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2);
  ctx.stroke();
  ctx.font = FONT_HUD;
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.accent;
  ctx.fillText(`SCANNING ${site.name.toUpperCase()}… ${Math.round(progress * 100)}%`, sx, sy - site.radius - 26);
}

/** The top bar: fuel, ore, data, clock, objective. Always on screen. */
function drawHud(ctx, state) {
  ctx.fillStyle = PALETTE.panel;
  ctx.fillRect(0, 0, VIEW.width, 56);
  ctx.strokeStyle = PALETTE.panelLine;
  ctx.beginPath();
  ctx.moveTo(0, 56.5);
  ctx.lineTo(VIEW.width, 56.5);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = FONT_HUD;
  ctx.fillStyle = PALETTE.hudDim;
  ctx.fillText('STARLIGHT', 16, 18);
  ctx.fillStyle = PALETTE.accent;
  ctx.fillText('CARTOGRAPHER', 16, 40);

  // Fuel gauge.
  const fx = 190;
  const fuelLow = state.fuel < 25;
  ctx.fillStyle = fuelLow ? PALETTE.fuelLow : PALETTE.fuel;
  ctx.font = FONT_HUD;
  ctx.fillText(`FUEL ${Math.floor(state.fuel)}`, fx, 28);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(fx + 92, 18, 150, 18);
  ctx.fillStyle = fuelLow ? PALETTE.fuelLow : PALETTE.fuel;
  ctx.fillRect(fx + 92, 18, 150 * Math.max(0, state.fuel / 100), 18);
  ctx.strokeStyle = PALETTE.panelLine;
  ctx.strokeRect(fx + 92, 18, 150, 18);

  // Resources.
  ctx.fillStyle = PALETTE.hud;
  ctx.fillText(`ORE ${state.ore}`, 480, 28);
  ctx.fillText(`DATA ${state.data}`, 580, 28);
  const found = chartedCount(state.world);
  ctx.fillStyle = found === state.world.sites.length ? PALETTE.good : PALETTE.hud;
  ctx.fillText(`CHARTED ${found}/${state.world.sites.length}`, 690, 28);

  // Clock.
  const t = Math.max(0, Math.ceil(state.timeLeft));
  const mm = String(Math.floor(t / 60)).padStart(2, '0');
  const ss = String(t % 60).padStart(2, '0');
  ctx.fillStyle = t <= 60 ? PALETTE.bad : PALETTE.hud;
  ctx.font = 'bold 22px ui-monospace, "Cascadia Mono", Menlo, Consolas, monospace';
  ctx.fillText(`TIME ${mm}:${ss}`, 900, 28);

  // Objective, right-aligned.
  ctx.textAlign = 'right';
  ctx.font = FONT_HUD_SMALL;
  ctx.fillStyle = PALETTE.hudDim;
  ctx.fillText(state.objective, VIEW.width - 16, 28);
  ctx.textBaseline = 'alphabetic';
}

/** Shorten `text` with an ellipsis until it fits `maxWidth` on this context. */
function fitText(ctx, text, maxWidth) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let short = text;
  while (short.length > 1 && ctx.measureText(short + '…').width > maxWidth) {
    short = short.slice(0, -1);
  }
  return short + '…';
}

/** The discovery log, bottom-left: what the pilot found, newest first. */
function drawLogPanel(ctx, state) {
  const entries = logEntries(state.log);
  const w = 420;
  const rowH = 24;
  const h = 34 + Math.max(entries.length, 1) * rowH;
  const x = 14;
  const y = VIEW.height - h - 14;
  ctx.fillStyle = PALETTE.panel;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = PALETTE.panelLine;
  ctx.strokeRect(x, y, w, h);
  ctx.font = FONT_HUD;
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.accent;
  ctx.fillText('▸ DISCOVERY LOG', x + 12, y + 22);
  ctx.font = FONT_LOG;
  entries.forEach((entry, i) => {
    const colour = entry.kind === 'find' ? PALETTE.good : entry.kind === 'warn' ? PALETTE.warn : entry.kind === 'bad' ? PALETTE.bad : PALETTE.hudDim;
    ctx.fillStyle = colour;
    ctx.fillText('•', x + 12, y + 46 + i * rowH);
    ctx.fillStyle = entry.kind === 'find' ? PALETTE.hud : PALETTE.hudDim;
    ctx.fillText(fitText(ctx, entry.text, w - 40), x + 28, y + 46 + i * rowH);
  });
  if (entries.length === 0) {
    ctx.fillStyle = PALETTE.hudDim;
    ctx.fillText('No discoveries yet — fly to a ringed world and scan it.', x + 12, y + 46);
  }
}

/** The one-line hint under the playfield: what to press right now. */
function drawHint(ctx, state) {
  if (state.screen !== 'play') return;
  ctx.font = FONT_HUD_SMALL;
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.hudDim;
  let text = 'WASD / arrows — thrust · click — set course · E — scan · Esc — pause';
  if (state.nearSite) text = `E — scan ${state.nearSite.name} (${state.nearSite.resource} ${state.nearSite.amount})`;
  else if (state.refuelling) text = 'Docked at Haven Relay — refuelling…';
  else if (state.fuel < 25) text = 'LOW FUEL — reach Haven Relay or a supply pod';
  ctx.fillText(text, VIEW.width / 2, VIEW.height - 18);
}

/** The title screen: fiction, goal, controls, launch prompt. */
function drawTitle(ctx, state, nowMs) {
  ctx.fillStyle = 'rgba(4, 7, 18, 0.62)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // A hero planet on the right, drawn from the world itself.
  const hero = state.world.sites[1];
  const hx = 1010;
  const hy = 250;
  const r = 120;
  const body = ctx.createRadialGradient(hx - 40, hy - 50, 10, hx, hy, r);
  body.addColorStop(0, hero.colour);
  body.addColorStop(0.8, hero.dark);
  body.addColorStop(1, '#0a0e1f');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(hx, hy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(232,236,255,0.4)';
  ctx.beginPath();
  ctx.arc(hx, hy, r + 8, 0, Math.PI * 2);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.accent;
  ctx.font = 'bold 20px ui-monospace, "Cascadia Mono", Menlo, Consolas, monospace';
  ctx.fillText('A SURVEY MISSION IN THE OUTER REACHES', 90, 150);
  ctx.fillStyle = PALETTE.hud;
  ctx.font = FONT_TITLE;
  ctx.fillText('STARLIGHT', 90, 225);
  ctx.fillText('CARTOGRAPHER', 90, 295);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = FONT_BODY;
  ctx.fillText('Eight uncharted worlds. One small ship. Five minutes of fuel and nerve.', 90, 340);
  ctx.fillText('Fly out, scan every world, and bring the chart home before the clock dies.', 90, 368);

  ctx.fillStyle = PALETTE.hud;
  ctx.font = FONT_HUD;
  ctx.fillText('HOW TO FLY', 90, 430);
  ctx.font = FONT_BODY;
  ctx.fillStyle = PALETTE.hudDim;
  const lines = [
    'WASD or arrow keys — thrust (the ship drifts, so plan your burns)',
    'Click the map — set a course and the autopilot steers there',
    'E or Space — scan a ringed world when you are close (costs fuel)',
    'Dock at Haven Relay to refuel · scoop amber pods for +25 fuel',
    'Chart Kethra Deep and the Shimmer Gate wakes — a shortcut across the map',
  ];
  lines.forEach((line, i) => ctx.fillText('•  ' + line, 90, 462 + i * 28));

  const blink = 0.55 + 0.45 * Math.sin(nowMs / 350);
  ctx.globalAlpha = blink;
  ctx.fillStyle = PALETTE.accent;
  ctx.font = FONT_BIG;
  ctx.fillText('PRESS ENTER OR CLICK TO LAUNCH', 90, 660);
  ctx.globalAlpha = 1;
  ctx.font = FONT_HUD_SMALL;
  ctx.fillStyle = PALETTE.hudDim;
  ctx.fillText('Fuel is a decision. The clock is a decision. Every world is worth reaching.', 90, 700);
}

/** The pause veil. */
function drawPause(ctx) {
  ctx.fillStyle = 'rgba(4, 7, 18, 0.66)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.hud;
  ctx.font = FONT_TITLE;
  ctx.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2 - 10);
  ctx.font = FONT_BODY;
  ctx.fillStyle = PALETTE.hudDim;
  ctx.fillText('Esc to resume · R to restart the mission', VIEW.width / 2, VIEW.height / 2 + 40);
}

/** The end screen: mission complete or mission over, with the flight's stats. */
function drawEnd(ctx, state, nowMs) {
  ctx.fillStyle = 'rgba(4, 7, 18, 0.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const won = state.screen === 'won';
  const cx = VIEW.width / 2;
  const panelW = 680;
  const panelH = 430;
  const px = cx - panelW / 2;
  const py = 170;
  ctx.fillStyle = PALETTE.panel;
  ctx.fillRect(px, py, panelW, panelH);
  ctx.strokeStyle = won ? PALETTE.good : PALETTE.bad;
  ctx.lineWidth = 2;
  ctx.strokeRect(px, py, panelW, panelH);
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? PALETTE.good : PALETTE.bad;
  ctx.font = FONT_END;
  ctx.fillText(won ? 'MISSION COMPLETE' : 'MISSION OVER', cx, py + 80);
  ctx.font = FONT_BODY;
  ctx.fillStyle = PALETTE.hudDim;
  ctx.fillText(won ? 'Every world charted. The atlas is yours.' : state.endReason, cx, py + 118);

  const found = chartedCount(state.world);
  const rows = [
    ['Worlds charted', `${found} / ${state.world.sites.length}`],
    ['Ore recovered', `${state.ore}`],
    ['Data recovered', `${state.data}`],
    ['Fuel remaining', `${Math.floor(state.fuel)}`],
    ['Time used', `${Math.floor(state.elapsed)}s of ${MISSION.seconds}s`],
    ['SCORE', `${state.score}`],
  ];
  ctx.font = FONT_HUD;
  rows.forEach((row, i) => {
    const y = py + 168 + i * 38;
    ctx.fillStyle = row[0] === 'SCORE' ? PALETTE.accent : PALETTE.hudDim;
    ctx.textAlign = 'left';
    ctx.fillText(row[0], px + 48, y);
    ctx.fillStyle = row[0] === 'SCORE' ? PALETTE.accent : PALETTE.hud;
    ctx.textAlign = 'right';
    ctx.fillText(row[1], px + panelW - 48, y);
  });
  const blink = 0.55 + 0.45 * Math.sin(nowMs / 350);
  ctx.globalAlpha = blink;
  ctx.fillStyle = PALETTE.accent;
  ctx.font = FONT_BIG;
  ctx.textAlign = 'center';
  ctx.fillText('PRESS R TO FLY AGAIN', cx, py + panelH - 24);
  ctx.globalAlpha = 1;
}
