// Starlight Cartographer — keyboard and mouse.
// One job: turn raw browser events into one clean pilot intent per frame:
// a thrust direction, a scan request, a nav waypoint, and menu keys.

export const KEY = {
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  scan: ['KeyE', 'Space'],
  start: ['Enter'],
  restart: ['KeyR'],
  pause: ['Escape', 'KeyP'],
};

/** Fresh input state. `held` tracks keys currently down; `pressed` is a queue
 * of keys tapped since the last frame was consumed. */
export function createInput() {
  return {
    held: new Set(),
    pressed: [],
    waypoint: null, // {x, y} in world coordinates, or null
    mouse: { x: 0, y: 0 },
  };
}

/** Wire the browser events. `canvas` is the play surface; `toWorld` converts
 * a screen point to world coordinates (for click-to-navigate). */
export function bindInput(input, canvas, toWorld) {
  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    input.held.add(event.code);
    input.pressed.push(event.code);
    if (event.code === 'Space' || event.code.startsWith('Arrow')) event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    input.held.delete(event.code);
  });
  window.addEventListener('blur', () => {
    input.held.clear();
  });
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouse.x = event.clientX - rect.left;
    input.mouse.y = event.clientY - rect.top;
    input.waypoint = toWorld(input.mouse.x, input.mouse.y);
  });
}

/** Was `code` (or any code in `codes`) tapped since the last consume? */
export function wasPressed(input, codes) {
  return codes.some((code) => input.pressed.includes(code));
}

/** Clear the tapped-keys queue; call once per frame after reading it. */
export function consumePressed(input) {
  input.pressed.length = 0;
}

/** The thrust direction from held keys, as {x, y} in [-1, 1]. */
export function thrustFromKeys(input) {
  const held = input.held;
  let x = 0;
  let y = 0;
  if (KEY.left.some((c) => held.has(c))) x -= 1;
  if (KEY.right.some((c) => held.has(c))) x += 1;
  if (KEY.up.some((c) => held.has(c))) y -= 1;
  if (KEY.down.some((c) => held.has(c))) y += 1;
  return { x, y };
}

/** Is a scan key held down right now? */
export function scanHeld(input) {
  return KEY.scan.some((c) => input.held.has(c));
}

/**
 * Thrust toward the waypoint when the pilot is not steering by keys:
 * push along the line to it, and brake when close. Returns null when there
 * is no waypoint or the ship is already there.
 */
export function thrustTowardWaypoint(input, ship) {
  if (!input.waypoint) return null;
  const dx = input.waypoint.x - ship.x;
  const dy = input.waypoint.y - ship.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 24) {
    input.waypoint = null;
    return null;
  }
  const speed = Math.hypot(ship.vx, ship.vy);
  // Brake: if we are closing fast and the target is near, thrust backwards.
  const closing = (ship.vx * dx + ship.vy * dy) / Math.max(dist, 1);
  if (dist < 220 && closing > 90) {
    return { x: -ship.vx / Math.max(speed, 1), y: -ship.vy / Math.max(speed, 1) };
  }
  return { x: dx / dist, y: dy / dist };
}
