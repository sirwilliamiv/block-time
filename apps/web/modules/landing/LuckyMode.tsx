"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { Chiptune } from "./audio";
import type { GridCell, WeekGrid } from "./booking";
import { bookedKey, cellColor } from "./booking";
import type { ColorName } from "./engine";
import FlapText from "./FlapText";
import styles from "./landing.module.css";

type Constraint = "any" | "am" | "pm";

/**
 * LUCKY — a gacha machine for people who don't care when, just soon.
 * Pick a constraint, pull the lever; the reels clatter and dispense a
 * random open block. Take it, or pull again.
 */
export default function LuckyMode({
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
  const [constraint, setConstraint] = useState<Constraint>("any");
  const [result, setResult] = useState<{ cell: GridCell; color: ColorName } | null>(null);
  const [pullCount, setPullCount] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [empty, setEmpty] = useState(false);
  const settleTimer = useRef<number | null>(null);
  const festTimer = useRef<number | null>(null);

  const partyCells = useMemo(
    () =>
      Array.from({ length: 920 }, (_, i) => ({
        variant: i % 3,
        delay: `-${(i * 137) % 900}ms`,
        duration: `${700 + ((i * 53) % 500)}ms`,
      })),
    []
  );

  const candidates = useMemo(() => {
    if (!grid) return [];
    const out: { cell: GridCell; minutes: number }[] = [];
    grid.cells.forEach((cell) => {
      if (sessionBooked[bookedKey(grid, cell.dayIdx, cell.rowIdx)]) return;
      const minutes = grid.rows[cell.rowIdx]?.minutes ?? 0;
      if (constraint === "am" && minutes >= 720) return;
      if (constraint === "pm" && minutes < 720) return;
      out.push({ cell, minutes });
    });
    return out;
  }, [grid, sessionBooked, constraint]);

  const pull = useCallback(() => {
    if (busy || spinning || !grid) return;
    if (settleTimer.current) window.clearTimeout(settleTimer.current);
    if (festTimer.current) window.clearInterval(festTimer.current);
    if (candidates.length === 0) {
      setEmpty(true);
      setResult(null);
      audio()?.thud();
      return;
    }
    setEmpty(false);
    const winner = candidates[Math.floor(Math.random() * candidates.length)];
    setResult({ cell: winner.cell, color: cellColor(winner.cell.dayIdx, winner.cell.rowIdx) });
    setPullCount((c) => c + 1);
    setSpinning(true);
    audio()?.rattle(26);
    festTimer.current = window.setInterval(() => audio()?.rattle(9), 750);
    settleTimer.current = window.setTimeout(() => {
      if (festTimer.current) window.clearInterval(festTimer.current);
      setSpinning(false);
      audio()?.arp();
    }, 4500);
  }, [busy, spinning, grid, candidates, audio]);

  useEffect(
    () => () => {
      if (settleTimer.current) window.clearTimeout(settleTimer.current);
      if (festTimer.current) window.clearInterval(festTimer.current);
    },
    []
  );

  const reelText = useMemo(() => {
    if (!grid || !result) return "";
    const d = grid.days[result.cell.dayIdx];
    const row = grid.rows[result.cell.rowIdx];
    return `${d.dow} ${d.label.replace(/[a-z]+ /i, "").toUpperCase()} - ${row.label.toUpperCase()}`;
  }, [grid, result]);

  if (!grid) {
    return (
      <div className={styles.modeStage}>
        <div className={`${styles.boardMsgStatic} ${pixelFontClass}`}>
          {slotsState === "loading" ? "STOCKING THE MACHINE…" : "MACHINE OUT OF ORDER"}
        </div>
      </div>
    );
  }

  return (
    <div className={styles.modeStage}>
      <div className={styles.luckyMachine}>
        {spinning && (
          <span className={styles.luckyParty} aria-hidden>
            {partyCells.map((c, i) => (
              <span
                key={i}
                className={`${styles.luckyFestCell} ${styles[`fest${c.variant}`]}`}
                style={{ animationDelay: c.delay, animationDuration: c.duration }}
              />
            ))}
          </span>
        )}
        <div className={`${styles.luckyMarquee} ${pixelFontClass}`}>
          <span style={{ background: "var(--red)" }} />
          LUCKY BLOCK
          <span style={{ background: "var(--green)" }} />
        </div>

        <div className={styles.luckyWindow}>
          {spinning ? (
            <span className={styles.luckyIdle}>READING THE BLOCKS…</span>
          ) : result ? (
            <FlapText key={pullCount} text={reelText} flips={12} cellClassName={`${styles.flapCell} ${pixelFontClass}`} />
          ) : (
            <span className={styles.luckyIdle}>{empty ? "NO BLOCKS LEFT — TRY ANOTHER WEEK" : "PULL THE LEVER"}</span>
          )}
        </div>

        <div className={styles.luckyControls}>
          {(["any", "am", "pm"] as Constraint[]).map((c) => (
            <button
              key={c}
              type="button"
              className={`${styles.chip} ${pixelFontClass} ${constraint === c ? styles.chipActive : ""}`}
              onClick={() => {
                setConstraint(c);
                setEmpty(false);
                audio()?.blip(740);
              }}
            >
              {c === "any" ? "ANY TIME" : c.toUpperCase()}
            </button>
          ))}
        </div>

        <button type="button" className={`${styles.luckyLever} ${pixelFontClass}`} onClick={pull} disabled={busy || spinning}>
          {spinning ? "···" : "PULL"}
        </button>

        {result && !spinning && (
          <div className={styles.luckyCapsule}>
            <div className={styles.formRow}>
              <button type="button" className={styles.ghostBtn} onClick={pull}>
                Pull again
              </button>
              <button
                type="button"
                className={styles.startBtn}
                onClick={() => {
                  audio()?.blip(880);
                  onPick(result.cell);
                }}
              >
                Take this block →
              </button>
            </div>
          </div>
        )}

        {!spinning && (
          <p className={styles.modeHint}>
            For people who don't care when — just soon. {candidates.length} blocks in the machine.
          </p>
        )}
      </div>
    </div>
  );
}
