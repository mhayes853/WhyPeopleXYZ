import { Horizon } from "#lib/horizon.ts";
import type { TimelineEntry } from "#lib/timeline.ts";

const DAY_MS = 24 * 60 * 60 * 1000;
const DAYS_IN_LONGEST_MONTH = 31;
const DAYS_IN_WEEK = 7;

export type Tick = {
  iso: string;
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
    const day = last - i * DAY_MS;
    const kind = written.get(day);
    if (!kind && i % step !== 0) return [];
    const iso = new Date(day).toISOString().slice(0, 10);
    return [{ iso, across: i / (count - 1), kind: kind ?? "quiet" }];
  }).flat();
};

const SPAN = 0.94;
const GAP = 4;
const TICK_LENGTH = { quiet: 5, note: 15, essay: 19 };
const POINTABLE_BELOW = 20;
const POINTABLE_ABOVE = 46;

type Point = { x: number; y: number };

// Where a tick meets the arc, and the way it stands up from there.
export type Foot = Point & { upX: number; upY: number };

const svgPoint = ({ x, y }: Point) => `${x.toFixed(1)} ${y.toFixed(1)}`;
const along = ({ x, y, upX, upY }: Foot, distance: number): Point => ({
  x: x + upX * distance,
  y: y + upY * distance,
});

export class MonthArc {
  readonly width: number;
  readonly drop: number;
  #horizon: Horizon;

  constructor(width: number, drop: number) {
    this.width = width;
    this.drop = drop;
    this.#horizon = new Horizon(width, 0, drop);
  }

  get line(): string {
    const { width, drop } = this;
    const radius = this.#horizon.radius.toFixed(1);
    return `M0 ${drop}A${radius} ${radius} 0 0 1 ${width} ${drop}`;
  }

  isByTicks({ x, y }: Point): boolean {
    const above = this.#horizon.heightAt(x) - y;
    return above > -POINTABLE_BELOW && above < POINTABLE_ABOVE;
  }

  #footAt(x: number): Foot {
    const lean = this.#horizon.leanAt(x);
    return {
      x,
      y: this.#horizon.heightAt(x),
      upX: Math.sin(lean),
      upY: -Math.cos(lean),
    };
  }

  footOf({ across }: Tick): Foot {
    return this.#footAt((this.width / 2) * (1 + SPAN * (2 * across - 1)));
  }

  // The end of a tick that's nearest to the arc.
  bottomOf(tick: Tick): Point {
    return along(this.footOf(tick), GAP);
  }

  draw(ticks: Tick[]): string {
    return ticks
      .map((tick) => {
        const top = along(this.footOf(tick), GAP + TICK_LENGTH[tick.kind]);
        return `M${svgPoint(this.bottomOf(tick))}L${svgPoint(top)}`;
      })
      .join("");
  }

  nearestWritten(ticks: Tick[], x: number, reach: number): Tick | undefined {
    let nearest: Tick | undefined;
    for (const tick of ticks) {
      if (tick.kind === "quiet") continue;
      // Ticks lean outward, so their middle is what a pointer aims for.
      const middle = along(this.footOf(tick), GAP + TICK_LENGTH[tick.kind] / 2);
      const distance = Math.abs(middle.x - x);
      if (distance > reach) continue;
      reach = distance;
      nearest = tick;
    }
    return nearest;
  }
}

const MAX_BEND = 260;

// It leaves straight down from the tick, and lands from straight above.
export const drawBeam = (from: Foot, to: Point): string => {
  const bend = Math.min((to.y - from.y) * 0.55, MAX_BEND);
  const leaving = along(from, -bend);
  const landing = { x: to.x, y: to.y - bend };
  return `M${svgPoint(from)}C${svgPoint(leaving)} ${svgPoint(landing)} ${svgPoint(to)}`;
};
