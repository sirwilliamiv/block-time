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

const ROOFS = ["antenna", "tank", "flat", "stack", "antenna", "flat", "tank"] as const;
const PERSON_H = 16;
const CAR_H = 22;

/**
 * CITY — the week as a skyline at night. Every tower is a day; floors are
 * times (morning at street level, evening in the penthouse). Click a lit
 * floor and a little resident walks in, rides the elevator up, and steps
 * out onto your floor before the booking card opens.
 */
export default function CityMode({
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
  const [riding, setRiding] = useState(false);
  const [flashKey, setFlashKey] = useState<string | null>(null);
  const [hoverLabel, setHoverLabel] = useState("");
  const towerRefs = useRef<(HTMLDivElement | null)[]>([]);
  const winRefs = useRef<Record<string, HTMLElement | null>>({});

  const stars = useMemo(
    () =>
      Array.from({ length: 36 }, (_, i) => {
        const h = (i * 2654435761) % 997;
        return { left: `${(h % 96) + 2}%`, top: `${((h * 7) % 50) + 2}%`, delay: `${-(h % 9)}s`, big: h % 5 === 0 };
      }),
    []
  );

  /* ---- rooftop theater: random scenarios over the skyline ---- */
  const frameRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const stage = frameRef.current;
    if (!grid || !stage) return;
    let alive = true;
    const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
    const mk = (cls: string) => {
      const s = document.createElement("span");
      s.className = cls;
      s.dataset.cz = "1";
      stage.appendChild(s);
      return s;
    };
    const rectOf = (el: Element) => {
      const r = el.getBoundingClientRect();
      const f = stage.getBoundingClientRect();
      return { x: r.left - f.left, y: r.top - f.top, w: r.width, h: r.height };
    };
    const towers = () => towerRefs.current.filter(Boolean) as HTMLDivElement[];

    const heliScene = async () => {
      const ts = towers();
      if (!ts.length) return;
      const r = rectOf(ts[Math.floor(Math.random() * ts.length)]);
      const heli = mk(styles.czHeli);
      const padX = r.x + r.w / 2 - 21;
      const roofY = r.y - 30;
      const tick = window.setInterval(() => audio()?.chug(), 190);
      try {
        await heli.animate(
          [{ transform: `translate(-70px, ${roofY - 60}px)` }, { transform: `translate(${padX}px, ${roofY - 36}px)` }],
          { duration: 1900, easing: "cubic-bezier(0.3, 0.6, 0.4, 1)", fill: "forwards" }
        ).finished;
        await heli.animate(
          [{ transform: `translate(${padX}px, ${roofY - 36}px)` }, { transform: `translate(${padX}px, ${roofY}px)` }],
          { duration: 900, easing: "ease-in", fill: "forwards" }
        ).finished;
        window.clearInterval(tick);
        heli.classList.add(styles.czRotorIdle);
        await wait(2300);
        heli.classList.remove(styles.czRotorIdle);
        const tick2 = window.setInterval(() => audio()?.chug(), 190);
        await heli.animate(
          [
            { transform: `translate(${padX}px, ${roofY}px)` },
            { transform: `translate(${padX + 60}px, ${roofY - 70}px)` },
            { transform: `translate(${stage.clientWidth + 90}px, ${roofY - 130}px)` },
          ],
          { duration: 2100, easing: "ease-in", fill: "forwards" }
        ).finished;
        window.clearInterval(tick2);
      } finally {
        window.clearInterval(tick);
        heli.remove();
      }
    };

    const spideyScene = async () => {
      const W = stage.clientWidth;
      const spidey = mk(styles.czSpidey);
      const web = mk(styles.czWeb);
      const dur = 4200;
      const t0 = performance.now();
      audio()?.zap();
      await new Promise<void>((res) => {
        const L = 130;
        const step = (now: number) => {
          const p = (now - t0) / dur;
          if (p >= 1 || !stage.isConnected || !alive) {
            res();
            return;
          }
          const seg = Math.floor(p * 4);
          const segP = (p * 4) % 1;
          const ax = W * (0.1 + seg * 0.26);
          const ay = 46;
          const ang = ((-65 + 130 * segP) * Math.PI) / 180;
          const x = ax + Math.sin(ang) * L;
          const y = ay + Math.cos(ang) * L;
          spidey.style.transform = `translate(${x - 7}px, ${y}px) rotate(${(-Math.sin(ang) * 34).toFixed(1)}deg)`;
          const dx = x - ax;
          const dy = y - ay;
          web.style.height = `${Math.hypot(dx, dy)}px`;
          web.style.transform = `translate(${ax}px, ${ay}px) rotate(${Math.atan2(-dx, dy)}rad)`;
          if (segP < 0.04) audio()?.blip(1600);
          requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      });
      web.remove();
      spidey.remove();
    };

    const baseScene = async () => {
      const ts = towers();
      if (ts.length < 2) return;
      const side = Math.random() < 0.5 ? 0 : ts.length - 1;
      const r = rectOf(ts[side]);
      const roofY = r.y - 20;
      const streetY = r.y + r.h - 18;
      const edgeX = side === 0 ? r.x - 4 : r.x + r.w - 8;
      const offX = side === 0 ? -40 : 40;
      const chutes = ["var(--red)", "var(--blue)", "var(--yellow)"];
      const n = 2 + Math.floor(Math.random() * 2);
      const jobs = Array.from({ length: n }, async (_, i) => {
        await wait(i * 700);
        if (!alive) return;
        const p = mk(`${styles.cityPerson} ${styles.cityWalking}`);
        p.style.top = "0";
        p.style.left = "0";
        p.style.zIndex = "8";
        const startX = r.x + r.w / 2 - 5;
        await p.animate(
          [{ transform: `translate(${startX}px, ${roofY}px)` }, { transform: `translate(${edgeX}px, ${roofY}px)` }],
          { duration: 700, easing: "steps(10, end)", fill: "forwards" }
        ).finished;
        await wait(220);
        audio()?.blip(500 - i * 60);
        await p.animate(
          [
            { transform: `translate(${edgeX}px, ${roofY}px)` },
            { transform: `translate(${edgeX + offX * 0.7}px, ${roofY + 34}px)` },
          ],
          { duration: 380, easing: "ease-in", fill: "forwards" }
        ).finished;
        const chute = document.createElement("span");
        chute.className = styles.czChute;
        chute.style.setProperty("--chuteC", chutes[i % 3]);
        p.appendChild(chute);
        audio()?.plunk();
        await p.animate(
          [
            { transform: `translate(${edgeX + offX * 0.7}px, ${roofY + 34}px)` },
            { transform: `translate(${edgeX + offX * 1.6}px, ${roofY + (streetY - roofY) * 0.4}px)` },
            { transform: `translate(${edgeX + offX * 0.9}px, ${roofY + (streetY - roofY) * 0.75}px)` },
            { transform: `translate(${edgeX + offX * 1.4}px, ${streetY}px)` },
          ],
          { duration: 2600, easing: "linear", fill: "forwards" }
        ).finished;
        chute.remove();
        audio()?.blip(300);
        await p.animate(
          [
            { transform: `translate(${edgeX + offX * 1.4}px, ${streetY}px)`, opacity: 1 },
            { transform: `translate(${edgeX + offX * 3}px, ${streetY}px)`, opacity: 0 },
          ],
          { duration: 800, easing: "steps(12, end)", fill: "forwards" }
        ).finished;
        p.remove();
      });
      await Promise.all(jobs);
    };

    const godzillaScene = async () => {
      const ts = towers();
      if (ts.length < 3) return;
      const r = rectOf(ts[1 + Math.floor(Math.random() * (ts.length - 2))]);
      const W = stage.clientWidth;
      const gz = mk(styles.czGodzilla);
      const streetY = r.y + r.h - 62;
      const climbX = r.x + r.w - 14;
      audio()?.groan();
      await gz.animate(
        [{ transform: `translate(${W + 70}px, ${streetY}px)` }, { transform: `translate(${climbX}px, ${streetY}px)` }],
        { duration: 2800, easing: "steps(20, end)", fill: "forwards" }
      ).finished;
      audio()?.groan();
      await gz.animate(
        [{ transform: `translate(${climbX}px, ${streetY}px)` }, { transform: `translate(${climbX - 8}px, ${r.y - 56}px)` }],
        { duration: 2600, easing: "steps(22, end)", fill: "forwards" }
      ).finished;
      // roar
      await gz.animate(
        [
          { transform: `translate(${climbX - 8}px, ${r.y - 56}px) rotate(0deg)` },
          { transform: `translate(${climbX - 8}px, ${r.y - 58}px) rotate(-7deg)` },
          { transform: `translate(${climbX - 8}px, ${r.y - 56}px) rotate(0deg)` },
        ],
        { duration: 1000, easing: "steps(4, end)", fill: "forwards" }
      ).finished;
      audio()?.groan();
      // air support arrives
      const heli = mk(styles.czHeli);
      const tick = window.setInterval(() => audio()?.chug(), 190);
      const hoverX = climbX - 20;
      const hoverY = r.y - 150;
      await heli.animate(
        [{ transform: `translate(-70px, ${hoverY - 30}px)` }, { transform: `translate(${hoverX}px, ${hoverY}px)` }],
        { duration: 1700, easing: "cubic-bezier(0.3, 0.6, 0.4, 1)", fill: "forwards" }
      ).finished;
      const cableL = mk(styles.czCable);
      const cableR = mk(styles.czCable);
      const gap = r.y - 56 - (hoverY + 16);
      for (const [c, dx] of [
        [cableL, 12],
        [cableR, 30],
      ] as const) {
        c.style.transform = `translate(${hoverX + dx}px, ${hoverY + 16}px)`;
        c.animate([{ height: "0px" }, { height: `${gap}px` }], { duration: 500, fill: "forwards" });
      }
      await wait(700);
      audio()?.zap();
      // the catch of the century: lift everything off the top of the screen
      const rise = -(hoverY + 220);
      const lift = { duration: 2400, easing: "ease-in", fill: "forwards" as const };
      await Promise.all([
        heli.animate([{ transform: `translate(${hoverX}px, ${hoverY}px)` }, { transform: `translate(${hoverX + 60}px, ${hoverY + rise}px)` }], lift).finished,
        cableL.animate([{ transform: `translate(${hoverX + 12}px, ${hoverY + 16}px)` }, { transform: `translate(${hoverX + 72}px, ${hoverY + 16 + rise}px)` }], lift).finished,
        cableR.animate([{ transform: `translate(${hoverX + 30}px, ${hoverY + 16}px)` }, { transform: `translate(${hoverX + 90}px, ${hoverY + 16 + rise}px)` }], lift).finished,
        gz.animate([{ transform: `translate(${climbX - 8}px, ${r.y - 56}px)` }, { transform: `translate(${climbX + 52}px, ${r.y - 56 + rise}px)` }], lift).finished,
      ]);
      window.clearInterval(tick);
      heli.remove();
      cableL.remove();
      cableR.remove();
      gz.remove();
    };

    const cometScene = async () => {
      const W = stage.clientWidth;
      const c = mk(styles.czComet);
      const x0 = W * (0.5 + Math.random() * 0.45);
      const y0 = 6 + Math.random() * 24;
      const x1 = x0 - (240 + Math.random() * 180);
      const y1 = y0 + 110 + Math.random() * 70;
      audio()?.tone(1700, 0.5, "sine", 0.03);
      await c.animate(
        [
          { transform: `translate(${x0}px, ${y0}px)`, opacity: 0 },
          { transform: `translate(${(x0 + x1) / 2}px, ${(y0 + y1) / 2}px)`, opacity: 1 },
          { transform: `translate(${x1}px, ${y1}px)`, opacity: 0 },
        ],
        { duration: 1300, easing: "linear", fill: "forwards" }
      ).finished;
      c.remove();
    };

    const rocketScene = async () => {
      const ts = towers();
      if (ts.length < 2) return;
      const i = Math.floor(Math.random() * (ts.length - 1));
      const a = rectOf(ts[i]);
      const b = rectOf(ts[i + 1]);
      const x = (a.x + a.w + b.x) / 2 - 8;
      const padY = a.y + a.h - 34;
      const rk = mk(styles.czRocket);
      rk.style.transform = `translate(${x}px, ${padY}px)`;
      const rumble = window.setInterval(() => audio()?.chug(), 130);
      await rk.animate(
        [
          { transform: `translate(${x}px, ${padY}px)` },
          { transform: `translate(${x + 2}px, ${padY}px)` },
          { transform: `translate(${x - 2}px, ${padY}px)` },
          { transform: `translate(${x}px, ${padY}px)` },
        ],
        { duration: 360, iterations: 3 }
      ).finished;
      audio()?.thunder();
      await rk.animate(
        [
          { transform: `translate(${x}px, ${padY}px)` },
          { transform: `translate(${x}px, ${padY - 70}px)`, offset: 0.45 },
          { transform: `translate(${x + 12}px, -140px)` },
        ],
        { duration: 2700, easing: "cubic-bezier(0.6, 0, 0.8, 0.4)", fill: "forwards" }
      ).finished;
      window.clearInterval(rumble);
      rk.remove();
    };

    (async () => {
      await wait(3500);
      while (alive && stage.isConnected) {
        const roll = Math.random();
        const scene =
          roll < 0.22
            ? heliScene
            : roll < 0.42
            ? spideyScene
            : roll < 0.62
            ? baseScene
            : roll < 0.76
            ? cometScene
            : roll < 0.88
            ? rocketScene
            : godzillaScene;
        try {
          await scene();
        } catch {
          /* a scene torn down mid-flight is fine */
        }
        await wait(6000 + Math.random() * 8000);
      }
    })();

    return () => {
      alive = false;
      stage.querySelectorAll("[data-cz]").forEach((n) => n.remove());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!grid]);

  const ride = useCallback(
    (cell: GridCell) => {
      if (busy || riding) return;
      const tower = towerRefs.current[cell.dayIdx];
      const win = winRefs.current[bookedKey(grid!, cell.dayIdx, cell.rowIdx)];
      if (!tower || !win) return;
      setRiding(true);

      const towerRect = tower.getBoundingClientRect();
      const winRect = win.getBoundingClientRect();
      const floorTop = winRect.top - towerRect.top;
      const shaftX = 6; // inside the shaft, from the tower's left edge
      const key = bookedKey(grid!, cell.dayIdx, cell.rowIdx);

      // 1 — a resident walks down the street to the elevator
      const person = document.createElement("span");
      person.className = `${styles.cityPerson} ${styles.cityWalking}`;
      person.style.top = `${towerRect.height - PERSON_H - 4}px`;
      person.style.left = "-30px";
      tower.appendChild(person);
      audio()?.blip(340);
      const walkIn = person.animate(
        [{ transform: "translateX(0)" }, { transform: `translateX(${30 + shaftX}px)` }],
        { duration: 560, easing: "steps(9, end)", fill: "forwards" }
      );
      walkIn.onfinish = () => {
        if (!tower.isConnected) {
          setRiding(false);
          return;
        }
        person.remove();
        audio()?.blip(880); // doors

        // 2 — ride the elevator up, passenger aboard
        const car = document.createElement("span");
        car.className = styles.cityCar;
        const pax = document.createElement("span");
        pax.className = styles.cityPerson;
        pax.style.left = "1px";
        pax.style.bottom = "2px";
        car.appendChild(pax);
        const startTop = towerRect.height - CAR_H - 3;
        car.style.left = `${shaftX - 2}px`;
        car.style.top = `${startTop}px`;
        tower.appendChild(car);
        const targetTop = floorTop + (winRect.height - CAR_H) / 2;
        const dist = Math.max(0, startTop - targetTop);
        const up = car.animate([{ transform: "translateY(0)" }, { transform: `translateY(-${dist}px)` }], {
          duration: Math.max(480, dist * 2.4),
          easing: "cubic-bezier(0.35, 0, 0.25, 1)",
          fill: "forwards",
        });
        up.onfinish = () => {
          if (!tower.isConnected) {
            setRiding(false);
            return;
          }
          audio()?.thud();
          audio()?.blip(1040); // arrival ding

          // 3 — step out and walk onto the floor
          const walker = document.createElement("span");
          walker.className = `${styles.cityPerson} ${styles.cityWalking}`;
          walker.style.top = `${floorTop + (winRect.height - PERSON_H) / 2 + 1}px`;
          walker.style.left = `${shaftX}px`;
          tower.appendChild(walker);
          car.remove();
          const stepOut = walker.animate(
            [
              { transform: "translateX(0)", opacity: 1 },
              { transform: "translateX(24px)", opacity: 1 },
              { transform: "translateX(34px)", opacity: 0 },
            ],
            { duration: 460, easing: "steps(8, end)", fill: "forwards" }
          );
          stepOut.onfinish = () => {
            walker.remove();
            setFlashKey(key);
            window.setTimeout(() => {
              setFlashKey(null);
              setRiding(false);
              onPick(cell);
            }, 430);
          };
        };
      };
    },
    [busy, riding, audio, onPick]
  );

  if (!grid) {
    return (
      <div className={styles.modeStage}>
        <div className={`${styles.boardMsgStatic} ${pixelFontClass}`}>
          {slotsState === "loading" ? "TURNING ON THE LIGHTS…" : "CITY BLACKOUT — TRY AGAIN"}
        </div>
      </div>
    );
  }

  const rowsTopDown = [...grid.rows].reverse();

  return (
    <div className={styles.modeStage}>
      <div ref={frameRef} className={styles.cityFrame}>
        {stars.map((s, i) => (
          <span
            key={i}
            className={styles.cityStar}
            style={{ left: s.left, top: s.top, animationDelay: s.delay, width: s.big ? 3 : 2, height: s.big ? 3 : 2 }}
          />
        ))}
        <span className={styles.cityMoon} />
        <div className={`${styles.cityLegend} ${pixelFontClass}`}>{hoverLabel || " "}</div>
        <div className={styles.citySkyline}>
          {grid.days.map((d, dayIdx) => {
            return (
              <div key={d.label} className={styles.cityTowerCol}>
                <div className={`${styles.cityRoof} ${styles[`roof_${ROOFS[dayIdx]}`] ?? ""}`} />
                <div
                  ref={(el) => {
                    towerRefs.current[dayIdx] = el;
                  }}
                  className={styles.cityTower}
                >
                  <span className={styles.cityShaft} />
                  <span className={styles.cityDoor} />
                  {rowsTopDown.map((row) => {
                    const rowIdx = grid.rows.indexOf(row);
                    const key = bookedKey(grid, dayIdx, rowIdx);
                    const cell = grid.cells.get(`${dayIdx}:${rowIdx}`);
                    const booked = sessionBooked[key];
                    const flash = flashKey === key;
                    if (booked) {
                      // the meeting is locked — this floor throws a party
                      return (
                        <div
                          key={row.minutes}
                          ref={(el) => {
                            winRefs.current[key] = el;
                          }}
                          className={`${styles.cityWin} ${styles.cityWinBooked}`}
                        >
                          {[0, 1, 2].map((i) => (
                            <span key={i} className={`${styles.cityPane} ${styles.cityPaneParty}`}>
                              <span className={styles.winParty} aria-hidden>
                                {Array.from({ length: 24 }, (_, j) => (
                                  <span
                                    key={j}
                                    className={styles[`fest${(i + j) % 3}`]}
                                    style={{
                                      animationDelay: `-${(i * 311 + j * 137) % 900}ms`,
                                      animationDuration: `${650 + ((i * 89 + j * 53) % 450)}ms`,
                                    }}
                                  />
                                ))}
                              </span>
                            </span>
                          ))}
                        </div>
                      );
                    }
                    if (flash) {
                      // elevator arrival: just a bright blink, no party yet
                      const color = CSS_COLOR[cellColor(dayIdx, rowIdx)];
                      return (
                        <div
                          key={row.minutes}
                          ref={(el) => {
                            winRefs.current[key] = el;
                          }}
                          className={`${styles.cityWin} ${styles.cityWinBooked} ${styles.dropFlash}`}
                        >
                          {[0, 1, 2].map((i) => (
                            <span key={i} className={styles.cityPane} style={{ backgroundColor: color }} />
                          ))}
                        </div>
                      );
                    }
                    if (cell) {
                      return (
                        <button
                          key={row.minutes}
                          ref={(el) => {
                            winRefs.current[key] = el;
                          }}
                          type="button"
                          className={`${styles.cityWin} ${styles.cityWinLit}`}
                          aria-label={`Book ${d.dow} ${row.label}`}
                          onMouseEnter={() =>
                            setHoverLabel(`${d.dow} ${d.label.toUpperCase()} — ${row.label.toUpperCase()}`)
                          }
                          onMouseLeave={() => setHoverLabel("")}
                          onClick={() => ride(cell)}
                        >
                          {[0, 1, 2].map((i) => (
                            <span key={i} className={styles.cityPane} />
                          ))}
                        </button>
                      );
                    }
                    return (
                      <div
                        key={row.minutes}
                        ref={(el) => {
                          winRefs.current[key] = el;
                        }}
                        className={`${styles.cityWin} ${styles.cityWinOff}`}
                      >
                        {[0, 1, 2].map((i) => (
                          <span
                            key={i}
                            className={`${styles.cityPane} ${
                              (dayIdx * 31 + rowIdx * 17 + i * 7) % 11 === 0 ? styles.cityPaneDim : ""
                            }`}
                          />
                        ))}
                      </div>
                    );
                  })}
                </div>
                <div className={`${styles.cityBase} ${pixelFontClass} ${d.isPast ? styles.dropDayPast : ""}`}>
                  <b>{d.dow}</b>
                  <span>{d.label.replace(/[a-z]+ /i, "")}</span>
                </div>
              </div>
            );
          })}
        </div>
        <div className={styles.cityStreet} />
        <p className={styles.modeHint}>Every tower is a day — walk in, ride up, step off at a lit floor.</p>
      </div>
    </div>
  );
}
