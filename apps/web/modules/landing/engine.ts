/**
 * Zero-dependency isometric voxel renderer (Canvas 2D).
 *
 * World axes: x → screen down-right, y → screen down-left, z → up.
 * The static world is pre-rendered once into horizontal chunk canvases;
 * per-frame work is just drawImage of visible chunks plus a handful of
 * live-animated voxels drawn on top.
 */

export type Voxel = { x: number; y: number; z: number; c: ColorName };

export type ColorName =
  | "red"
  | "blue"
  | "green"
  | "yellow"
  | "orange"
  | "gray"
  | "charcoal"
  | "dark"
  | "white"
  | "gold";

type Shades = { top: string; left: string; right: string };

export const PALETTE: Record<ColorName, Shades> = {
  red: { top: "#f25438", left: "#cf3a22", right: "#992a18" },
  blue: { top: "#3d7bf0", left: "#2e5fc4", right: "#214489" },
  green: { top: "#3fb454", left: "#2f9141", right: "#22672f" },
  yellow: { top: "#f7c92e", left: "#d9a821", right: "#a37c17" },
  orange: { top: "#f7a23a", left: "#dd8523", right: "#a86316" },
  gray: { top: "#9b9ea6", left: "#7d8088", right: "#5c5f66" },
  charcoal: { top: "#41444b", left: "#33363c", right: "#25272c" },
  dark: { top: "#2b2d33", left: "#202227", right: "#16171b" },
  white: { top: "#e8e9ec", left: "#c5c7cd", right: "#999ca4" },
  gold: { top: "#e9b83c", left: "#c2952c", right: "#8e6c1e" },
};

/** Cell size: top face is 2U wide × U tall; cube body is U tall. */
export const U = 12;

export function project(x: number, y: number, z: number): { sx: number; sy: number } {
  return { sx: (x - y) * U, sy: ((x + y) * U) / 2 - z * U };
}

export function depthOf(v: { x: number; y: number; z: number }): number {
  return (v.x + v.y) * 4096 + v.z;
}

export function drawCube(ctx: CanvasRenderingContext2D, sx: number, sy: number, c: ColorName): void {
  const s = PALETTE[c];
  const H = U / 2;
  // top face
  ctx.fillStyle = s.top;
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(sx + U, sy + H);
  ctx.lineTo(sx, sy + U);
  ctx.lineTo(sx - U, sy + H);
  ctx.closePath();
  ctx.fill();
  // left face
  ctx.fillStyle = s.left;
  ctx.beginPath();
  ctx.moveTo(sx - U, sy + H);
  ctx.lineTo(sx, sy + U);
  ctx.lineTo(sx, sy + U + U);
  ctx.lineTo(sx - U, sy + H + U);
  ctx.closePath();
  ctx.fill();
  // right face
  ctx.fillStyle = s.right;
  ctx.beginPath();
  ctx.moveTo(sx, sy + U);
  ctx.lineTo(sx + U, sy + H);
  ctx.lineTo(sx + U, sy + H + U);
  ctx.lineTo(sx, sy + U + U);
  ctx.closePath();
  ctx.fill();
}

export function drawVoxels(ctx: CanvasRenderingContext2D, voxels: Voxel[], ox = 0, oy = 0): void {
  const sorted = [...voxels].sort((a, b) => depthOf(a) - depthOf(b));
  for (const v of sorted) {
    const { sx, sy } = project(v.x, v.y, v.z);
    drawCube(ctx, sx + ox, sy + oy, v.c);
  }
}

const CHUNK_W = 1024;

export class PrerenderedWorld {
  private chunks = new Map<number, HTMLCanvasElement | null>();
  private sorted: Voxel[];
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;

  constructor(voxels: Voxel[], private dpr: number) {
    this.sorted = [...voxels].sort((a, b) => depthOf(a) - depthOf(b));
    let minX = Infinity,
      maxX = -Infinity,
      minY = Infinity,
      maxY = -Infinity;
    for (const v of this.sorted) {
      const { sx, sy } = project(v.x, v.y, v.z);
      if (sx - U < minX) minX = sx - U;
      if (sx + U > maxX) maxX = sx + U;
      if (sy < minY) minY = sy;
      if (sy + 2 * U > maxY) maxY = sy + 2 * U;
    }
    this.minX = minX;
    this.maxX = maxX;
    this.minY = minY - 2;
    this.maxY = maxY + 2;
  }

  private chunk(i: number): HTMLCanvasElement | null {
    if (this.chunks.has(i)) return this.chunks.get(i) ?? null;
    const x0 = i * CHUNK_W;
    const h = this.maxY - this.minY;
    const canvas = document.createElement("canvas");
    canvas.width = CHUNK_W * this.dpr;
    canvas.height = h * this.dpr;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.scale(this.dpr, this.dpr);
    ctx.translate(-x0, -this.minY);
    let drew = false;
    for (const v of this.sorted) {
      const { sx, sy } = project(v.x, v.y, v.z);
      if (sx + U < x0 - 2 || sx - U > x0 + CHUNK_W + 2) continue;
      drawCube(ctx, sx, sy, v.c);
      drew = true;
    }
    const result = drew ? canvas : null;
    this.chunks.set(i, result);
    return result;
  }

  /** Draw world translated so that world-screen-point (camX, camY) lands at (vw/2, vh/2). */
  draw(ctx: CanvasRenderingContext2D, camX: number, camY: number, vw: number, vh: number): void {
    const ox = vw / 2 - camX;
    const oy = vh / 2 - camY;
    const first = Math.floor((camX - vw / 2) / CHUNK_W);
    const last = Math.floor((camX + vw / 2) / CHUNK_W);
    for (let i = first; i <= last; i++) {
      const c = this.chunk(i);
      if (!c) continue;
      ctx.drawImage(c, 0, 0, c.width, c.height, i * CHUNK_W + ox, this.minY + oy, CHUNK_W, this.maxY - this.minY);
    }
  }
}
