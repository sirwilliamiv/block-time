"use client";

import { useCallback, useRef, useState } from "react";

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

/**
 * DROP — the week as a Tetris well. Days are columns, taken times are
 * settled bricks; click an open gap and your block free-falls down the
 * column, bounces into place, and the cell flashes like a line clear.
 */
export default function DropMode({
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
  const wellRef = useRef<HTMLDivElement | null>(null);
  const cellRefs = useRef<Record<string, HTMLElement | null>>({});
  const [falling, setFalling] = useState<{ key: string; color: ColorName } | null>(null);
  const [flashKey, setFlashKey] = useState<string | null>(null);

  const drop = useCallback(
    (cell: GridCell) => {
      if (busy || falling) return;
      const key = bookedKey(grid!, cell.dayIdx, cell.rowIdx);
      const target = cellRefs.current[key];
      const well = wellRef.current;
      if (!target || !well) return;
      const color = cellColor(cell.dayIdx, cell.rowIdx);
      audio()?.blip(620);
      setFalling({ key, color });
      // animate after the block renders over the target cell
      requestAnimationFrame(() => {
        const block = well.querySelector(`.${styles.dropFalling}`) as HTMLElement | null;
        if (!block) return;
        const wellTop = well.getBoundingClientRect().top;
        const cellTop = target.getBoundingClientRect().top;
        const fallFrom = cellTop - wellTop + 120;
        const duration = 340 + cell.rowIdx * 22;
        const fall = block.animate(
          [{ transform: `translateY(-${fallFrom}px)` }, { transform: "translateY(0)" }],
          { duration, easing: "cubic-bezier(0.5, 0, 1, 0.6)" }
        );
        fall.onfinish = () => {
          audio()?.thud();
          const bounce = block.animate(
            [
              { transform: "translateY(0) scaleY(0.72)" },
              { transform: "translateY(-7px) scaleY(1.06)" },
              { transform: "translateY(0) scaleY(1)" },
            ],
            { duration: 200, easing: "ease-out" }
          );
          bounce.onfinish = () => {
            setFlashKey(key);
            window.setTimeout(() => setFlashKey(null), 650);
            setFalling(null);
            onPick(cell);
          };
        };
      });
    },
    [busy, falling, audio, onPick]
  );

  if (!grid) {
    return (
      <div className={styles.modeStage}>
        <div className={`${styles.boardMsgStatic} ${pixelFontClass}`}>
          {slotsState === "loading" ? "LOADING BLOCKS…" : "COULDN'T LOAD BLOCKS"}
        </div>
      </div>
    );
  }

  const fallingCellPos = falling ? cellRefs.current[falling.key] : null;
  const wellRect = wellRef.current?.getBoundingClientRect();
  const fallingRect = fallingCellPos?.getBoundingClientRect();

  return (
    <div className={styles.modeStage}>
      <div className={styles.dropFrame}>
        <div className={styles.dropHeaderRow}>
          <div className={styles.dropTimeCol} />
          {grid.days.map((d) => (
            <div key={d.label} className={`${styles.dropDay} ${pixelFontClass} ${d.isPast ? styles.dropDayPast : ""}`}>
              <b>{d.dow}</b>
              <span>{d.label.replace(/[a-z]+ /i, "")}</span>
            </div>
          ))}
        </div>
        <div ref={wellRef} className={styles.dropWell}>
          {grid.rows.map((row, r) => (
            <div key={row.minutes} className={styles.dropRow}>
              <div className={styles.dropTimeCol}>{row.label}</div>
              {grid.days.map((_, d) => {
                const key = bookedKey(grid, d, r);
                const cell = grid.cells.get(`${d}:${r}`);
                const booked = sessionBooked[key];
                const isFlash = flashKey === key;
                if (booked) {
                  // locked in — the brick celebrates
                  return (
                    <div
                      key={key}
                      ref={(el) => {
                        cellRefs.current[key] = el;
                      }}
                      className={`${styles.dropCell} ${styles.dropLocked} ${styles.dropParty}`}
                    >
                      <span className={styles.winParty} aria-hidden>
                        {Array.from({ length: 168 }, (_, j) => (
                          <span
                            key={j}
                            className={styles[`fest${(d + r + j) % 3}`]}
                            style={{
                              animationDelay: `-${(d * 311 + r * 197 + j * 137) % 900}ms`,
                              animationDuration: `${650 + ((d * 89 + j * 53) % 450)}ms`,
                            }}
                          />
                        ))}
                      </span>
                    </div>
                  );
                }
                if (isFlash) {
                  return (
                    <div
                      key={key}
                      ref={(el) => {
                        cellRefs.current[key] = el;
                      }}
                      className={`${styles.dropCell} ${styles.dropLocked} ${styles.dropFlash}`}
                      style={{ backgroundColor: CSS_COLOR[cellColor(d, r)] }}
                    />
                  );
                }
                if (cell) {
                  return (
                    <button
                      key={key}
                      ref={(el) => {
                        cellRefs.current[key] = el;
                      }}
                      type="button"
                      className={`${styles.dropCell} ${styles.dropOpen}`}
                      onClick={() => drop(cell)}
                      aria-label={`Book ${grid.days[d].dow} ${row.label}`}
                    />
                  );
                }
                return (
                  <div
                    key={key}
                    ref={(el) => {
                      cellRefs.current[key] = el;
                    }}
                    className={`${styles.dropCell} ${styles.dropBrick}`}
                  />
                );
              })}
            </div>
          ))}
          {falling && fallingRect && wellRect && (
            <div
              className={styles.dropFalling}
              style={{
                left: fallingRect.left - wellRect.left,
                top: fallingRect.top - wellRect.top,
                width: fallingRect.width,
                height: fallingRect.height,
                backgroundColor: CSS_COLOR[falling.color],
              }}
            />
          )}
        </div>
        <p className={styles.modeHint}>Gravity does the scheduling — click an open gap.</p>
      </div>
    </div>
  );
}
