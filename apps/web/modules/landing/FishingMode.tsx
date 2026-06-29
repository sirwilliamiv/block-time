"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { Chiptune } from "./audio";
import type { GridCell, WeekGrid } from "./booking";
import { bookedKey, cellColor } from "./booking";
import type { ColorName } from "./engine";
import styles from "./landing.module.css";

const CSS_COLOR: Record<string, string> = {
  red: "var(--red)",
  blue: "var(--blue)",
  yellow: "var(--yellow)",
  green: "var(--green)",
};

const ROD_TIP = { x: 58, y: -46 }; // water-relative px
const PIER_DECK = { x: 64, y: -42 };

type Fish = {
  key: string;
  cell: GridCell;
  color: ColorName;
  label: string;
  x: number; // percent
  y: number; // percent
  dir: number;
  speed: number;
  phase: number;
  state: "swim" | "caught";
};

type Catch = {
  fish: Fish;
  stage: "cast" | "bite" | "reel" | "held";
  t0: number;
  fromX: number;
  fromY: number;
};

type Ceremony = {
  step: "lift" | "walkin" | "flash" | "print" | "fly";
  color: ColorName;
  label: string;
};

type Trophy = { id: number; color: ColorName; label: string; tilt: number };

/** The framed shot: fisherman, rod, and the prize fish held high. */
function PolaroidPhoto({ color }: { color: ColorName }) {
  return (
    <span className={styles.polaroidPhoto}>
      <span className={styles.polaroidScene}>
        <span className={styles.polaroidWater} />
        <span className={styles.cityPerson} style={{ left: 7, top: 13 }} />
        <span className={styles.polaroidRod} />
        <span className={styles.polaroidFish} style={{ backgroundColor: CSS_COLOR[color] }} />
      </span>
    </span>
  );
}

/**
 * FISH — cast a line into the pixel gulf, reel a time-fish onto the pier,
 * and when you lock it in, a photographer strolls up, the polaroid flashes,
 * and your catch gets framed on the trophy wall.
 */
export default function FishingMode({
  grid,
  slotsState,
  sessionBooked,
  pixelFontClass,
  audio,
  busy,
  onPick,
}: {
  grid: WeekGrid | null;
  slotsState: "loading" | "ready" | "error";
  sessionBooked: Record<string, ColorName>;
  pixelFontClass: string;
  audio: () => Chiptune | null;
  busy: boolean;
  onPick: (cell: GridCell) => void;
}) {
  const sceneRef = useRef<HTMLDivElement | null>(null);
  const waterRef = useRef<HTMLDivElement | null>(null);
  const lineRef = useRef<SVGLineElement | null>(null);
  const bobberRef = useRef<HTMLSpanElement | null>(null);
  const fishEls = useRef<Record<string, HTMLButtonElement | null>>({});
  const fishData = useRef<Fish[]>([]);
  const catchRef = useRef<Catch | null>(null);
  const busyRef = useRef(busy);
  const prevBusyRef = useRef(busy);
  const sessionRef = useRef(sessionBooked);
  busyRef.current = busy;
  sessionRef.current = sessionBooked;

  const [ceremony, setCeremony] = useState<Ceremony | null>(null);
  const [trophies, setTrophies] = useState<Trophy[]>([]);
  const [, force] = useState(0);

  const pool = useMemo(() => {
    if (!grid) return [];
    const out: { cell: GridCell; color: ColorName; label: string }[] = [];
    grid.cells.forEach((cell) => {
      if (sessionBooked[bookedKey(grid, cell.dayIdx, cell.rowIdx)]) return;
      const d = grid.days[cell.dayIdx];
      const row = grid.rows[cell.rowIdx];
      out.push({ cell, color: cellColor(cell.dayIdx, cell.rowIdx), label: `${d.dow} ${row.label}` });
    });
    return out;
  }, [grid, sessionBooked]);

  /* ---- the moment the booking lands, hold it up for the camera ----
     (must run BEFORE the restock effect below — both react to the same
     booking, and restock clears the catch) */
  useEffect(() => {
    const c = catchRef.current;
    if (c && c.stage === "held" && grid && sessionBooked[bookedKey(grid, c.fish.cell.dayIdx, c.fish.cell.rowIdx)]) {
      setCeremony({ step: "lift", color: c.fish.color, label: c.fish.label });
      catchRef.current = null;
      if (lineRef.current) lineRef.current.style.visibility = "hidden";
      if (bobberRef.current) bobberRef.current.style.visibility = "hidden";
    }
  }, [sessionBooked]);

  /* ---- stock the gulf ---- */
  useEffect(() => {
    const take = Math.min(7, pool.length);
    const picked = [...pool].sort(() => Math.random() - 0.5).slice(0, take);
    catchRef.current = null;
    if (lineRef.current) lineRef.current.style.visibility = "hidden";
    if (bobberRef.current) bobberRef.current.style.visibility = "hidden";
    fishData.current = picked.map((p, i) => ({
      key: `${p.cell.dayIdx}-${p.cell.rowIdx}`,
      cell: p.cell,
      color: p.color,
      label: p.label,
      x: 8 + Math.random() * 80,
      y: 14 + ((i * 13) % 64),
      dir: Math.random() < 0.5 ? 1 : -1,
      speed: 0.5 + Math.random() * 0.9,
      phase: Math.random() * 10,
      state: "swim",
    }));
    force((n) => n + 1);
  }, [pool]);

  /* ---- cancelled without booking → release the catch ---- */
  useEffect(() => {
    const c = catchRef.current;
    if (prevBusyRef.current && !busy && c && c.stage === "held") {
      releaseFish(c.fish);
    }
    prevBusyRef.current = busy;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busy]);

  const releaseFish = useCallback(
    (fish: Fish) => {
      const el = fishEls.current[fish.key];
      catchRef.current = null;
      if (lineRef.current) lineRef.current.style.visibility = "hidden";
      if (bobberRef.current) bobberRef.current.style.visibility = "hidden";
      if (!el || !waterRef.current) {
        fish.state = "swim";
        return;
      }
      const w = waterRef.current.clientWidth;
      const h = waterRef.current.clientHeight;
      const dropX = 18 + Math.random() * 50;
      const dropY = 16 + Math.random() * 55;
      audio()?.plunk();
      const toss = el.animate(
        [
          { transform: `translate(${PIER_DECK.x}px, ${PIER_DECK.y}px)` },
          { transform: `translate(${((dropX / 100) * w + PIER_DECK.x) / 2}px, ${PIER_DECK.y - 60}px)` },
          { transform: `translate(${(dropX / 100) * w}px, ${(dropY / 100) * h}px)` },
        ],
        { duration: 520, easing: "cubic-bezier(0.4, 0, 0.6, 1)" }
      );
      toss.onfinish = () => {
        el.getAnimations().forEach((a) => a.cancel());
        el.style.zIndex = "3";
        fish.x = dropX;
        fish.y = dropY;
        fish.state = "swim";
        splashAt((dropX / 100) * w, (dropY / 100) * h);
      };
    },
    [audio]
  );

  const splashAt = (x: number, y: number) => {
    const scene = waterRef.current;
    if (!scene) return;
    for (let i = 0; i < 6; i++) {
      const bit = document.createElement("span");
      bit.className = styles.fishSplash;
      bit.style.left = `${x + 14}px`;
      bit.style.top = `${y + 4}px`;
      scene.appendChild(bit);
      const a = bit.animate(
        [
          { transform: "translate(0,0)", opacity: 1 },
          { transform: `translate(${(i - 2.5) * 9}px, ${-16 - (i % 3) * 9}px)`, opacity: 0 },
        ],
        { duration: 420 + i * 40, easing: "ease-out" }
      );
      a.onfinish = () => bit.remove();
    }
  };

  /* ---- swim + cast/reel loop ---- */
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      const dt = Math.min(64, now - last);
      last = now;
      const water = waterRef.current;
      if (water) {
        const w = water.clientWidth;
        const h = water.clientHeight;
        for (const f of fishData.current) {
          if (f.state !== "swim") continue;
          f.x += ((f.dir * f.speed * dt) / 1000) * 9;
          if (f.x > 94) {
            f.x = 94;
            f.dir = -1;
          }
          if (f.x < 2) {
            f.x = 2;
            f.dir = 1;
          }
          const el = fishEls.current[f.key];
          if (el) {
            const bobY = Math.sin(now / 600 + f.phase) * 5;
            el.style.transform = `translate(${(f.x / 100) * w}px, ${(f.y / 100) * h + bobY}px)`;
            const sprite = el.firstElementChild as HTMLElement | null;
            if (sprite) sprite.style.transform = `scaleX(${f.dir})`;
          }
        }

        // active catch sequence
        const c = catchRef.current;
        const line = lineRef.current;
        const bobber = bobberRef.current;
        if (c && line && bobber && c.stage !== "held") {
          const el = fishEls.current[c.fish.key];
          const setLine = (x: number, y: number) => {
            line.style.visibility = "visible";
            bobber.style.visibility = "visible";
            line.setAttribute("x1", String(ROD_TIP.x));
            line.setAttribute("y1", String(ROD_TIP.y));
            line.setAttribute("x2", String(x));
            line.setAttribute("y2", String(y));
            bobber.style.transform = `translate(${x - 4}px, ${y - 4}px)`;
          };
          if (c.stage === "cast") {
            const p = Math.min(1, (now - c.t0) / 340);
            const e = 1 - Math.pow(1 - p, 2);
            setLine(ROD_TIP.x + (c.fromX + 16 - ROD_TIP.x) * e, ROD_TIP.y + (c.fromY - ROD_TIP.y) * e - Math.sin(e * Math.PI) * 46);
            if (p >= 1) {
              c.stage = "bite";
              c.t0 = now;
              audio()?.plunk();
              splashAt(c.fromX, c.fromY);
            }
          } else if (c.stage === "bite") {
            const p = (now - c.t0) / 300;
            if (el) {
              const jitter = Math.sin(now / 35) * 3;
              el.style.transform = `translate(${c.fromX + jitter}px, ${c.fromY}px)`;
            }
            setLine(c.fromX + 16, c.fromY);
            if (p >= 1) {
              c.stage = "reel";
              c.t0 = now;
              audio()?.blip(720);
            }
          } else if (c.stage === "reel") {
            const p = Math.min(1, (now - c.t0) / 760);
            const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
            const x = c.fromX + (PIER_DECK.x - c.fromX) * e;
            const y = c.fromY + (PIER_DECK.y - c.fromY) * e - Math.sin(e * Math.PI) * 70;
            if (el) {
              el.style.zIndex = "7";
              el.style.transform = `translate(${x}px, ${y}px) rotate(${-30 * Math.sin(e * Math.PI)}deg)`;
            }
            setLine(x + 16, y);
            if (p >= 1) {
              c.stage = "held";
              // line stays taut from rod tip to the catch on the pier
              setLine(PIER_DECK.x + 16, PIER_DECK.y + 4);
              bobber.style.visibility = "hidden";
              audio()?.arp();
              onPick(c.fish.cell);
            }
          }
        }
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [audio, onPick]);

  const hook = useCallback(
    (fish: Fish) => {
      const active = catchRef.current;
      if (fish.state !== "swim") return;
      if (active && active.stage !== "held") return; // mid-cast
      const water = waterRef.current;
      const el = fishEls.current[fish.key];
      if (!water || !el) return;
      // a new cast releases the previous catch
      if (active && active.stage === "held") releaseFish(active.fish);
      const w = water.clientWidth;
      const h = water.clientHeight;
      fish.state = "caught";
      catchRef.current = {
        fish,
        stage: "cast",
        t0: performance.now(),
        fromX: (fish.x / 100) * w,
        fromY: (fish.y / 100) * h,
      };
      audio()?.blip(540);
    },
    [audio, releaseFish]
  );

  /* ---- polaroid ceremony ---- */
  useEffect(() => {
    if (!ceremony) return;
    const next = (step: Ceremony["step"], delay: number) =>
      window.setTimeout(() => setCeremony((c) => (c ? { ...c, step } : c)), delay);
    const timers: number[] = [];
    if (ceremony.step === "lift") {
      // hold the prize up and let it land with the viewer
      timers.push(next("walkin", 1000));
    } else if (ceremony.step === "walkin") {
      // photographer strolls in, then lines up the shot
      timers.push(next("flash", 2100));
    } else if (ceremony.step === "flash") {
      audio()?.blip(1680);
      audio()?.blip(2200);
      timers.push(next("print", 550));
    } else if (ceremony.step === "print") {
      // the polaroid develops slowly, like the real thing
      audio()?.rattle(8);
      timers.push(next("fly", 1900));
    } else if (ceremony.step === "fly") {
      timers.push(
        window.setTimeout(() => {
          audio()?.thud();
          setTrophies((t) => [
            ...t,
            { id: t.length, color: ceremony.color, label: ceremony.label, tilt: ((t.length * 7) % 9) - 4 },
          ]);
          setCeremony(null);
        }, 950)
      );
    }
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [ceremony, audio]);

  if (!grid) {
    return (
      <div className={styles.modeStage}>
        <div className={`${styles.boardMsgStatic} ${pixelFontClass}`}>
          {slotsState === "loading" ? "CHUMMING THE WATER…" : "THE GULF IS CLOSED TODAY"}
        </div>
      </div>
    );
  }

  return (
    <div className={styles.modeStage}>
      <div className={styles.fishFrame}>
        <div ref={sceneRef} className={styles.fishScene}>
          <span className={styles.fishSun} />

          {/* trophy wall */}
          <div className={styles.fishWall}>
            <div className={`${styles.fishWallTitle} ${pixelFontClass}`}>CATCH OF THE DAY</div>
            <div className={styles.fishWallGrid}>
              {trophies.map((t) => (
                <div key={t.id} className={styles.polaroid} style={{ transform: `rotate(${t.tilt}deg)` }}>
                  <PolaroidPhoto color={t.color} />
                  <span className={`${styles.polaroidCaption} ${pixelFontClass}`}>{t.label.toUpperCase()}</span>
                </div>
              ))}
            </div>
          </div>

          <div className={styles.fishPier}>
            <span
              className={`${styles.cityPerson} ${ceremony ? styles.fishCheer : ""}`}
              style={{ left: 26, top: -18 }}
            />
            <span className={styles.fishRod} style={{ opacity: ceremony ? 0 : 1 }} />
            {ceremony && (
              <span className={styles.fishPrize}>
                <span className={styles.fishBody} style={{ backgroundColor: CSS_COLOR[ceremony.color] }}>
                  <span className={styles.fishEye} />
                </span>
                <span className={styles.fishTail} style={{ borderRightColor: CSS_COLOR[ceremony.color] }} />
              </span>
            )}
            {ceremony && (
              <span
                className={`${styles.cityPerson} ${styles.fishPhotographer} ${
                  ceremony.step === "walkin" ? styles.cityWalking : ""
                } ${ceremony.step === "lift" ? styles.fishPhotographerOff : ""}`}
              >
                <span className={styles.polaroidCam}>
                  {(ceremony.step === "print" || ceremony.step === "fly") && (
                    <span className={`${styles.polaroid} ${styles.polaroidPrinting} ${ceremony.step === "fly" ? styles.polaroidFlying : ""}`}>
                      <PolaroidPhoto color={ceremony.color} />
                    </span>
                  )}
                </span>
              </span>
            )}
          </div>

          <div ref={waterRef} className={styles.fishWater}>
            <div className={styles.fishWaves} />
            <svg className={styles.fishLineSvg} aria-hidden>
              <line ref={lineRef} className={styles.fishLine} style={{ visibility: "hidden" }} />
            </svg>
            <span ref={bobberRef} className={styles.fishBobber} style={{ visibility: "hidden" }} />
            {fishData.current.map((f) => (
              <button
                key={f.key}
                ref={(el) => {
                  fishEls.current[f.key] = el;
                }}
                type="button"
                className={styles.fishFish}
                onClick={() => hook(f)}
                aria-label={`Book ${f.label}`}
              >
                <span className={styles.fishSprite}>
                  <span className={styles.fishBody} style={{ backgroundColor: CSS_COLOR[f.color] }}>
                    <span className={styles.fishEye} />
                  </span>
                  <span className={styles.fishTail} style={{ borderRightColor: CSS_COLOR[f.color] }} />
                </span>
                <span className={`${styles.fishTag} ${pixelFontClass}`}>{f.label.toUpperCase()}</span>
              </button>
            ))}
          </div>

          {ceremony && ceremony.step === "flash" && <div className={styles.fishFlash} />}
        </div>
        <p className={styles.modeHint}>
          {pool.length} time-fish in the gulf — cast at one, reel it in, lock it, and it joins the wall.
        </p>
      </div>
    </div>
  );
}
