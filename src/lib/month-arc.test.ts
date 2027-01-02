import { describe, expect, it } from "vitest";
import { MonthArc, drawBeam, ticksOf, type Tick } from "./month-arc";

const essay = { subtitle: "Why", theme: "Swift Bits" };

describe("ticksOf", () => {
  it("has a tick for each day, newest first", () => {
    const ticks = ticksOf([{ iso: "2026-02-28" }, { iso: "2026-02-01" }]);
    expect(ticks).toHaveLength(28);
    expect(ticks[0]).toEqual({ iso: "2026-02-28", across: 0, kind: "note" });
    expect(ticks[27]).toEqual({ iso: "2026-02-01", across: 1, kind: "note" });
    expect(ticks.filter(({ kind }) => kind === "quiet")).toHaveLength(26);
  });

  it("marks a day with an essay as one, whatever else was written", () => {
    const note = { iso: "2026-01-31" };
    for (const entries of [[{ ...note, essay }, note], [note, { ...note, essay }]]) {
      expect(ticksOf(entries)[0].kind).toBe("essay");
    }
  });

  it("thins joined months to a tick a week, but keeps every written day", () => {
    const ticks = ticksOf([
      { iso: "2025-10-10", essay },
      { iso: "2025-06-07", essay },
    ]);
    const written = ticks.filter(({ kind }) => kind === "essay");
    expect(written.map(({ across }) => across)).toEqual([21 / 152, 146 / 152]);
    expect(ticks.length).toBeLessThan(31);
  });
});

describe("MonthArc", () => {
  const arc = new MonthArc(736, 76);
  const tick = (across: number, kind: Tick["kind"]) => ({
    iso: `at ${across}`,
    across,
    kind,
  });

  it("stands ticks on the arc", () => {
    expect(arc.draw([tick(0.5, "note")])).toBe("M368.0 -4.0L368.0 -19.0");
    expect(arc.draw([tick(0, "quiet"), tick(1, "quiet")]).match(/M/g)).toHaveLength(2);
  });

  it("knows the band around the ticks, which follows the arc", () => {
    expect(arc.isByTicks({ x: 368, y: -20 })).toBe(true);
    expect(arc.isByTicks({ x: 368, y: 40 })).toBe(false);
    expect(arc.isByTicks({ x: 20, y: 40 })).toBe(true);
    expect(arc.isByTicks({ x: 20, y: -20 })).toBe(false);
  });

  it("finds the nearest written day within reach", () => {
    const ticks = [tick(0.4, "note"), tick(0.5, "quiet"), tick(0.6, "essay")];
    const essay = arc.footOf(ticks[2]);
    expect(arc.nearestWritten(ticks, 380, Infinity)).toBe(ticks[2]);
    expect(arc.nearestWritten(ticks, essay.x - 10, 15)).toBe(ticks[2]);
    expect(arc.nearestWritten(ticks, essay.x - 20, 15)).toBeUndefined();
  });
});

describe("drawBeam", () => {
  it("leaves along the tick and lands from above", () => {
    const foot = { x: 100, y: 10, upX: 0, upY: -1 };
    expect(drawBeam(foot, { x: 300, y: 110 })).toBe(
      "M100.0 10.0C100.0 65.0 300.0 55.0 300.0 110.0",
    );
    expect(drawBeam(foot, { x: 300, y: 3010 })).toContain("C100.0 270.0 300.0 2750.0");
  });
});
