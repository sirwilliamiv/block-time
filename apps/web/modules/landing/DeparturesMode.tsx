"use client";

import { useCallback, useMemo, useRef, useState } from "react";

import type { Chiptune } from "./audio";
import type { GridCell, WeekGrid } from "./booking";
import { bookedKey, cellColor } from "./booking";
import type { ColorName } from "./engine";
import FlapText from "./FlapText";
import styles from "./landing.module.css";

const CSS_COLOR: Record<string, string> = {
  red: "var(--red)",
  blue: "var(--blue)",
  yellow: "var(--yellow)",
  green: "var(--green)",
};

type Departure = {
  cell: GridCell;
  color: ColorName;
  dayLabel: string;
  timeLabel: string;
  platform: number;
  booked: boolean;
};

/**
 * RAILS — a train station. Open slots are departures on the flap board;
 * pick one and an 8-bit steam train pulls in, your resident boards, the
 * whistle blows, and it chuffs off with your meeting aboard.
 */
export default function DeparturesMode({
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
  const sceneRef = useRef<HTMLDivElement | null>(null);
  const trainRef = useRef<HTMLDivElement | null>(null);
  const personRef = useRef<HTMLSpanElement | null>(null);
  const [trainColor, setTrainColor] = useState<ColorName>("red");

  const departures = useMemo(() => {
    if (!grid) return [];
    const out: Departure[] = [];
    grid.days.forEach((d, dayIdx) => {
      grid.rows.forEach((row, rowIdx) => {
        const key = bookedKey(grid, dayIdx, rowIdx);
        const cell = grid.cells.get(`${dayIdx}:${rowIdx}`);
        const booked = !!sessionBooked[key];
        if (cell || booked) {
          out.push({
            cell: (cell ?? { dayIdx, rowIdx, iso: "" }) as GridCell,
            color: sessionBooked[key] ?? cellColor(dayIdx, rowIdx),
            dayLabel: `${d.dow} ${d.label.replace(/[a-z]+ /i, "")}`,
            timeLabel: row.label,
            platform: dayIdx + 1,
            booked,
          });
        }
      });
    });
    return out;
  }, [grid, sessionBooked]);

  const ride = useCallback(
    (dep: Departure) => {
      if (busy || riding || dep.booked || !dep.cell.iso) return;
      const scene = sceneRef.current;
      const train = trainRef.current;
      const person = personRef.current;
      if (!scene || !train || !person) return;
      setRiding(true);
      setTrainColor(dep.color);

      const sceneW = scene.clientWidth;
      const trainW = train.offsetWidth;
      const stopX = (sceneW - trainW) / 2;
      train.style.visibility = "visible";
      train.style.left = `${-trainW - 40}px`;

      // pantograph sparks while the electric set is rolling
      const pantoSpark = () => {
        if (!scene.isConnected) return;
        const tr = train.getBoundingClientRect();
        const sr = scene.getBoundingClientRect();
        const spark = document.createElement("span");
        spark.className = styles.railSpark;
        spark.style.left = `${tr.right - sr.left - 34}px`;
        spark.style.top = `${tr.top - sr.top - 12}px`;
        scene.appendChild(spark);
        const flash = spark.animate(
          [
            { transform: "translate(0, 0)", opacity: 1 },
            { transform: "translate(-6px, -6px)", opacity: 0 },
          ],
          { duration: 220, easing: "steps(3, end)" }
        );
        flash.onfinish = () => spark.remove();
      };
      const chugTimer = window.setInterval(() => {
        audio()?.chug();
        if (Math.random() < 0.5) pantoSpark();
      }, 200);

      // 1 — train pulls in
      const arrive = train.animate(
        [{ transform: "translateX(0)" }, { transform: `translateX(${stopX + trainW + 40}px)` }],
        { duration: 1500, easing: "cubic-bezier(0.2, 0.7, 0.3, 1)", fill: "forwards" }
      );
      arrive.onfinish = () => {
        window.clearInterval(chugTimer);
        if (!scene.isConnected) {
          setRiding(false);
          return;
        }
        audio()?.blip(1040);
        // 2 — resident walks up and boards
        person.classList.add(styles.cityWalking);
        const personX = person.offsetLeft;
        const doorX = stopX + trainW * 0.62;
        const board = person.animate(
          [
            { transform: "translateX(0)", opacity: 1 },
            { transform: `translateX(${doorX - personX}px)`, opacity: 1 },
            { transform: `translateX(${doorX - personX + 10}px)`, opacity: 0 },
          ],
          { duration: 820, easing: "steps(12, end)", fill: "forwards" }
        );
        board.onfinish = () => {
          if (!scene.isConnected) {
            setRiding(false);
            return;
          }
          person.classList.remove(styles.cityWalking);
          audio()?.whistle();
          // 3 — depart with steam
          const departTimer = window.setInterval(() => {
            audio()?.chug();
            if (Math.random() < 0.6) pantoSpark();
          }, 150);
          const depart = train.animate(
            [
              { transform: `translateX(${stopX + trainW + 40}px)` },
              { transform: `translateX(${sceneW + trainW + 120}px)` },
            ],
            { duration: 1300, easing: "cubic-bezier(0.7, 0, 0.9, 0.4)", fill: "forwards" }
          );
          depart.onfinish = () => {
            window.clearInterval(departTimer);
            train.style.visibility = "hidden";
            const reset = person.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 250, fill: "forwards" });
            reset.onfinish = () => {
              setRiding(false);
              onPick(dep.cell);
            };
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
          {slotsState === "loading" ? "CHECKING THE TIMETABLE…" : "ALL SERVICES SUSPENDED"}
        </div>
      </div>
    );
  }

  return (
    <div className={styles.modeStage}>
      <div className={styles.railFrame}>
        <div className={`${styles.railBoardTitle} ${pixelFontClass}`}>
          <span style={{ background: "var(--yellow)" }} />
          DEPARTURES
          <span style={{ background: "var(--red)" }} />
        </div>
        <div className={styles.railBoard}>
          {departures.length === 0 && <div className={styles.luckyIdle}>NO SERVICES THIS WEEK — TRY ANOTHER</div>}
          {departures.slice(0, 60).map((dep, i) => (
            <button
              key={`${dep.cell.dayIdx}:${dep.cell.rowIdx}`}
              type="button"
              disabled={dep.booked}
              className={`${styles.railRow} ${pixelFontClass} ${dep.booked ? styles.railRowBooked : ""}`}
              onClick={() => ride(dep)}
            >
              <span className={styles.railRowDay}>
                <FlapText text={dep.dayLabel.toUpperCase()} delay={i * 60} cellClassName={styles.flapCell} />
              </span>
              <span className={styles.railRowTime}>
                <FlapText text={dep.timeLabel.toUpperCase()} delay={i * 60 + 120} cellClassName={styles.flapCell} />
              </span>
              <span className={styles.railRowMeta}>
                PLAT {dep.platform} · {dep.booked ? "BOOKED" : "ON TIME"}
              </span>
            </button>
          ))}
        </div>

        <div ref={sceneRef} className={styles.railScene}>
          <div className={`${styles.railSign} ${pixelFontClass}`}>BLOCK TIME CENTRAL</div>
          <span className={styles.railLamp} style={{ left: "12%" }} />
          <span className={styles.railLamp} style={{ left: "86%" }} />
          <div ref={trainRef} className={styles.railTrain} style={{ visibility: "hidden" }}>
            <div className={`${styles.railCar} ${styles.railTailCar}`} style={{ backgroundColor: CSS_COLOR[trainColor] }}>
              <span className={styles.railBogie} style={{ left: 8 }} />
              <span className={styles.railBogie} style={{ right: 8 }} />
            </div>
            <div className={styles.railCar} style={{ backgroundColor: CSS_COLOR[trainColor] }}>
              <span className={styles.railBogie} style={{ left: 8 }} />
              <span className={styles.railBogie} style={{ right: 8 }} />
            </div>
            <div className={styles.railLoco} style={{ backgroundColor: CSS_COLOR[trainColor] }}>
              <span className={styles.railPanto} />
              <span className={styles.railHeadlight} />
              <span className={styles.railBogie} style={{ left: 8 }} />
              <span className={styles.railBogie} style={{ right: 22 }} />
            </div>
          </div>
          <span ref={personRef} className={styles.cityPerson} style={{ left: "18%", bottom: 26 }} />
          <div className={styles.railPlatform} />
          <div className={styles.railTrack} />
        </div>
        <p className={styles.modeHint}>Pick a departure — the {grid ? "next" : ""} train takes your meeting with it.</p>
      </div>
    </div>
  );
}
