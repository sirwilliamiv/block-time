/**
 * Builds the Block Time world: the brand monument, then THE CALENDAR —
 * a giant isometric booking board surrounded by the toy world. Sockets and
 * landed blocks are drawn by the board layer in the component; this file
 * provides static scenery, board geometry and the live-animated decor.
 */
import { FONT_HEIGHT, rasterize } from "./bitfont";
import type { ColorName, Voxel } from "./engine";
import { U, drawCube, project } from "./engine";

const ACCENTS: ColorName[] = ["red", "blue", "yellow", "green"];
const START_X = -40;
const END_X = 150;

/** Booking board geometry, in world tiles */
export const BOARD = {
  x: 70,
  y: -8,
  days: 7,
  dayPitch: 5,
  rowPitch: 3,
  slotW: 4,
  slotD: 2,
};

export function socketOrigin(dayIdx: number, rowIdx: number): { x: number; y: number } {
  return { x: BOARD.x + dayIdx * BOARD.dayPitch, y: BOARD.y + rowIdx * BOARD.rowPitch };
}

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function box(out: Voxel[], x0: number, y0: number, z0: number, w: number, d: number, h: number, c: ColorName) {
  for (let x = x0; x < x0 + w; x++)
    for (let y = y0; y < y0 + d; y++) for (let z = z0; z < z0 + h; z++) out.push({ x, y, z, c });
}

/**
 * Standing text: columns run along +x, rows along z (top row highest).
 * When an array of colors is given, each LETTER gets one solid color.
 * `scale` renders each font cell as an n×n block of cubes.
 */
function standingText(
  out: Voxel[],
  text: string,
  x: number,
  y: number,
  z: number,
  c: ColorName | ColorName[],
  scale = 1
) {
  let cursor = 0;
  let letter = 0;
  for (const ch of text.toUpperCase()) {
    const { cells, width } = rasterize(ch);
    const color = Array.isArray(c) ? c[letter % c.length] : c;
    for (const cell of cells) {
      box(
        out,
        x + (cursor + cell.col) * scale,
        y,
        z + (FONT_HEIGHT - 1 - cell.row) * scale,
        scale,
        1,
        scale,
        color
      );
    }
    cursor += width + 1;
    if (ch !== " ") letter++;
  }
}

function house(out: Voxel[], x: number, y: number, roof: ColorName, rnd: () => number) {
  const w = 5 + Math.floor(rnd() * 2);
  const d = 4;
  const h = 3;
  box(out, x, y, 0, w, d, h, "white");
  out.push({ x: x + 1, y, z: 0, c: "dark" });
  out.push({ x: x + 1, y, z: 1, c: "dark" });
  out.push({ x: x + 3, y, z: 1, c: "blue" });
  for (let i = 0; i <= Math.ceil(w / 2); i++) {
    box(out, x + i - 1, y + Math.min(i, Math.floor(d / 2)) - 1, h + i, w - 2 * i + 2, Math.max(1, d - 2 * Math.min(i, 1) + 2 - i), 1, roof);
    if (w - 2 * i + 2 <= 1) break;
  }
}

function palm(out: Voxel[], x: number, y: number) {
  box(out, x, y, 0, 1, 1, 6, "charcoal");
  const z = 6;
  box(out, x - 2, y, z, 5, 1, 1, "green");
  box(out, x, y - 2, z, 1, 5, 1, "green");
  out.push({ x, y, z: z + 1, c: "green" });
  out.push({ x: x - 2, y, z: z - 1, c: "green" });
  out.push({ x: x + 2, y, z: z - 1, c: "green" });
  out.push({ x, y: y - 2, z: z - 1, c: "green" });
  out.push({ x, y: y + 2, z: z - 1, c: "green" });
}

function tower(out: Voxel[], x: number, y: number): { x: number; y: number; z: number } {
  box(out, x, y, 0, 6, 6, 20, "charcoal");
  box(out, x + 1, y + 1, 20, 4, 4, 1, "gray");
  box(out, x + 2, y + 2, 21, 2, 2, 2, "red");
  for (let fx = 0; fx < 5; fx++)
    for (let fz = 0; fz < 5; fz++) {
      const edge = fx === 0 || fx === 4 || fz === 0 || fz === 4;
      out.push({ x: x + 0.5 + fx, y: y + 5.4, z: 13 + fz, c: edge ? "dark" : "white" });
    }
  return { x: x + 2.5, y: y + 5.7, z: 15 };
}

function mountain(out: Voxel[], x: number, y: number, size: number, c: ColorName, cap?: ColorName) {
  for (let i = 0; i < size; i++) {
    const w = size * 2 - i * 2;
    if (w <= 0) break;
    box(out, x + i, y + i, i, w, w, 1, cap && i >= size - 2 ? cap : c);
  }
}

function sun(out: Voxel[], x: number, y: number, zc: number, r: number, c: ColorName) {
  for (let dx = -r; dx <= r; dx++)
    for (let dz = -r; dz <= r; dz++) {
      if (dx * dx + dz * dz <= r * r) out.push({ x: x + dx, y, z: zc + dz, c });
    }
}

function moon(out: Voxel[], x: number, y: number, zc: number) {
  const r = 5;
  for (let dx = -r; dx <= r; dx++)
    for (let dz = -r; dz <= r; dz++) {
      const inOuter = dx * dx + dz * dz <= r * r;
      const inInner = (dx - 2.4) * (dx - 2.4) + dz * dz <= (r - 1.4) * (r - 1.4);
      if (inOuter && !inInner) out.push({ x: x + dx, y, z: zc + dz, c: "yellow" });
    }
}

function lighthouse(out: Voxel[], x: number, y: number) {
  for (let z = 0; z < 12; z++) box(out, x, y, z, 3, 3, 1, z % 4 < 2 ? "red" : "white");
  box(out, x, y, 12, 3, 3, 1, "dark");
  box(out, x + 1, y + 1, 13, 1, 1, 2, "yellow");
  box(out, x, y, 15, 3, 3, 1, "dark");
}

function ship(out: Voxel[], x: number, y: number) {
  box(out, x, y, 0, 12, 4, 2, "blue");
  box(out, x + 1, y + 1, 2, 10, 2, 1, "white");
  box(out, x + 5, y + 2, 3, 1, 1, 7, "charcoal");
  for (let i = 0; i < 5; i++) box(out, x + 6, y + 2, 4 + i, Math.max(1, 5 - i), 1, 1, "white");
  out.push({ x: x + 5, y: y + 2, z: 10, c: "red" });
}

function hourglassMonument(out: Voxel[], x: number, y: number) {
  box(out, x - 1, y - 1, 0, 9, 9, 2, "gray");
  for (let i = 0; i < 4; i++) box(out, x + i, y + i, 2 + i, 7 - 2 * i, 7 - 2 * i, 1, "gold");
  for (let i = 0; i < 4; i++) box(out, x + 3 - i, y + 3 - i, 6 + i, 1 + 2 * i, 1 + 2 * i, 1, "gold");
  box(out, x - 1, y - 1, 10, 9, 9, 1, "charcoal");
}

function train(out: Voxel[], x: number, y: number) {
  for (let i = -6; i < 40; i++) {
    out.push({ x: x + i, y, z: 0, c: "dark" });
    out.push({ x: x + i, y: y + 3, z: 0, c: "dark" });
    if (i % 3 === 0) box(out, x + i, y, 0, 1, 4, 1, "charcoal");
  }
  box(out, x, y + 1, 1, 6, 2, 3, "red");
  box(out, x + 4, y + 1, 4, 2, 2, 1, "charcoal");
  box(out, x, y + 1, 4, 2, 2, 2, "dark");
  const cargo: ColorName[] = ["blue", "yellow", "green"];
  for (let i = 0; i < 3; i++) {
    const cx = x + 8 + i * 8;
    box(out, cx, y + 1, 1, 6, 2, 2, "charcoal");
    box(out, cx + 1, y + 1, 3, 2, 2, 1, cargo[i]);
    box(out, cx + 4, y + 1, 3, 1, 2, 1, cargo[(i + 1) % 3]);
  }
}

function ufo(out: Voxel[], x: number, y: number, z: number) {
  box(out, x - 3, y - 3, z, 7, 7, 1, "gray");
  box(out, x - 1, y - 1, z + 1, 3, 3, 1, "white");
  out.push({ x, y, z: z + 2, c: "green" });
  out.push({ x: x - 3, y, z: z - 1, c: "yellow" });
  out.push({ x: x + 3, y, z: z - 1, c: "yellow" });
  out.push({ x, y: y - 3, z: z - 1, c: "yellow" });
  out.push({ x, y: y + 3, z: z - 1, c: "yellow" });
}

function groundPatches(out: Voxel[], rnd: () => number) {
  const boardMaxX = BOARD.x + BOARD.days * BOARD.dayPitch + 2;
  const boardMaxY = BOARD.y + 20 * BOARD.rowPitch;
  const clear = (x: number, y: number) =>
    // board surface and the beach strip stay clean
    (x >= BOARD.x - 4 && x <= boardMaxX && y >= BOARD.y - 4 && y <= boardMaxY) ||
    (y >= BOARD.y + 48 && x >= BOARD.x - 44);
  for (let x = START_X; x < END_X; x += 2) {
    if (rnd() < 0.045) {
      const y = Math.floor((rnd() - 0.5) * 56);
      if (clear(x, y)) continue;
      const w = 1 + Math.floor(rnd() * 3);
      box(out, x, y, -1, w, w, 1, rnd() < 0.82 ? "dark" : "charcoal");
    }
    if (rnd() < 0.012) {
      const y = Math.floor((rnd() - 0.5) * 60);
      if (clear(x, y)) continue;
      out.push({ x, y, z: -1, c: ACCENTS[Math.floor(rnd() * 4)] });
    }
  }
}

/* ---------------- Billy's districts ---------------- */

/** Desk with a giant monitor, keyboard and a PC tower (LED blinks live). */
function computerDesk(out: Voxel[], x: number, y: number): { x: number; y: number; z: number } {
  // desk top + legs
  box(out, x, y, 2, 9, 4, 1, "gray");
  box(out, x, y, 0, 1, 1, 2, "dark");
  box(out, x + 8, y, 0, 1, 1, 2, "dark");
  box(out, x, y + 3, 0, 1, 1, 2, "dark");
  box(out, x + 8, y + 3, 0, 1, 1, 2, "dark");
  // monitor: frame + glowing screen on the camera face
  box(out, x + 1, y + 1, 3, 7, 1, 5, "dark");
  for (let sx = 0; sx < 5; sx++)
    for (let sz = 0; sz < 3; sz++) {
      out.push({ x: x + 2 + sx, y: y + 1.6, z: 4 + sz, c: (sx + sz) % 3 === 0 ? "blue" : "white" });
    }
  // keyboard
  box(out, x + 2, y + 3, 3, 5, 1, 1, "charcoal");
  // PC tower with LED
  box(out, x + 10, y + 1, 0, 2, 2, 5, "dark");
  return { x: x + 11, y: y + 2.6, z: 4 }; // LED position
}

/** Drum kit: kick, toms, snare, hi-hat + crash in gold. */
function drumKit(out: Voxel[], x: number, y: number) {
  // kick drum, white face toward camera
  box(out, x + 2, y, 0, 3, 3, 3, "red");
  out.push({ x: x + 3, y: y + 2.6, z: 1, c: "white" });
  // toms on top
  box(out, x + 2, y, 3, 1, 2, 1, "blue");
  box(out, x + 4, y, 3, 1, 2, 1, "blue");
  // snare on a stand
  box(out, x, y + 2, 0, 1, 1, 2, "dark");
  box(out, x - 1, y + 1.5, 2, 2, 2, 1, "white");
  // hi-hat
  box(out, x + 6, y + 2, 0, 1, 1, 3, "dark");
  box(out, x + 5.5, y + 1.5, 3, 2, 2, 1, "gold");
  // crash cymbal
  box(out, x + 7, y - 1, 0, 1, 1, 4, "dark");
  box(out, x + 6, y - 2, 4, 3, 3, 1, "gold");
  // stool
  box(out, x + 2, y + 4, 0, 2, 2, 2, "charcoal");
}

/** Speaker stack; EQ bars dance above it in the live layer. */
function speakerStack(out: Voxel[], x: number, y: number): { x: number; y: number; z: number } {
  box(out, x, y, 0, 4, 3, 8, "dark");
  for (let z = 1; z < 7; z += 2) {
    out.push({ x: x + 1, y: y + 2.6, z, c: "charcoal" });
    out.push({ x: x + 2, y: y + 2.6, z, c: "charcoal" });
  }
  return { x: x + 2, y: y + 1.5, z: 9 };
}

/** Downtown tower with lit windows on the camera face. */
function cityTower(
  out: Voxel[],
  x: number,
  y: number,
  w: number,
  h: number,
  rnd: () => number,
  beacon?: boolean
): { x: number; y: number; z: number } | null {
  box(out, x, y, 0, w, 4, h, "dark");
  box(out, x - 1, y - 1, h, w + 2, 6, 1, "charcoal");
  for (let wx = 1; wx < w - 1; wx += 2) {
    for (let wz = 2; wz < h - 1; wz += 3) {
      out.push({ x: x + wx, y: y + 3.6, z: wz, c: rnd() < 0.55 ? "yellow" : "charcoal" });
    }
  }
  if (beacon) {
    box(out, x + Math.floor(w / 2), y + 1, h + 1, 1, 1, 3, "charcoal");
    return { x: x + Math.floor(w / 2) + 0.5, y: y + 1.5, z: h + 4 };
  }
  return null;
}

/** A jagged gray range with snow caps. */
function mountainRange(out: Voxel[], x: number, y: number) {
  mountain(out, x, y, 8, "gray", "white");
  mountain(out, x + 12, y - 3, 11, "gray", "white");
  mountain(out, x + 28, y + 1, 7, "gray", "white");
  mountain(out, x + 38, y - 2, 9, "gray", "white");
}

/** Florida: ocean, foam line, sand, umbrella, towel and a surfboard. */
function beach(out: Voxel[], x0: number, x1: number, sandY: number) {
  for (let x = x0; x < x1; x++) {
    for (let y = sandY; y < sandY + 4; y++) out.push({ x, y, z: -1, c: "gold" });
    if (x % 2 === 0) out.push({ x, y: sandY + 4, z: -1, c: "white" });
    for (let y = sandY + 5; y < sandY + 16; y++) out.push({ x, y, z: -1.4, c: "blue" });
  }
  // umbrella
  const ux = x0 + Math.floor((x1 - x0) * 0.42);
  box(out, ux, sandY + 1, 0, 1, 1, 5, "dark");
  for (let i = 0; i < 3; i++)
    box(out, ux - 2 + i, sandY - 1 + i, 5 + (i === 1 ? 1 : 0), 5 - 2 * i, 5 - 2 * i, 1, i % 2 ? "white" : "red");
  // towel + surfboard
  box(out, ux + 5, sandY + 1, -1, 2, 3, 1, "red");
  box(out, ux - 8, sandY + 1, 0, 1, 4, 1, "white");
  out.push({ x: ux - 8, y: sandY + 2, z: 1, c: "red" });
}

export type Dynamics = {
  clockPivot: { x: number; y: number; z: number };
  sunCenter: { x: number; y: number; z: number };
  beaconTop: { x: number; y: number; z: number };
  ufoBase: { x: number; y: number; z: number };
  pcLed: { x: number; y: number; z: number };
  eqTop: { x: number; y: number; z: number };
  cityBeacon: { x: number; y: number; z: number };
  ocean: { x0: number; x1: number; y0: number; y1: number };
};

type World = {
  voxels: Voxel[];
  waypoints: { x: number; y: number }[];
  dynamics: Dynamics;
};

export function buildWorld(): World {
  const v: Voxel[] = [];
  const rnd = rng(20260611);

  groundPatches(v, rnd);

  // ---- start: brand monument (double scale — it's the product name) ----
  standingText(v, "BLOCK", START_X - 6, 0, 13, ["red", "blue", "yellow", "green", "red"], 2);
  standingText(v, "TIME", START_X + 2, 0, 1, "white", 2);
  const pcLed = computerDesk(v, START_X + 12, 14);
  drumKit(v, START_X + 30, 16);
  const eqTop = speakerStack(v, START_X + 42, 13);
  hourglassMonument(v, START_X + 52, -10);

  // ---- mid-journey: neighborhood, skyline + mountains behind ----
  house(v, START_X + 58, 18, "red", rnd);
  house(v, START_X + 68, 24, "blue", rnd);
  palm(v, START_X + 54, 24);
  palm(v, START_X + 76, 22);
  mountainRange(v, 16, -46);
  cityTower(v, 16, -30, 5, 14, rnd);
  cityTower(v, 24, -33, 6, 21, rnd);
  cityTower(v, 33, -28, 5, 12, rnd);
  const cityBeacon = cityTower(v, 41, -32, 7, 25, rnd, true) ?? { x: 44, y: -31, z: 28 };
  cityTower(v, 51, -29, 5, 17, rnd);

  // ---- the calendar board backdrop ----
  standingText(v, "PICK A", BOARD.x + 2, BOARD.y - 8, 10, "white");
  standingText(v, "BLOCK", BOARD.x + 8, BOARD.y - 8, 2, ["red", "blue", "yellow", "green", "red"]);
  // board plinth rim: left + top edges (rows grow downward dynamically)
  const boardW = BOARD.days * BOARD.dayPitch;
  box(v, BOARD.x - 2, BOARD.y - 2, -1, boardW + 3, 1, 1, "charcoal");
  box(v, BOARD.x - 2, BOARD.y - 1, -1, 1, 20 * BOARD.rowPitch, 1, "charcoal");

  // ---- decor around the board ----
  const clockPivot = tower(v, BOARD.x + boardW + 6, BOARD.y - 6);
  // the sun rises over the brand monument, in frame from the very start
  const sunCenter = { x: -26, y: -30, z: 20 };
  sun(v, sunCenter.x, sunCenter.y, sunCenter.z, 7, "orange");
  sun(v, sunCenter.x, sunCenter.y, sunCenter.z, 4, "yellow");
  moon(v, BOARD.x + boardW + 26, BOARD.y - 24, 26);
  train(v, BOARD.x - 34, BOARD.y - 26);
  mountain(v, BOARD.x + boardW + 12, BOARD.y + 16, 9, "green", "white");
  const ufoBase = { x: BOARD.x + boardW + 22, y: BOARD.y + 18, z: 24 };
  ufo(v, ufoBase.x, ufoBase.y, ufoBase.z);

  // ---- Florida: the beach out front (below the deepest board row) ----
  const sandY = BOARD.y + 50;
  beach(v, BOARD.x - 42, BOARD.x + boardW + 6, sandY);
  palm(v, BOARD.x - 34, sandY + 1);
  palm(v, BOARD.x - 12, sandY + 2);
  palm(v, BOARD.x + 18, sandY + 1);
  lighthouse(v, BOARD.x + boardW + 8, sandY + 7);
  const beaconTop = { x: BOARD.x + boardW + 9.5, y: sandY + 8.5, z: 14 };
  ship(v, BOARD.x + 30, sandY + 10);
  const ocean = { x0: BOARD.x - 42, x1: BOARD.x + boardW + 6, y0: sandY + 5, y1: sandY + 16 };

  // camera waypoints: monument → board top → board later rows
  const wp = (x: number, y: number) => {
    const p = project(x, y, 0);
    return { x: p.sx, y: p.sy - 4 * U };
  };
  const start = project(START_X + 20, 2, 0);
  const waypoints = [
    { x: start.sx, y: start.sy - 10 * U },
    wp(BOARD.x + 16, BOARD.y + 8),
    wp(BOARD.x + 20, BOARD.y + 30),
  ];

  return {
    voxels: v,
    waypoints,
    dynamics: { clockPivot, sunCenter, beaconTop, ufoBase, pcLed, eqTop, cityBeacon, ocean },
  };
}

/* ---------------- live layer ---------------- */

/** Draw per-frame animated decor. (ox, oy) translate world→viewport. */
export function drawDynamics(
  ctx: CanvasRenderingContext2D,
  d: Dynamics,
  t: number,
  ox: number,
  oy: number
): void {
  // sun glow
  {
    const p = project(d.sunCenter.x, d.sunCenter.y, d.sunCenter.z);
    const pulse = 1 + 0.06 * Math.sin(t / 900);
    const g = ctx.createRadialGradient(p.sx + ox, p.sy + oy, 10, p.sx + ox, p.sy + oy, 130 * pulse);
    g.addColorStop(0, "rgba(247,162,58,0.3)");
    g.addColorStop(1, "rgba(247,162,58,0)");
    ctx.fillStyle = g;
    ctx.fillRect(p.sx + ox - 140, p.sy + oy - 140, 280, 280);
  }
  // beacon glow
  {
    const p = project(d.beaconTop.x, d.beaconTop.y, d.beaconTop.z);
    const a = 0.18 + 0.14 * Math.sin(t / 600);
    const g = ctx.createRadialGradient(p.sx + ox, p.sy + oy, 2, p.sx + ox, p.sy + oy, 70);
    g.addColorStop(0, `rgba(247,201,46,${a.toFixed(3)})`);
    g.addColorStop(1, "rgba(247,201,46,0)");
    ctx.fillStyle = g;
    ctx.fillRect(p.sx + ox - 70, p.sy + oy - 70, 140, 140);
  }
  // clock hands: real local time
  {
    const now = new Date();
    const minA = (now.getMinutes() / 60) * Math.PI * 2 - Math.PI / 2;
    const hrA = (((now.getHours() % 12) + now.getMinutes() / 60) / 12) * Math.PI * 2 - Math.PI / 2;
    const hand = (angle: number, len: number) => {
      for (let i = 1; i <= len; i++) {
        const hx = d.clockPivot.x + Math.cos(angle) * i * 0.8;
        const hz = d.clockPivot.z - Math.sin(angle) * i * 0.8;
        const p = project(hx, d.clockPivot.y + 0.2, hz);
        ctx.fillStyle = "#16171b";
        ctx.fillRect(p.sx + ox - 2, p.sy + oy + U / 2, 5, 5);
      }
    };
    hand(hrA, 1.4);
    hand(minA, 2.2);
  }
  // UFO beam
  {
    const bob = Math.sin(t / 700) * 0.8;
    const p = project(d.ufoBase.x, d.ufoBase.y, d.ufoBase.z + 4 + bob);
    ctx.fillStyle = "rgba(63,180,84,0.10)";
    ctx.beginPath();
    ctx.moveTo(p.sx + ox, p.sy + oy + 30);
    ctx.lineTo(p.sx + ox - 30, p.sy + oy + 150);
    ctx.lineTo(p.sx + ox + 30, p.sy + oy + 150);
    ctx.closePath();
    ctx.fill();
  }
  // clouds, drifting the whole length of the journey
  const cloudSpots = [
    { x: -34, y: -26, z: 26, w: 6 },
    { x: 4, y: -32, z: 29, w: 7 },
    { x: 44, y: -24, z: 25, w: 5 },
    { x: 82, y: -30, z: 30, w: 8 },
    { x: 116, y: -26, z: 27, w: 5 },
    { x: 138, y: -32, z: 29, w: 6 },
  ];
  for (let i = 0; i < cloudSpots.length; i++) {
    const c = cloudSpots[i];
    const drift = ((t / 1600 + i * 17) % 70) - 12;
    for (let j = 0; j < c.w; j++) {
      const p = project(c.x + drift + j, c.y, c.z);
      drawCube(ctx, p.sx + ox, p.sy + oy, "white");
    }
    for (let j = 0; j < c.w - 3; j++) {
      const p3 = project(c.x + drift + 1 + j, c.y, c.z + 1);
      drawCube(ctx, p3.sx + ox, p3.sy + oy, "white");
    }
  }

  // helicopter: 22-second loop — approach, touch down on the downtown
  // tower's helipad, rotors wind down, then lift off and away
  {
    const pad = { x: d.cityBeacon.x - 3, y: d.cityBeacon.y - 0.5, z: d.cityBeacon.z - 2 };
    const T = ((t / 1000) % 22) / 22;
    let hx = pad.x;
    let hz = pad.z;
    let hy = pad.y;
    let rotor = 1;
    if (T < 0.24) {
      const p = T / 0.24;
      const e = 1 - Math.pow(1 - p, 2);
      hx = pad.x - 28 + 28 * e;
      hz = pad.z + 12 - 6 * e;
      hy = pad.y - 5 * (1 - e);
    } else if (T < 0.34) {
      const p = (T - 0.24) / 0.1;
      hz = pad.z + 6 * (1 - p);
    } else if (T < 0.6) {
      rotor = Math.max(0.08, 1 - (T - 0.34) / 0.1);
    } else if (T < 0.72) {
      const p = (T - 0.6) / 0.12;
      rotor = Math.min(1, 0.08 + p * 1.4);
      hz = pad.z + 7 * p * p;
    } else {
      const p = (T - 0.72) / 0.28;
      hx = pad.x + 50 * p;
      hz = pad.z + 7 + 11 * p;
      hy = pad.y - 5 * p;
    }
    drawCube(ctx, ...xyOf(hx - 1.1, hy, hz + 0.15, ox, oy), "charcoal"); // tail boom
    drawCube(ctx, ...xyOf(hx, hy, hz, ox, oy), "charcoal"); // body
    drawCube(ctx, ...xyOf(hx + 0.9, hy, hz, ox, oy), "white"); // cockpit
    const pb = project(hx, hy, hz);
    ctx.fillStyle = "#16171b";
    ctx.fillRect(pb.sx + ox - 13, pb.sy + oy + 26, 26, 3); // skids
    const pr = project(hx, hy, hz + 1.5);
    const ang = (t * (0.002 + 0.02 * rotor)) % Math.PI;
    ctx.save();
    ctx.translate(pr.sx + ox, pr.sy + oy + 7);
    ctx.rotate(ang);
    ctx.fillStyle = `rgba(232, 233, 236, ${(0.45 + rotor * 0.4).toFixed(2)})`;
    ctx.fillRect(-24, -1.5, 48, 3);
    if (rotor > 0.5) {
      ctx.rotate(Math.PI / 2);
      ctx.fillStyle = "rgba(232, 233, 236, 0.3)";
      ctx.fillRect(-24, -1.5, 48, 3);
    }
    ctx.restore();
  }

  // biplane: a proper side-view pixel sprite crossing the sky
  {
    const T = (t / 1000) % 34;
    if (T < 13) {
      const p = T / 13;
      const bx = -36 + p * 195;
      const by = -14;
      const bz = 27 + Math.sin(t / 480) * 0.8;
      const o = project(bx, by, bz);
      const px = o.sx + ox - 27;
      const py = o.sy + oy - 16 + Math.round(Math.sin(t / 480) * 2) * 2;
      const S = 3; // pixel size
      const draw = (col: number, row: number, w: number, h: number, color: string) => {
        ctx.fillStyle = color;
        ctx.fillRect(px + col * S, py + row * S, w * S, h * S);
      };
      const RED = "#f25438";
      const WHT = "#e8e9ec";
      const DRK = "#16171b";
      const GRY = "#8e9197";
      draw(3, 0, 9, 2, WHT); // top wing
      draw(0, 0, 2, 3, RED); // tail fin
      draw(4, 2, 1, 2, DRK); // left strut
      draw(10, 2, 1, 2, DRK); // right strut
      draw(0, 3, 2, 1, WHT); // tailplane
      draw(1, 3, 12, 3, RED); // fuselage
      draw(7, 2, 2, 1, DRK); // cockpit opening
      draw(8, 3, 1, 1, "#bfe3ff"); // windscreen
      draw(13, 3, 1, 3, GRY); // engine cowl
      draw(3, 6, 9, 2, WHT); // bottom wing
      draw(5, 8, 1, 2, DRK); // gear legs
      draw(9, 8, 1, 2, DRK);
      draw(4, 9, 2, 1, DRK); // wheels
      draw(8, 9, 2, 1, DRK);
      // spinning prop disc at the nose
      const spin = Math.abs(Math.sin(t / 26));
      ctx.fillStyle = "rgba(232, 233, 236, 0.75)";
      ctx.fillRect(px + 14 * S, py + 4 * S + S / 2 - (6 * S * spin) / 2, 2, 6 * S * spin + 2);
    }
  }
  // EQ over the speaker stack: stepped LED segments, updated in chunky ticks
  {
    const base = project(d.eqTop.x, d.eqTop.y, d.eqTop.z);
    const colors = ["#f25438", "#f7c92e", "#3fb454", "#3d7bf0", "#e8e9ec"];
    const tq = Math.floor(t / 90) * 90; // quantized time — no smooth glide
    for (let i = 0; i < 5; i++) {
      const v =
        Math.abs(Math.sin(tq / 130 + i * 1.7)) * 0.65 + Math.abs(Math.sin(tq / 310 + i)) * 0.35;
      const segs = 1 + Math.round(v * 5);
      for (let s = 0; s < segs; s++) {
        ctx.fillStyle = s === segs - 1 && segs > 4 ? "#e8e9ec" : colors[i];
        ctx.fillRect(base.sx + ox - 25 + i * 11, base.sy + oy - 9 - s * 7, 8, 5);
      }
    }
  }
  // blinking LEDs: PC + downtown beacon
  {
    const led = project(d.pcLed.x, d.pcLed.y, d.pcLed.z);
    ctx.fillStyle = Math.sin(t / 260) > 0 ? "#3fb454" : "#1d4a27";
    ctx.fillRect(led.sx + ox - 3, led.sy + oy + 4, 6, 6);
    const cb = project(d.cityBeacon.x, d.cityBeacon.y, d.cityBeacon.z);
    if (Math.sin(t / 480) > 0.2) {
      ctx.fillStyle = "#f25438";
      ctx.fillRect(cb.sx + ox - 4, cb.sy + oy - 4, 8, 8);
      const g = ctx.createRadialGradient(cb.sx + ox, cb.sy + oy, 2, cb.sx + ox, cb.sy + oy, 36);
      g.addColorStop(0, "rgba(242,84,56,0.35)");
      g.addColorStop(1, "rgba(242,84,56,0)");
      ctx.fillStyle = g;
      ctx.fillRect(cb.sx + ox - 36, cb.sy + oy - 36, 72, 72);
    }
  }
  // glints on the ocean
  {
    const o = d.ocean;
    for (let i = 0; i < 14; i++) {
      const seed = i * 977;
      const phase = (t / 900 + i * 0.7) % 1;
      if (phase > 0.5) continue;
      const wx = o.x0 + ((seed * 13) % (o.x1 - o.x0));
      const wy = o.y0 + ((seed * 7) % (o.y1 - o.y0));
      const p = project(wx, wy, -1);
      ctx.fillStyle = `rgba(232,233,236,${(0.5 - phase).toFixed(2)})`;
      ctx.fillRect(p.sx + ox, p.sy + oy + U / 2, 5, 3);
    }
  }
}

/* ---------------- weather ---------------- */

export type WeatherKind = "clear" | "storm" | "snow" | "aliens" | "zombies";

export const WEATHERS: { id: WeatherKind; label: string }[] = [
  { id: "clear", label: "Clear" },
  { id: "storm", label: "Storm" },
  { id: "snow", label: "Snow" },
  { id: "aliens", label: "UFO" },
  { id: "zombies", label: "Zombie" },
];

type Particle = { x: number; y: number; v: number; s: number };

type WeatherSfx = { thunder: () => void; groan: () => void; zap: () => void };

/**
 * Walk lanes for everything on foot. They run along the open foreground
 * strip — in front of every structure (houses end at y=28, the beach
 * starts at y=42, the board lives at x>=68) — so live-drawn walkers are
 * never falsely composited over world geometry behind them.
 */
const LANES = [30, 33.5, 37];
const LANE_X_MIN = -30;
const LANE_X_MAX = 62;

type Walker = {
  lane: number;
  x: number;
  dir: number;
  shirt: ColorName;
  state: "walk" | "lift" | "gone";
  z: number;
  respawnAt: number;
  saucer: number;
};

type Saucer = { x: number; y: number; z: number; v: number; target: number };

type Zombie = {
  lane: number;
  x: number;
  dir: number;
  state: "rising" | "walk";
  riseAt: number;
  nextLurch: number;
  lurchUntil: number;
  oneArm: boolean;
  tall: boolean;
};

/** Per-session weather effects layer, drawn over the world each frame. */
export class WeatherFX {
  private rain: Particle[] = [];
  private flakes: Particle[] = [];
  private nextBolt = 0;
  private boltAt = -1;
  private boltX = 0.5;
  private nextGroan = 0;
  private walkers: Walker[] = [];
  private saucers: Saucer[] = [];
  private zombies: Zombie[] = [];
  private spawnedAt = -1;

  constructor() {
    for (let i = 0; i < 130; i++) {
      this.rain.push({ x: Math.random(), y: Math.random(), v: 0.9 + Math.random() * 0.6, s: 8 + Math.random() * 6 });
    }
    for (let i = 0; i < 140; i++) {
      this.flakes.push({ x: Math.random(), y: Math.random(), v: 0.08 + Math.random() * 0.1, s: 3 + Math.random() * 2 });
    }
    const shirts: ColorName[] = ["red", "blue", "yellow", "green"];
    for (let i = 0; i < 7; i++) {
      this.walkers.push({
        lane: LANES[i % LANES.length],
        x: LANE_X_MIN + Math.random() * (LANE_X_MAX - LANE_X_MIN),
        dir: Math.random() < 0.5 ? 1 : -1,
        shirt: shirts[i % 4],
        state: "walk",
        z: 0,
        respawnAt: 0,
        saucer: -1,
      });
    }
    for (let i = 0; i < 3; i++) {
      this.saucers.push({
        x: LANE_X_MIN + i * 28,
        y: LANES[i % LANES.length],
        z: 22 + i * 2,
        v: 0.004 + Math.random() * 0.004,
        target: -1,
      });
    }
    for (let i = 0; i < 7; i++) {
      this.zombies.push({
        lane: LANES[i % LANES.length],
        x: LANE_X_MIN + 6 + Math.random() * (LANE_X_MAX - LANE_X_MIN - 12),
        dir: Math.random() < 0.5 ? 1 : -1,
        state: "rising",
        riseAt: 0,
        nextLurch: 0,
        lurchUntil: 0,
        oneArm: Math.random() < 0.4,
        tall: Math.random() < 0.3,
      });
    }
  }

  private drawPerson(ctx: CanvasRenderingContext2D, x: number, y: number, z: number, shirt: ColorName, ox: number, oy: number, bob = 0) {
    drawCube(ctx, ...xyOf(x, y, z + bob * 0.15, ox, oy), "dark");
    drawCube(ctx, ...xyOf(x, y, z + 1 + bob * 0.15, ox, oy), shirt);
    const head = project(x, y, z + 2 + bob * 0.15);
    ctx.fillStyle = "#f0c8a0";
    ctx.fillRect(head.sx + ox - 5, head.sy + oy + 4, 10, 10);
  }

  draw(
    ctx: CanvasRenderingContext2D,
    kind: WeatherKind,
    t: number,
    dt: number,
    ox: number,
    oy: number,
    vw: number,
    vh: number,
    sfx?: WeatherSfx | null
  ): void {
    if (this.spawnedAt < 0) {
      this.spawnedAt = t;
      for (const z of this.zombies) {
        z.riseAt = t + Math.random() * 2600;
        z.nextLurch = z.riseAt + 1400;
      }
    }
    if (kind === "storm") {
      ctx.fillStyle = "rgba(8, 10, 24, 0.32)";
      ctx.fillRect(0, 0, vw, vh);
      // rain as falling pixel bits, snapped to a chunky grid
      ctx.fillStyle = "rgba(140, 165, 215, 0.6)";
      for (const p of this.rain) {
        p.y += (p.v * dt) / 700;
        p.x -= (p.v * dt) / 9000;
        if (p.y > 1) {
          p.y -= 1.05;
          p.x = Math.random();
        }
        const x = Math.round((p.x * vw) / 3) * 3;
        const y = Math.round((p.y * vh) / 3) * 3;
        ctx.fillRect(x, y, 3, 9);
        ctx.fillRect(x, y - 6, 3, 3);
      }
      if (t > this.nextBolt) {
        this.nextBolt = t + 3500 + Math.random() * 5500;
        this.boltAt = t;
        this.boltX = 0.15 + Math.random() * 0.7;
        sfx?.thunder();
      }
      const since = t - this.boltAt;
      if (since < 360 && this.boltAt > 0) {
        const a = Math.max(0, 1 - since / 360);
        if (since < 130) {
          // blocky lightning: stacked pixel segments
          ctx.fillStyle = `rgba(240, 245, 255, ${(a * 0.95).toFixed(2)})`;
          let bx = Math.round((this.boltX * vw) / 6) * 6;
          let by = 0;
          while (by < vh * 0.7) {
            const seg = 24 + Math.floor(Math.random() * 4) * 12;
            ctx.fillRect(bx, by, 6, seg);
            by += seg;
            bx += (Math.random() < 0.5 ? -1 : 1) * 12;
          }
        }
        ctx.fillStyle = `rgba(225, 235, 255, ${(a * 0.16).toFixed(3)})`;
        ctx.fillRect(0, 0, vw, vh);
      }
    } else if (kind === "snow") {
      ctx.fillStyle = "rgba(205, 220, 250, 0.05)";
      ctx.fillRect(0, 0, vw, vh);
      // snow as chunky drifting bits
      ctx.fillStyle = "rgba(240, 244, 252, 0.9)";
      for (const p of this.flakes) {
        p.y += (p.v * dt) / 1000;
        if (p.y > 1) {
          p.y -= 1.02;
          p.x = Math.random();
        }
        const sway = Math.sin(t / 1100 + p.x * 20) * 14;
        const s = Math.round(p.s);
        const x = Math.round((p.x * vw + sway) / s) * s;
        const y = Math.round((p.y * vh) / s) * s;
        ctx.fillRect(x, y, s, s);
      }
    } else if (kind === "aliens") {
      // pedestrians out for a stroll (until they aren't)
      for (let i = 0; i < this.walkers.length; i++) {
        const w = this.walkers[i];
        if (w.state === "gone") {
          if (t > w.respawnAt) {
            w.state = "walk";
            w.z = 0;
            w.x = LANE_X_MIN + Math.random() * (LANE_X_MAX - LANE_X_MIN);
            w.lane = LANES[Math.floor(Math.random() * LANES.length)];
          } else {
            continue;
          }
        }
        if (w.state === "walk") {
          w.x += w.dir * dt * 0.0035;
          if (w.x < LANE_X_MIN || w.x > LANE_X_MAX) {
            w.dir *= -1;
            w.x = Math.max(LANE_X_MIN, Math.min(LANE_X_MAX, w.x));
          }
          const bob = Math.abs(Math.sin(t / 180 + i * 2));
          this.drawPerson(ctx, w.x, w.lane, 0, w.shirt, ox, oy, bob);
        } else if (w.state === "lift") {
          const s = this.saucers[w.saucer];
          w.z += dt * 0.009;
          const wobble = Math.sin(t / 110 + i) * 0.4;
          this.drawPerson(ctx, w.x + wobble, w.lane, w.z, w.shirt, ox, oy, 0);
          if (s && w.z >= s.z - 2) {
            w.state = "gone";
            w.respawnAt = t + 4000 + Math.random() * 5000;
            if (s.target === i) s.target = -1;
          }
        }
      }
      // saucers on patrol
      for (let i = 0; i < this.saucers.length; i++) {
        const s = this.saucers[i];
        const victim = s.target >= 0 ? this.walkers[s.target] : null;
        if (victim && victim.state === "lift") {
          // hover over the catch
          s.x += (victim.x - s.x) * Math.min(1, dt * 0.01);
        } else {
          s.target = -1;
          s.x += s.v * dt;
          if (s.x > LANE_X_MAX + 18) s.x = LANE_X_MIN - 18;
          // acquire a target strolling below
          for (let j = 0; j < this.walkers.length; j++) {
            const w = this.walkers[j];
            if (w.state === "walk" && Math.abs(w.x - s.x) < 2 && Math.abs(w.lane - s.y) < 6) {
              s.target = j;
              w.state = "lift";
              w.saucer = i;
              sfx?.zap();
              break;
            }
          }
        }
        const bobZ = s.z + Math.sin(t / 600 + i * 2) * 0.6;
        // tractor beam while abducting
        if (victim && victim.state === "lift") {
          const top = project(s.x, s.y, bobZ - 1);
          const ground = project(s.x, s.y, 0);
          const g = ctx.createLinearGradient(top.sx + ox, top.sy + oy, top.sx + ox, ground.sy + oy + U);
          g.addColorStop(0, "rgba(63, 180, 84, 0.4)");
          g.addColorStop(1, "rgba(63, 180, 84, 0.05)");
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.moveTo(top.sx + ox - 7, top.sy + oy + U);
          ctx.lineTo(top.sx + ox - 26, ground.sy + oy + U);
          ctx.lineTo(top.sx + ox + 26, ground.sy + oy + U);
          ctx.lineTo(top.sx + ox + 7, top.sy + oy + U);
          ctx.closePath();
          ctx.fill();
        }
        drawCube(ctx, ...xyOf(s.x - 1, s.y, bobZ, ox, oy), "gray");
        drawCube(ctx, ...xyOf(s.x + 1, s.y, bobZ, ox, oy), "gray");
        drawCube(ctx, ...xyOf(s.x, s.y, bobZ, ox, oy), "gray");
        drawCube(ctx, ...xyOf(s.x, s.y, bobZ + 1, ox, oy), "white");
        const light = project(s.x, s.y, bobZ);
        ctx.fillStyle = Math.sin(t / 120 + i) > 0 ? "#3fb454" : "#f7c92e";
        ctx.fillRect(light.sx + ox - 3, light.sy + oy + U * 1.6, 6, 5);
      }
    } else if (kind === "zombies") {
      ctx.fillStyle = "rgba(18, 36, 20, 0.18)";
      ctx.fillRect(0, 0, vw, vh);
      for (let i = 0; i < 3; i++) {
        const fx = ((t / (60 + i * 22) + i * 700) % (vw + 500)) - 250;
        const fy = vh * (0.55 + i * 0.13);
        const g = ctx.createRadialGradient(fx, fy, 10, fx, fy, 170);
        g.addColorStop(0, "rgba(70, 110, 75, 0.12)");
        g.addColorStop(1, "rgba(70, 110, 75, 0)");
        ctx.fillStyle = g;
        ctx.fillRect(fx - 170, fy - 170, 340, 340);
      }
      for (let i = 0; i < this.zombies.length; i++) {
        const z = this.zombies[i];
        let depth = 0; // how far still buried
        if (z.state === "rising") {
          if (t < z.riseAt) continue;
          const p = Math.min(1, (t - z.riseAt) / 1300);
          depth = (1 - p) * 2.4;
          if (p >= 1) z.state = "walk";
          // grave dirt mound
          drawCube(ctx, ...xyOf(z.x + 0.7, z.lane + 0.5, -0.8, ox, oy), "charcoal");
          drawCube(ctx, ...xyOf(z.x - 0.7, z.lane - 0.4, -0.9, ox, oy), "charcoal");
        } else {
          // stop-start lurching, not gliding
          if (t > z.nextLurch && t > z.lurchUntil) {
            z.lurchUntil = t + 480;
            z.nextLurch = t + 480 + 500 + Math.random() * 1100;
            if (Math.random() < 0.12) z.dir *= -1;
          }
          if (t < z.lurchUntil) {
            z.x += z.dir * dt * 0.0028;
            if (z.x < LANE_X_MIN || z.x > LANE_X_MAX) {
              z.dir *= -1;
              z.x = Math.max(LANE_X_MIN, Math.min(LANE_X_MAX, z.x));
            }
          }
        }
        const lurching = z.state === "walk" && t < z.lurchUntil;
        const sway = lurching ? Math.sin(t / 130 + i) * 0.3 : 0;
        const lift = lurching ? Math.abs(Math.sin(t / 160 + i)) * 0.3 : 0;
        const base = -depth;
        drawCube(ctx, ...xyOf(z.x, z.lane, base + lift * 0.4, ox, oy), "dark");
        drawCube(ctx, ...xyOf(z.x + sway * 0.3, z.lane, base + 1, ox, oy), "charcoal");
        if (z.tall) drawCube(ctx, ...xyOf(z.x + sway * 0.4, z.lane, base + 2, ox, oy), "charcoal");
        const headZ = base + (z.tall ? 3 : 2);
        drawCube(ctx, ...xyOf(z.x + sway * 0.5, z.lane, headZ, ox, oy), "green");
        // red eyes
        const head = project(z.x + sway * 0.5, z.lane, headZ);
        ctx.fillStyle = "#f25438";
        ctx.fillRect(head.sx + ox - 6, head.sy + oy + 7, 3, 3);
        ctx.fillRect(head.sx + ox + 3, head.sy + oy + 7, 3, 3);
        // arms out front (sometimes one fell off)
        drawCube(ctx, ...xyOf(z.x + 0.9, z.lane + 0.4, base + (z.tall ? 2 : 1) + lift * 0.3, ox, oy), "green");
        if (!z.oneArm) drawCube(ctx, ...xyOf(z.x + 0.9, z.lane - 0.4, base + (z.tall ? 2 : 1), ox, oy), "green");
      }
      if (t > this.nextGroan) {
        this.nextGroan = t + 5000 + Math.random() * 6000;
        sfx?.groan();
      }
    }
  }
}

function xyOf(x: number, y: number, z: number, ox: number, oy: number): [number, number] {
  const p = project(x, y, z);
  return [p.sx + ox, p.sy + oy];
}
