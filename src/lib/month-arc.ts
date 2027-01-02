import { Horizon } from "#lib/horizon.ts";
import type { TimelineEntry } from "#lib/timeline.ts";

const DAY_MS = 24 * 60 * 60 * 1000;
const DAYS_IN_LONGEST_MONTH = 31;
const DAYS_IN_WEEK = 7;

export type Tick = {
  across: number;
  kind: "quiet" | "note" | "essay";
};

// Newest first, like the entries and the article timeline.
export const ticksOf = (
  entries: Pick<TimelineEntry, "iso" | "essay">[],
): Tick[] => {
  const written = new Map<number, Tick["kind"]>();
  for (const { iso, essay } of entries) {
    const day = Date.parse(iso);
    if (essay || !written.has(day)) written.set(day, essay ? "essay" : "note");
  }
  const newest = new Date(Math.max(...written.keys()));
  const oldest = new Date(Math.min(...written.keys()));
  const first = Date.UTC(oldest.getUTCFullYear(), oldest.getUTCMonth());
  const last = Date.UTC(newest.getUTCFullYear(), newest.getUTCMonth() + 1, 0);
  const count = (last - first) / DAY_MS + 1;
  // Joined months have too many days to tell apart on a phone.
  const step = count > DAYS_IN_LONGEST_MONTH ? DAYS_IN_WEEK : 1;

  return Array.from({ length: count }, (_, i): Tick[] => {
    const kind = written.get(last - i * DAY_MS);
    if (!kind && i % step !== 0) return [];
    return [{ across: i / (count - 1), kind: kind ?? "quiet" }];
  }).flat();
};

const SPAN = 0.94;
const GAP = 4;
const TICK_LENGTH = { quiet: 5, note: 15, essay: 19 };

export const drawMonthArc = (ticks: Tick[], width: number, drop: number) => {
  const horizon = new Horizon(width, 0, drop);
  const { radius } = horizon;
  const point = (x: number, above: number) => {
    const lean = horizon.leanAt(x);
    const upX = x + Math.sin(lean) * above;
    const upY = horizon.heightAt(x) - Math.cos(lean) * above;
    return `${upX.toFixed(1)} ${upY.toFixed(1)}`;
  };
  const draw = (kind: Tick["kind"]) =>
    ticks
      .filter((tick) => tick.kind === kind)
      .map(({ across }) => {
        const x = (width / 2) * (1 + SPAN * (2 * across - 1));
        return `M${point(x, GAP)}L${point(x, GAP + TICK_LENGTH[kind])}`;
      })
      .join("");
  return {
    arc: `M0 ${drop}A${radius.toFixed(1)} ${radius.toFixed(1)} 0 0 1 ${width} ${drop}`,
    quiet: draw("quiet"),
    notes: draw("note"),
    essays: draw("essay"),
  };
};
