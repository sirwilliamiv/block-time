"use client";

import { useEffect, useRef, useState } from "react";

const FLAP_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789:.-– ";
const FLIP_MS = 45;

/**
 * Split-flap (Vestaboard) text: each character cell clatters through random
 * glyphs before settling, staggered left to right.
 */
export default function FlapText({
  text,
  delay = 0,
  flips = 7,
  className,
  cellClassName,
}: {
  text: string;
  delay?: number;
  flips?: number;
  className?: string;
  cellClassName?: string;
}) {
  const [display, setDisplay] = useState<string[]>(() => text.split("").map(() => " "));
  const settledRef = useRef(false);

  useEffect(() => {
    settledRef.current = false;
    const target = text.split("");
    let raf = 0;
    const start = performance.now();
    const frame = (now: number) => {
      const t = now - start - delay;
      let done = true;
      const next = target.map((ch, i) => {
        if (ch === " ") return " ";
        const local = t - i * 60;
        if (local < 0) {
          done = false;
          return " ";
        }
        const steps = Math.floor(local / FLIP_MS);
        if (steps >= flips) return ch;
        done = false;
        return FLAP_CHARS[(i * 7 + steps * 13) % FLAP_CHARS.length];
      });
      setDisplay(next);
      if (!done) raf = requestAnimationFrame(frame);
      else settledRef.current = true;
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [text, delay, flips]);

  return (
    <span className={className} aria-label={text} role="text">
      {display.map((c, i) => (
        <span key={i} className={cellClassName} aria-hidden>
          {c}
        </span>
      ))}
    </span>
  );
}
