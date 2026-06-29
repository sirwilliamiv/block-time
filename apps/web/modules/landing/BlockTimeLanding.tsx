"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { Chiptune } from "./audio";
import { rasterize } from "./bitfont";
import type { BookingConfig, GridCell, WeekGrid } from "./booking";
import {
  BLOCK_COLORS,
  addDays,
  bookedKey,
  browserTimeZone,
  buildGrid,
  cellColor,
  createBooking,
  fetchSlots,
  mondayOf,
  weekLabel,
} from "./booking";
import CityMode from "./CityMode";
import { BRAND } from "./content";
import DeparturesMode from "./DeparturesMode";
import DropMode from "./DropMode";
import FishingMode from "./FishingMode";
import FlapText from "./FlapText";
import LuckyMode from "./LuckyMode";
import type { ColorName } from "./engine";
import { PrerenderedWorld, U, drawCube, project } from "./engine";
import type { WeatherKind } from "./scene";
import { BOARD, WEATHERS, WeatherFX, buildWorld, drawDynamics, socketOrigin } from "./scene";
import styles from "./landing.module.css";

type Phase = "splash" | "world";
type Mode = "world" | "drop" | "city" | "lucky" | "rails" | "fish" | "list";
type FormPhase = "form" | "submitting" | "success" | "error";

const SPLASH_COLORS = ["#f25438", "#3d7bf0", "#3fb454", "#f7c92e", "#9b9ea6"];

const MODES: { id: Mode; label: string; accent: string }[] = [
  { id: "world", label: "World", accent: "var(--red)" },
  { id: "drop", label: "Drop", accent: "var(--blue)" },
  { id: "city", label: "City", accent: "var(--yellow)" },
  { id: "lucky", label: "Lucky", accent: "var(--green)" },
  { id: "rails", label: "Rails", accent: "var(--red)" },
  { id: "fish", label: "Fish", accent: "var(--blue)" },
  { id: "list", label: "List", accent: "var(--dim)" },
];

function easeOutCubic(p: number): number {
  return 1 - Math.pow(1 - p, 3);
}

function easeInOutCubic(p: number): number {
  return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
}

/* ---------------- splash canvas: falling blocks form "BT" ---------------- */

function useSplashCanvas(canvasRef: React.RefObject<HTMLCanvasElement | null>, active: boolean) {
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!active || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const { cells, width } = rasterize("BT");
    const cell = 16;
    const pad = 3;
    const W = (width + pad * 2) * cell;
    const H = (5 + pad * 2) * cell;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;
    ctx.scale(dpr, dpr);

    const blocks = cells.map((c, i) => ({
      x: (c.col + pad) * cell,
      rest: (c.row + pad) * cell,
      color: SPLASH_COLORS[(i * 7 + c.col * 3 + c.row) % SPLASH_COLORS.length],
      inDelay: c.col * 70 + ((i * 37) % 5) * 90,
      outDelay: (width - c.col) * 40 + ((i * 53) % 5) * 70,
    }));
    const maxIn = Math.max(...blocks.map((b) => b.inDelay)) + 700;
    const hold = 1500;
    const outDur = 700;
    const maxOut = Math.max(...blocks.map((b) => b.outDelay)) + outDur;
    const cycle = maxIn + hold + maxOut + 300;

    let raf = 0;
    const start = performance.now();
    const frame = (now: number) => {
      const t = (now - start) % cycle;
      ctx.clearRect(0, 0, W, H);
      for (const b of blocks) {
        let y: number;
        if (t < maxIn + hold) {
          const p = Math.min(1, Math.max(0, (t - b.inDelay) / 700));
          if (p <= 0) continue;
          y = b.rest - (1 - easeOutCubic(p)) * (b.rest + cell * 8);
        } else {
          const p = Math.min(1, Math.max(0, (t - maxIn - hold - b.outDelay) / outDur));
          y = b.rest + p * p * (H + cell * 2);
          if (y > H) continue;
        }
        ctx.fillStyle = b.color;
        ctx.fillRect(b.x + 1, y + 1, cell - 2, cell - 2);
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [active, canvasRef]);
}

/* ---------------- main component ---------------- */

export default function BlockTimeLanding({
  uiFontClass,
  pixelFontClass,
  booking,
}: {
  uiFontClass: string;
  pixelFontClass: string;
  booking: BookingConfig | null;
}) {
  const [phase, setPhase] = useState<Phase>("splash");
  const [mode, setMode] = useState<Mode>("world");
  const [weather, setWeather] = useState<WeatherKind>("clear");
  const [introWave, setIntroWave] = useState(false);
  const introPlayedRef = useRef(false);
  const weatherRef = useRef<WeatherKind>("clear");
  weatherRef.current = weather;
  const [soundOn, setSoundOn] = useState(true);
  const [nearBoard, setNearBoard] = useState(false);

  const [weekStart, setWeekStart] = useState<Date>(() => mondayOf(new Date()));
  const [grid, setGrid] = useState<WeekGrid | null>(null);
  const [slotsState, setSlotsState] = useState<"loading" | "ready" | "error">("loading");
  const [selection, setSelection] = useState<GridCell | null>(null);
  const [formPhase, setFormPhase] = useState<FormPhase>("form");
  const [bookedUid, setBookedUid] = useState("");
  const [sessionBooked, setSessionBooked] = useState<Record<string, ColorName>>({});
  const [form, setForm] = useState({ name: "", email: "", notes: "" });

  const splashCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const worldCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const boardLayerRef = useRef<HTMLCanvasElement | null>(null);
  const boardLayerBox = useRef({ x: 0, y: 0, w: 0, h: 0 });
  const dayLabelRefs = useRef<(HTMLDivElement | null)[]>([]);
  const timeLabelRefs = useRef<(HTMLDivElement | null)[]>([]);
  const boardMsgRef = useRef<HTMLDivElement | null>(null);
  const formCardRef = useRef<HTMLDivElement | null>(null);
  const progressRef = useRef<HTMLDivElement | null>(null);

  const audioRef = useRef<Chiptune | null>(null);
  const camTRef = useRef(0);
  const targetTRef = useRef(0);
  const tweenRef = useRef<{ from: number; to: number; start: number; dur: number } | null>(null);
  const hoverRef = useRef<{ d: number; r: number } | null>(null);
  const animRef = useRef<{ cell: GridCell; t0: number; dur: number; landed: boolean } | null>(null);
  const gridRef = useRef<WeekGrid | null>(null);
  const sessionBookedRef = useRef<Record<string, ColorName>>({});
  const selectionRef = useRef<GridCell | null>(null);
  const formPhaseRef = useRef<FormPhase>("form");
  gridRef.current = grid;
  sessionBookedRef.current = sessionBooked;
  selectionRef.current = selection;
  formPhaseRef.current = formPhase;

  const world = useMemo(() => (typeof window === "undefined" ? null : buildWorld()), []);

  useSplashCanvas(splashCanvasRef, phase === "splash");

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) setMode("list");
  }, []);

  const enter = useCallback(() => {
    if (!audioRef.current) {
      try {
        const tune = new Chiptune();
        audioRef.current = tune;
        tune.setEnabled(soundOn);
        tune.start();
      } catch {
        // audio unsupported — play on silently
      }
    }
    setPhase("world");
  }, [soundOn]);

  useEffect(() => () => audioRef.current?.dispose(), []);

  const toggleSound = useCallback(() => {
    setSoundOn((on) => {
      audioRef.current?.setEnabled(!on);
      return !on;
    });
  }, []);

  const clearSelection = useCallback(() => {
    setSelection(null);
    animRef.current = null;
    setFormPhase("form");
  }, []);

  /* ---- slots fetch ---- */
  useEffect(() => {
    if (phase !== "world" || !booking) return;
    let cancelled = false;
    setSlotsState("loading");
    fetchSlots(booking, weekStart)
      .then((slots) => {
        if (cancelled) return;
        setGrid(buildGrid(slots, weekStart, booking.length));
        setSlotsState("ready");
      })
      .catch(() => {
        if (cancelled) return;
        setGrid(buildGrid({}, weekStart, booking.length));
        setSlotsState("error");
      });
    return () => {
      cancelled = true;
    };
  }, [phase, booking, weekStart]);

  const changeWeek = useCallback(
    (delta: number | "today") => {
      clearSelection();
      setWeekStart((w) => (delta === "today" ? mondayOf(new Date()) : addDays(w, (delta as number) * 7)));
      if (mode === "list" || mode === "lucky") audioRef.current?.rattle(10);
      else audioRef.current?.blip(700);
    },
    [clearSelection, mode]
  );

  const pickCellForMode = useCallback((cell: GridCell) => {
    setSelection(cell);
    setFormPhase("form");
  }, []);

  const getAudio = useCallback(() => audioRef.current, []);

  /* ---- board layer (offscreen, redrawn on data change) ---- */
  useEffect(() => {
    if (!grid) return;
    const rows = grid.rows.length;
    const corners = [
      project(BOARD.x - 1, BOARD.y - 1, 0),
      project(BOARD.x + BOARD.days * BOARD.dayPitch, BOARD.y - 1, 0),
      project(BOARD.x - 1, BOARD.y + rows * BOARD.rowPitch, 0),
      project(BOARD.x + BOARD.days * BOARD.dayPitch, BOARD.y + rows * BOARD.rowPitch, 0),
    ];
    const minX = Math.min(...corners.map((c) => c.sx)) - U * 2;
    const maxX = Math.max(...corners.map((c) => c.sx)) + U * 2;
    const minY = Math.min(...corners.map((c) => c.sy)) - U * 4;
    const maxY = Math.max(...corners.map((c) => c.sy)) + U * 4;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    let canvas = boardLayerRef.current;
    if (!canvas) {
      canvas = document.createElement("canvas");
      boardLayerRef.current = canvas;
    }
    canvas.width = (maxX - minX) * dpr;
    canvas.height = (maxY - minY) * dpr;
    boardLayerBox.current = { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, -minX * dpr, -minY * dpr);

    for (let r = 0; r < rows; r++) {
      for (let d = 0; d < BOARD.days; d++) {
        const o = socketOrigin(d, r);
        const booked = sessionBooked[bookedKey(grid, d, r)];
        const available = grid.cells.has(`${d}:${r}`);
        // socket plate: bright = open, dark = unavailable
        for (let ix = 0; ix < BOARD.slotW; ix++) {
          for (let iy = 0; iy < BOARD.slotD; iy++) {
            const c: ColorName = booked ? "gray" : available ? "white" : "dark";
            const p = project(o.x + ix, o.y + iy, -1);
            drawCube(ctx, p.sx, p.sy, c);
          }
        }
        if (booked) {
          // landed block locked into the socket
          for (let ix = 1; ix <= 2; ix++)
            for (let iy = 0; iy < BOARD.slotD; iy++)
              for (let iz = 0; iz < 2; iz++) {
                const p = project(o.x + ix, o.y + iy, iz);
                drawCube(ctx, p.sx, p.sy, booked);
              }
        }
      }
    }
  }, [grid, sessionBooked]);

  /* ---- pointer interaction ---- */
  const pickCell = useCallback((clientX: number, clientY: number, vw: number, vh: number, camX: number, camY: number) => {
    const g = gridRef.current;
    if (!g) return null;
    const sx = clientX - vw / 2 + camX;
    const sy = clientY - vh / 2 + camY;
    const wx = (sx / U + (2 * sy) / U) / 2;
    const wy = ((2 * sy) / U - sx / U) / 2;
    const dx = wx - BOARD.x;
    const dy = wy - BOARD.y;
    const d = Math.floor(dx / BOARD.dayPitch);
    const r = Math.floor(dy / BOARD.rowPitch);
    if (d < 0 || d >= BOARD.days || r < 0 || r >= g.rows.length) return null;
    if (dx - d * BOARD.dayPitch >= BOARD.slotW || dy - r * BOARD.rowPitch >= BOARD.slotD) return null;
    return { d, r };
  }, []);

  /** Forgiving pick: exact socket hit, or the nearest OPEN socket within reach (fat fingers welcome). */
  const pickOpenCell = useCallback(
    (clientX: number, clientY: number, vw: number, vh: number, camX: number, camY: number, reach = 2.4) => {
      const g = gridRef.current;
      if (!g) return null;
      const exact = pickCell(clientX, clientY, vw, vh, camX, camY);
      if (exact) {
        const cell = g.cells.get(`${exact.d}:${exact.r}`);
        if (cell && !sessionBookedRef.current[bookedKey(g, exact.d, exact.r)]) return cell;
      }
      const sx = clientX - vw / 2 + camX;
      const sy = clientY - vh / 2 + camY;
      const wx = (sx / U + (2 * sy) / U) / 2;
      const wy = ((2 * sy) / U - sx / U) / 2;
      let best: GridCell | null = null;
      let bd = reach;
      g.cells.forEach((cell) => {
        if (sessionBookedRef.current[bookedKey(g, cell.dayIdx, cell.rowIdx)]) return;
        const o = socketOrigin(cell.dayIdx, cell.rowIdx);
        const dist = Math.hypot(wx - (o.x + BOARD.slotW / 2), wy - (o.y + BOARD.slotD / 2));
        if (dist < bd) {
          bd = dist;
          best = cell;
        }
      });
      return best;
    },
    [pickCell]
  );

  /* ---- main world loop ---- */
  useEffect(() => {
    const canvas = worldCanvasRef.current;
    const wrap = wrapRef.current;
    if (phase !== "world" || mode !== "world" || !canvas || !wrap || !world) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const pre = new PrerenderedWorld(world.voxels, dpr);
    const weatherFX = new WeatherFX();
    const weatherSfx = {
      thunder: () => audioRef.current?.thunder(),
      groan: () => audioRef.current?.groan(),
      zap: () => audioRef.current?.zap(),
    };

    let vw = 0;
    let vh = 0;
    const resize = () => {
      vw = wrap.clientWidth;
      vh = wrap.clientHeight;
      canvas.width = vw * dpr;
      canvas.height = vh * dpr;
    };
    resize();
    window.addEventListener("resize", resize);

    const wps = world.waypoints;
    const camPos = (t: number) => {
      const seg = t * (wps.length - 1);
      const i = Math.max(0, Math.min(wps.length - 2, Math.floor(seg)));
      const f = seg - i;
      return {
        x: wps[i].x + (wps[i + 1].x - wps[i].x) * f,
        y: wps[i].y + (wps[i + 1].y - wps[i].y) * f,
      };
    };

    let camNow = camPos(camTRef.current);

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      tweenRef.current = null;
      targetTRef.current = Math.max(0, Math.min(1, targetTRef.current + e.deltaY * 0.00016));
    };
    const spawnAt = (clientX: number, clientY: number) => {
      const g = gridRef.current;
      if (!g || selectionRef.current || animRef.current) return;
      const cell = pickOpenCell(clientX, clientY, vw, vh, camNow.x, camNow.y);
      if (!cell) return;
      animRef.current = { cell, t0: performance.now(), dur: 850, landed: false };
      audioRef.current?.blip(620);
    };

    let lastTouchY = 0;
    let dragging = false;
    let dragMoved = 0;
    let touchStart = { x: 0, y: 0, t: 0, moved: 0 };
    const onTouchStart = (e: TouchEvent) => {
      lastTouchY = e.touches[0].clientY;
      touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: performance.now(), moved: 0 };
    };
    const onTouchMove = (e: TouchEvent) => {
      e.preventDefault();
      const y = e.touches[0].clientY;
      touchStart.moved += Math.abs(y - lastTouchY) + Math.abs(e.touches[0].clientX - touchStart.x) * 0.1;
      tweenRef.current = null;
      targetTRef.current = Math.max(0, Math.min(1, targetTRef.current + (lastTouchY - y) * 0.0009));
      lastTouchY = y;
    };
    const onTouchEnd = () => {
      // a short, stationary touch is a tap — book the nearest open socket
      if (touchStart.moved < 14 && performance.now() - touchStart.t < 600) {
        spawnAt(touchStart.x, touchStart.y);
      }
    };
    const onMouseDown = (e: MouseEvent) => {
      dragging = true;
      dragMoved = 0;
      lastTouchY = e.clientY;
    };
    const onMouseMove = (e: MouseEvent) => {
      if (dragging) {
        dragMoved += Math.abs(e.clientY - lastTouchY);
        tweenRef.current = null;
        targetTRef.current = Math.max(0, Math.min(1, targetTRef.current + (lastTouchY - e.clientY) * 0.0009));
        lastTouchY = e.clientY;
      }
      const cell = pickCell(e.clientX, e.clientY, vw, vh, camNow.x, camNow.y);
      const g = gridRef.current;
      const open = selectionRef.current !== null || animRef.current !== null;
      if (
        cell &&
        g &&
        !open &&
        g.cells.has(`${cell.d}:${cell.r}`) &&
        !sessionBookedRef.current[bookedKey(g, cell.d, cell.r)]
      ) {
        hoverRef.current = cell;
        wrap.style.cursor = "pointer";
      } else {
        hoverRef.current = null;
        wrap.style.cursor = dragging ? "grabbing" : "grab";
      }
    };
    const onMouseUp = () => {
      dragging = false;
    };
    const onClick = (e: MouseEvent) => {
      if (dragMoved > 8) return; // it was a drag, not a click
      spawnAt(e.clientX, e.clientY);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const step = 0.07;
      if (e.key === "ArrowDown" || e.key === "PageDown" || e.key === " ")
        targetTRef.current = Math.min(1, targetTRef.current + step);
      else if (e.key === "ArrowUp" || e.key === "PageUp")
        targetTRef.current = Math.max(0, targetTRef.current - step);
      else if (e.key === "Home") targetTRef.current = 0;
      else if (e.key === "End") targetTRef.current = 1;
      else if (e.key === "Escape") {
        clearSelection();
        return;
      } else return;
      e.preventDefault();
      tweenRef.current = null;
    };
    wrap.addEventListener("wheel", onWheel, { passive: false });
    wrap.addEventListener("touchstart", onTouchStart, { passive: true });
    wrap.addEventListener("touchmove", onTouchMove, { passive: false });
    wrap.addEventListener("touchend", onTouchEnd);
    wrap.addEventListener("mousedown", onMouseDown);
    wrap.addEventListener("click", onClick);
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    window.addEventListener("keydown", onKey);

    let raf = 0;
    let lastNow = performance.now();
    const frame = (now: number) => {
      const dt = Math.min(64, now - lastNow);
      lastNow = now;

      const tween = tweenRef.current;
      if (tween) {
        const p = Math.min(1, (now - tween.start) / tween.dur);
        camTRef.current = tween.from + (tween.to - tween.from) * easeInOutCubic(p);
        if (p >= 1) tweenRef.current = null;
      } else {
        camTRef.current += (targetTRef.current - camTRef.current) * Math.min(1, dt * 0.0045);
      }
      const camT = camTRef.current;
      camNow = camPos(camT);
      const ox = vw / 2 - camNow.x;
      const oy = vh / 2 - camNow.y;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, vw, vh);
      pre.draw(ctx, camNow.x, camNow.y, vw, vh);

      // board layer
      const bl = boardLayerRef.current;
      if (bl && bl.width > 0) {
        const bb = boardLayerBox.current;
        ctx.drawImage(bl, 0, 0, bl.width, bl.height, bb.x + ox, bb.y + oy, bb.w, bb.h);
      }

      // hover highlight
      const hov = hoverRef.current;
      if (hov) {
        const o = socketOrigin(hov.d, hov.r);
        const c = cellColor(hov.d, hov.r);
        for (let ix = 0; ix < BOARD.slotW; ix++)
          for (let iy = 0; iy < BOARD.slotD; iy++) {
            const p = project(o.x + ix, o.y + iy, -1 + 0.18);
            drawCube(ctx, p.sx + ox, p.sy + oy, ix === 0 || ix === 3 ? c : "white");
          }
      }

      // rolling/hopping block animation + pending block
      const anim = animRef.current;
      if (anim) {
        const o = socketOrigin(anim.cell.dayIdx, anim.cell.rowIdx);
        const color = cellColor(anim.cell.dayIdx, anim.cell.rowIdx);
        const p = Math.min(1, (now - anim.t0) / anim.dur);
        let bx: number;
        let bz: number;
        if (p < 1) {
          const eased = easeInOutCubic(p);
          bx = BOARD.x - 14 + (o.x + 1 - (BOARD.x - 14)) * eased;
          const hops = 4;
          bz = Math.abs(Math.sin(p * Math.PI * hops)) * 3 * (1 - p * 0.65);
        } else {
          if (!anim.landed) {
            anim.landed = true;
            audioRef.current?.thud();
            setSelection(anim.cell);
            setFormPhase("form");
          }
          bx = o.x + 1;
          bz = formPhaseRef.current === "submitting" ? Math.abs(Math.sin(now / 160)) * 0.6 : 0;
        }
        for (let ix = 0; ix < 2; ix++)
          for (let iy = 0; iy < BOARD.slotD; iy++)
            for (let iz = 0; iz < 2; iz++) {
              const pp = project(bx + ix, o.y + iy, iz + bz);
              drawCube(ctx, pp.sx + ox, pp.sy + oy, color);
            }
      }

      drawDynamics(ctx, world.dynamics, now, ox, oy);
      weatherFX.draw(ctx, weatherRef.current, now, dt, ox, oy, vw, vh, weatherSfx);

      // pinned labels
      const g = gridRef.current;
      if (g) {
        for (let d = 0; d < BOARD.days; d++) {
          const el = dayLabelRefs.current[d];
          if (!el) continue;
          const o = socketOrigin(d, 0);
          const p = project(o.x + BOARD.slotW / 2, BOARD.y - 2.4, 0);
          el.style.transform = `translate(${Math.round(p.sx + ox)}px, ${Math.round(p.sy + oy)}px)`;
        }
        for (let r = 0; r < g.rows.length; r++) {
          const el = timeLabelRefs.current[r];
          if (!el) continue;
          const o = socketOrigin(0, r);
          const p = project(BOARD.x - 2.2, o.y + BOARD.slotD / 2, 0);
          el.style.transform = `translate(${Math.round(p.sx + ox)}px, ${Math.round(p.sy + oy)}px)`;
        }
      }
      if (boardMsgRef.current) {
        const rows = g?.rows.length ?? 8;
        const p = project(BOARD.x + (BOARD.days * BOARD.dayPitch) / 2, BOARD.y + (rows * BOARD.rowPitch) / 2, 0);
        boardMsgRef.current.style.transform = `translate(${Math.round(p.sx + ox)}px, ${Math.round(p.sy + oy)}px)`;
      }

      // form card pinned next to the landed block
      const sel = selectionRef.current;
      const cardEl = formCardRef.current;
      if (sel && cardEl) {
        const o = socketOrigin(sel.dayIdx, sel.rowIdx);
        const p = project(o.x + BOARD.slotW + 1, o.y + BOARD.slotD, 0);
        const x = Math.min(vw - 380, Math.max(12, p.sx + ox));
        const y = Math.min(vh - 380, Math.max(72, p.sy + oy - 60));
        cardEl.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
      }

      if (progressRef.current) progressRef.current.style.width = `${(camT * 100).toFixed(1)}%`;
      setNearBoard((nb) => (nb === camT > 0.18 ? nb : camT > 0.18));

      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      wrap.removeEventListener("wheel", onWheel);
      wrap.removeEventListener("touchstart", onTouchStart);
      wrap.removeEventListener("touchmove", onTouchMove);
      wrap.removeEventListener("touchend", onTouchEnd);
      wrap.removeEventListener("mousedown", onMouseDown);
      wrap.removeEventListener("click", onClick);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
      window.removeEventListener("keydown", onKey);
    };
  }, [phase, mode, world, pickCell, pickOpenCell, clearSelection]);

  const flyTo = useCallback((wpIdx: number) => {
    const to = wpIdx === 0 ? 0 : 0.5;
    tweenRef.current = {
      from: camTRef.current,
      to,
      start: performance.now(),
      dur: 1400 + Math.abs(to - camTRef.current) * 1800,
    };
    targetTRef.current = to;
    audioRef.current?.blip(660 + wpIdx * 110);
  }, []);

  /* ---- first-visit intro: fly straight to the calendar, then sweep a
     highlight across the day and time labels so the grid reads instantly ---- */
  useEffect(() => {
    if (phase !== "world" || mode !== "world" || introPlayedRef.current) return;
    introPlayedRef.current = true;
    const t1 = window.setTimeout(() => {
      // skip if the visitor already started exploring on their own
      if (targetTRef.current === 0 && camTRef.current < 0.05) flyTo(1);
    }, 900);
    const t2 = window.setTimeout(() => setIntroWave(true), 3100);
    const t3 = window.setTimeout(() => setIntroWave(false), 6200);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [phase, mode, flyTo]);

  /* ---- booking submit (shared by 3D card and 2D list) ---- */
  const submitBooking = useCallback(async () => {
    if (!booking || !selection) return;
    if (!form.name.trim() || !/.+@.+\..+/.test(form.email)) {
      setFormPhase("error");
      return;
    }
    setFormPhase("submitting");
    try {
      const result = await createBooking(booking, selection.iso, {
        name: form.name.trim(),
        email: form.email.trim(),
        ...(form.notes.trim() ? { notes: form.notes.trim() } : {}),
      });
      setBookedUid(result.uid);
      setSessionBooked((prev) =>
        grid
          ? {
              ...prev,
              [bookedKey(grid, selection.dayIdx, selection.rowIdx)]: cellColor(selection.dayIdx, selection.rowIdx),
            }
          : prev
      );
      animRef.current = null;
      setFormPhase("success");
      audioRef.current?.arp();
    } catch {
      setFormPhase("error");
    }
  }, [booking, selection, form, grid]);

  const selectionLabel = useMemo(() => {
    if (!selection) return "";
    const d = new Date(selection.iso);
    return d.toLocaleString(undefined, {
      weekday: "long",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  }, [selection]);

  const driftSquares = useMemo(() => {
    // confined to the side bands so they never half-overlap the wordmark's
    // letter pixels — keeps the lattice clean
    const out: { left: string; top: string; color: string; delay: string; dur: string }[] = [];
    for (let i = 0; i < 14; i++) {
      const h = (i * 2654435761) % 1000;
      const left = i % 2 === 0 ? 2 + (h % 22) : 74 + (h % 22);
      out.push({
        left: `${left}%`,
        top: `${((h * 7) % 88) + 6}%`,
        color: SPLASH_COLORS[i % 4],
        delay: `${-(h % 14)}s`,
        dur: `${11 + (h % 9)}s`,
      });
    }
    return out;
  }, []);

  const tz = useMemo(() => (typeof window === "undefined" ? "" : browserTimeZone()), []);

  /* ---- shared form card ---- */
  const formCard = selection && (
    <div
      ref={formCardRef}
      className={`${styles.card} ${styles.formCard} ${mode !== "world" ? styles.formCardStatic : ""}`}
      style={{ opacity: 1 }}
    >
      <button
        type="button"
        className={styles.cardClose}
        aria-label="Close"
        onClick={clearSelection}
        disabled={formPhase === "submitting"}
      >
        ✕
      </button>
      {formPhase === "success" ? (
        <>
          <div className={styles.cardNo}>
            <span className={styles.cardAccent} style={{ backgroundColor: "var(--green)" }} />
            Locked in
          </div>
          <h2 className={`${styles.cardTitle} ${pixelFontClass}`}>BOOKED ✓</h2>
          <p className={styles.cardBody}>
            {selectionLabel} · {booking?.length} min with {booking?.hostName}.
            <br />A calendar invite is on its way to {form.email}.
          </p>
          {bookedUid && <p className={styles.cardRef}>ref {bookedUid}</p>}
          <div className={styles.formRow}>
            <button type="button" className={styles.startBtn} onClick={clearSelection}>
              Book another block
            </button>
          </div>
        </>
      ) : (
        <>
          <div className={styles.cardNo}>
            <span
              className={styles.cardAccent}
              style={{ backgroundColor: `var(--${cellColor(selection.dayIdx, selection.rowIdx)})` }}
            />
            Lock this block
          </div>
          <h2 className={styles.cardTitle}>{selectionLabel}</h2>
          <p className={styles.cardBody}>
            {booking?.title} · {booking?.length} min · {tz}
          </p>
          <div className={styles.formFields}>
            <input
              className={styles.input}
              placeholder="Your name"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              disabled={formPhase === "submitting"}
            />
            <input
              className={styles.input}
              type="email"
              placeholder="you@company.com"
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              disabled={formPhase === "submitting"}
            />
            <textarea
              className={styles.input}
              placeholder="Anything to prepare? (optional)"
              rows={2}
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              disabled={formPhase === "submitting"}
            />
          </div>
          {formPhase === "error" && (
            <p className={styles.formError}>Couldn't lock that block. Check your details and try again.</p>
          )}
          <div className={styles.formRow}>
            <button
              type="button"
              className={styles.ghostBtn}
              onClick={clearSelection}
              disabled={formPhase === "submitting"}
            >
              Cancel
            </button>
            <button
              type="button"
              className={styles.startBtn}
              onClick={submitBooking}
              disabled={formPhase === "submitting"}
            >
              {formPhase === "submitting" ? "Locking…" : "Lock it in →"}
            </button>
          </div>
        </>
      )}
    </div>
  );

  return (
    <div className={`${styles.root} ${uiFontClass}`}>
      {phase === "splash" && (
        <div className={styles.splash}>
          {driftSquares.map((s, i) => (
            <span
              key={i}
              className={styles.driftSquare}
              style={{
                left: s.left,
                top: s.top,
                backgroundColor: s.color,
                animationDelay: s.delay,
                animationDuration: s.dur,
              }}
            />
          ))}
          <div className={styles.screenFrame}>
            <canvas ref={splashCanvasRef} className={styles.splashCanvas} aria-hidden />
          </div>
          <h1 className={`${styles.wordmark} ${pixelFontClass}`}>
            {BRAND.wordmark.map((line) => (
              <span key={line}>{line}</span>
            ))}
          </h1>
          <p className={styles.splashMeta}>
            {BRAND.tagline}
            <br />
            {BRAND.since}
          </p>
          <button type="button" className={styles.enterBtn} onClick={enter}>
            Enter →
          </button>
          <p className={styles.soundNote}>♪ This world has a soundtrack — headphones on</p>
        </div>
      )}

      {phase === "world" && (
        <>
          {mode === "drop" && (
            <DropMode
              grid={grid}
              slotsState={slotsState}
              sessionBooked={sessionBooked}
              pixelFontClass={pixelFontClass}
              audio={getAudio}
              busy={!!selection}
              onPick={pickCellForMode}
            />
          )}
          {mode === "city" && (
            <CityMode
              grid={grid}
              slotsState={slotsState}
              sessionBooked={sessionBooked}
              pixelFontClass={pixelFontClass}
              audio={getAudio}
              busy={!!selection}
              onPick={pickCellForMode}
            />
          )}
          {mode === "lucky" && (
            <LuckyMode
              grid={grid}
              slotsState={slotsState}
              sessionBooked={sessionBooked}
              pixelFontClass={pixelFontClass}
              audio={getAudio}
              busy={!!selection}
              onPick={pickCellForMode}
            />
          )}
          {mode === "rails" && (
            <DeparturesMode
              grid={grid}
              slotsState={slotsState}
              sessionBooked={sessionBooked}
              pixelFontClass={pixelFontClass}
              audio={getAudio}
              busy={!!selection}
              onPick={pickCellForMode}
            />
          )}
          {mode === "fish" && (
            <FishingMode
              grid={grid}
              slotsState={slotsState}
              sessionBooked={sessionBooked}
              pixelFontClass={pixelFontClass}
              audio={getAudio}
              busy={!!selection}
              onPick={pickCellForMode}
            />
          )}
          {mode !== "world" && mode !== "list" && formCard}
          {mode === "world" ? (
            <div ref={wrapRef} className={styles.worldWrap}>
              <canvas ref={worldCanvasRef} className={styles.worldCanvas} />
              {grid &&
                grid.days.map((d, i) => (
                  <div
                    key={d.label}
                    ref={(el) => {
                      dayLabelRefs.current[i] = el;
                    }}
                    className={`${styles.boardLabel} ${d.isPast ? styles.boardLabelPast : ""} ${
                      introWave ? styles.labelPing : ""
                    }`}
                    style={introWave ? { animationDelay: `${i * 130}ms` } : undefined}
                  >
                    <b>{d.dow}</b> {d.label}
                  </div>
                ))}
              {grid &&
                grid.rows.map((r, i) => (
                  <div
                    key={r.minutes}
                    ref={(el) => {
                      timeLabelRefs.current[i] = el;
                    }}
                    className={`${styles.timeLabel} ${introWave ? styles.labelPing : ""}`}
                    style={introWave ? { animationDelay: `${950 + i * 80}ms` } : undefined}
                  >
                    {r.label}
                  </div>
                ))}
              {(slotsState === "loading" || slotsState === "error" || !booking) && (
                <div ref={boardMsgRef} className={`${styles.boardMsg} ${pixelFontClass}`}>
                  {!booking ? "BOOKING OFFLINE" : slotsState === "loading" ? "LOADING BLOCKS…" : "COULDN'T LOAD BLOCKS"}
                </div>
              )}
              {formCard}
            </div>
          ) : mode === "list" ? (
            <div className={styles.reader}>
              <div className={styles.readerInner}>
                <h2 className={`${styles.readerHeadline} ${pixelFontClass}`}>
                  <FlapText text="PICK A BLOCK" cellClassName={styles.flapCellLg} />
                </h2>
                <p className={styles.readerBody}>
                  {booking
                    ? `${booking.title} · ${booking.length} min with ${booking.hostName} · times shown in ${tz}`
                    : "Booking is offline — no event type is configured yet."}
                </p>
                {slotsState === "loading" && <p className={styles.readerBody}>Loading available times…</p>}
                {grid &&
                  (() => {
                    let chipSerial = 0;
                    return grid.days.map((d, dayIdx) => {
                      const dayCells = grid.rows
                        .map((row, rowIdx) => ({ row, rowIdx, cell: grid.cells.get(`${dayIdx}:${rowIdx}`) }))
                        .filter((x) => x.cell);
                      if (dayCells.length === 0) return null;
                      const dayDelay = 300 + dayIdx * 120;
                      return (
                        <section key={d.label} className={styles.readerSection}>
                          <div className={styles.readerBar}>
                            <span
                              className={styles.readerBarAccent}
                              style={{ backgroundColor: `var(--${BLOCK_COLORS[dayIdx % 4]})` }}
                            />
                            <span className={`${styles.readerBarText} ${pixelFontClass}`}>
                              <FlapText text={`${d.dow} ${d.label.toUpperCase()}`} delay={dayDelay} cellClassName={styles.flapCell} />
                            </span>
                          </div>
                          <div className={styles.chips}>
                            {dayCells.map(({ row, rowIdx, cell }) => {
                              const booked = !!sessionBooked[bookedKey(grid, dayIdx, rowIdx)];
                              const delay = dayDelay + 150 + (chipSerial++ % 16) * 45;
                              return (
                                <button
                                  key={row.minutes}
                                  type="button"
                                  className={`${styles.chip} ${pixelFontClass} ${booked ? styles.chipBooked : ""}`}
                                  disabled={booked}
                                  onClick={() => {
                                    setSelection(cell as GridCell);
                                    setFormPhase("form");
                                    audioRef.current?.blip(620);
                                  }}
                                >
                                  <FlapText
                                    text={booked ? `✓ ${row.label.toUpperCase()}` : row.label.toUpperCase()}
                                    delay={delay}
                                    cellClassName={styles.flapCell}
                                  />
                                </button>
                              );
                            })}
                          </div>
                        </section>
                      );
                    });
                  })()}
                <div className={styles.readerFooter}>
                  <span className={styles.readerContact}>
                    Contact — <a href={`mailto:${BRAND.contact}`}>{BRAND.contact}</a>
                  </span>
                </div>
              </div>
              {formCard}
            </div>
          ) : null}

          <div className={styles.overlay}>
            <div className={styles.brandBlock}>
              <div className={styles.badgeRow}>
                <span className={styles.badge}>BT</span>
                <span className={styles.brandLines}>
                  Block
                  <br />
                  Time
                  <br />
                  <em>{BRAND.tagline}</em>
                </span>
              </div>
              {mode === "world" && (
                <nav className={styles.nav} aria-label="Sections">
                  <button
                    type="button"
                    className={`${styles.navItem} ${!nearBoard ? styles.navItemActive : ""}`}
                    onClick={() => flyTo(0)}
                  >
                    <span className={styles.navTick} style={{ backgroundColor: !nearBoard ? "var(--red)" : "transparent" }} />
                    <span className={styles.navNo}>01</span>
                    Start
                  </button>
                  <button
                    type="button"
                    className={`${styles.navItem} ${nearBoard ? styles.navItemActive : ""}`}
                    onClick={() => flyTo(1)}
                  >
                    <span className={styles.navTick} style={{ backgroundColor: nearBoard ? "var(--yellow)" : "transparent" }} />
                    <span className={styles.navNo}>02</span>
                    Calendar
                  </button>
                </nav>
              )}
            </div>

            <div className={styles.weekNav}>
              <button type="button" className={styles.control} onClick={() => changeWeek(-1)} aria-label="Previous week">
                ◀
              </button>
              <span className={styles.weekLabel}>{weekLabel(weekStart)}</span>
              <button type="button" className={styles.control} onClick={() => changeWeek(1)} aria-label="Next week">
                ▶
              </button>
              <button type="button" className={styles.control} onClick={() => changeWeek("today")}>
                Today
              </button>
            </div>

            <div className={styles.controls}>
              <div className={styles.modeSwitch} role="group" aria-label="Booking mode">
                <span className={styles.modeSwitchLabel}>
                  <span className={styles.modePixels} aria-hidden>
                    {SPLASH_COLORS.slice(0, 4).concat(SPLASH_COLORS.slice(0, 4), [SPLASH_COLORS[4]]).map((c, i) => (
                      <span
                        key={i}
                        style={{
                          backgroundColor: c,
                          animationDuration: `${(0.6 + ((i * 0.37) % 1.3)).toFixed(2)}s`,
                          animationDelay: `-${((i * 0.53) % 1.1).toFixed(2)}s`,
                        }}
                      />
                    ))}
                  </span>
                  Mode
                </span>
                {MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className={`${styles.modeBtn} ${mode === m.id ? styles.modeBtnActive : ""}`}
                    aria-pressed={mode === m.id}
                    onClick={() => {
                      if (mode === m.id) return;
                      clearSelection();
                      setMode(m.id);
                      if (m.id === "list" || m.id === "lucky") audioRef.current?.rattle(12);
                      else audioRef.current?.blip(880);
                    }}
                  >
                    <span
                      className={styles.pixelIcon}
                      style={{ background: mode === m.id ? m.accent : "var(--line)" }}
                    />
                    {m.label}
                  </button>
                ))}
              </div>
              {mode === "world" && (
                <div className={styles.modeSwitch} role="group" aria-label="Environment">
                  <span className={styles.modeSwitchLabel}>
                    <span className={styles.envPixels} aria-hidden>
                      {["#9cc3ff", "#e8e9ec", "#3d7bf0", "#f7c92e", "#9cc3ff", "#e8e9ec", "#3d7bf0", "#9cc3ff", "#e8e9ec"].map(
                        (c, i) => (
                          <span
                            key={i}
                            style={{
                              backgroundColor: c,
                              animationDelay: `${(Math.floor(i / 3) * 0.22 + (i % 3) * 0.07).toFixed(2)}s`,
                            }}
                          />
                        )
                      )}
                    </span>
                    Environment
                  </span>
                  {WEATHERS.map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      className={`${styles.modeBtn} ${weather === w.id ? styles.modeBtnActive : ""}`}
                      aria-pressed={weather === w.id}
                      onClick={() => {
                        setWeather(w.id);
                        if (w.id === "storm") audioRef.current?.thunder();
                        else if (w.id === "zombies") audioRef.current?.groan();
                        else audioRef.current?.blip(760);
                      }}
                    >
                      {w.label}
                    </button>
                  ))}
                </div>
              )}
              <button type="button" className={styles.control} onClick={toggleSound} aria-pressed={soundOn}>
                <span
                  className={styles.pixelIcon}
                  style={{ background: soundOn ? "var(--green)" : "var(--line)" }}
                />
                Sound: <span className={styles.controlValue}>{soundOn ? "On" : "Off"}</span>
              </button>
            </div>

            {mode === "world" && (
              <>
                <div className={styles.progress}>
                  <span>{nearBoard ? "CAL" : "START"}</span>
                  <div className={styles.progressTrack}>
                    <div ref={progressRef} className={styles.progressFill} />
                  </div>
                </div>
                {!nearBoard && (
                  <div className={styles.scrollHint}>Scroll to the calendar — click a slot to drop a block</div>
                )}
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}
