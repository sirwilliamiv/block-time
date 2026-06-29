/**
 * Thin client over Cal's public booking APIs (tRPC slots + /api/book/event)
 * plus the week/grid math that maps slots onto the voxel board.
 */
import type { ColorName } from "./engine";

export const BLOCK_COLORS: ColorName[] = ["red", "blue", "yellow", "green"];

export function cellColor(dayIdx: number, rowIdx: number): ColorName {
  return BLOCK_COLORS[(dayIdx + rowIdx) % BLOCK_COLORS.length];
}

/**
 * Key for session-booked lookups, scoped to the visible week — a booked
 * cell must not haunt the same position in other weeks.
 */
export function bookedKey(grid: { weekStart: Date }, dayIdx: number, rowIdx: number): string {
  return `${grid.weekStart.toISOString().slice(0, 10)}|${dayIdx}:${rowIdx}`;
}

export type BookingConfig = {
  eventTypeId: number;
  eventTypeSlug: string;
  username: string;
  length: number;
  title: string;
  hostName: string;
};

export type GridCell = { dayIdx: number; rowIdx: number; iso: string };

export type WeekGrid = {
  weekStart: Date;
  /** 7 entries, Monday first */
  days: { date: Date; dow: string; label: string; isPast: boolean }[];
  /** time-of-day rows present this week, sorted */
  rows: { minutes: number; label: string }[];
  /** available cells keyed `${dayIdx}:${rowIdx}` */
  cells: Map<string, GridCell>;
};

export function browserTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

export function mondayOf(d: Date): Date {
  const out = new Date(d);
  out.setHours(0, 0, 0, 0);
  const day = (out.getDay() + 6) % 7; // 0 = Monday
  out.setDate(out.getDate() - day);
  return out;
}

export function addDays(d: Date, n: number): Date {
  const out = new Date(d);
  out.setDate(out.getDate() + n);
  return out;
}

function timeLabel(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const ampm = h < 12 ? "AM" : "PM";
  const hh = h % 12 === 0 ? 12 : h % 12;
  return `${hh}:${String(m).padStart(2, "0")} ${ampm}`;
}

export function weekLabel(weekStart: Date): string {
  const end = addDays(weekStart, 6);
  const fmt = (d: Date) => d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  return `${fmt(weekStart)} – ${fmt(end)}`;
}

export async function fetchSlots(config: BookingConfig, weekStart: Date): Promise<Record<string, { time: string }[]>> {
  const end = addDays(weekStart, 7);
  const input = {
    json: {
      usernameList: [config.username],
      eventTypeSlug: config.eventTypeSlug,
      eventTypeId: config.eventTypeId,
      startTime: weekStart.toISOString(),
      endTime: new Date(end.getTime() - 1000).toISOString(),
      timeZone: browserTimeZone(),
      isTeamEvent: false,
      orgSlug: null,
    },
  };
  const res = await fetch(`/api/trpc/slots/getSchedule?input=${encodeURIComponent(JSON.stringify(input))}`, {
    headers: { "content-type": "application/json" },
  });
  if (!res.ok) throw new Error(`slots:${res.status}`);
  const data = await res.json();
  return data?.result?.data?.json?.slots ?? {};
}

export function buildGrid(
  slotsByDate: Record<string, { time: string }[]>,
  weekStart: Date,
  stepMinutes = 30
): WeekGrid {
  const now = new Date();
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(weekStart, i);
    return {
      date,
      dow: date.toLocaleDateString(undefined, { weekday: "short" }).toUpperCase(),
      label: date.toLocaleDateString(undefined, { month: "short", day: "numeric" }),
      isPast: addDays(date, 1) <= now,
    };
  });

  const all: { dayIdx: number; minutes: number; iso: string }[] = [];
  for (const times of Object.values(slotsByDate)) {
    for (const { time } of times) {
      const d = new Date(time);
      const dayIdx = Math.floor((d.getTime() - weekStart.getTime()) / 86400000);
      if (dayIdx < 0 || dayIdx > 6) continue;
      // recompute via local calendar to be DST-safe
      const localDayIdx = Math.round(
        (new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - weekStart.getTime()) / 86400000
      );
      all.push({ dayIdx: localDayIdx, minutes: d.getHours() * 60 + d.getMinutes(), iso: time });
    }
  }

  // Always render the full business day (9:00–4:30 baseline), extended to
  // cover any real slots outside it. Mostly-booked or late-in-the-day weeks
  // keep their full structure — closed times just render as closed.
  const observed = Array.from(new Set(all.map((s) => s.minutes))).sort((a, b) => a - b);
  const step = Math.max(15, stepMinutes);
  const lo = observed.length ? Math.min(observed[0], 9 * 60) : 9 * 60;
  const hi = observed.length ? Math.max(observed[observed.length - 1], 16 * 60 + 30) : 16 * 60 + 30;
  const range: number[] = [];
  for (let m = lo; m <= hi; m += step) range.push(m);
  const minuteSet = Array.from(new Set(range.concat(observed))).sort((a, b) => a - b);
  const rowOf = new Map(minuteSet.map((m, i) => [m, i]));
  const rows = minuteSet.map((m) => ({ minutes: m, label: timeLabel(m) }));

  const cells = new Map<string, GridCell>();
  for (const s of all) {
    const rowIdx = rowOf.get(s.minutes);
    if (rowIdx === undefined) continue;
    cells.set(`${s.dayIdx}:${rowIdx}`, { dayIdx: s.dayIdx, rowIdx, iso: s.iso });
  }
  return { weekStart, days, rows, cells };
}

export async function createBooking(
  config: BookingConfig,
  iso: string,
  form: { name: string; email: string; notes?: string }
): Promise<{ uid: string }> {
  const start = new Date(iso);
  const end = new Date(start.getTime() + config.length * 60000);
  const res = await fetch("/api/book/event", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      eventTypeId: config.eventTypeId,
      eventTypeSlug: config.eventTypeSlug,
      user: config.username,
      start: start.toISOString(),
      end: end.toISOString(),
      timeZone: browserTimeZone(),
      language: "en",
      metadata: {},
      responses: {
        name: form.name,
        email: form.email,
        ...(form.notes ? { notes: form.notes } : {}),
      },
    }),
  });
  if (!res.ok) {
    // never surface raw API error text to the UI
    console.error("booking failed", res.status, await res.text().catch(() => ""));
    throw new Error("booking_failed");
  }
  const data = await res.json();
  return { uid: data.uid ?? "" };
}
