import { describe, expect, it } from "vitest";
import { drawMonthArc, ticksOf } from "./month-arc";

const essay = { subtitle: "Why", theme: "Swift Bits" };

describe("ticksOf", () => {
  it("has a tick for each day, newest first", () => {
    const ticks = ticksOf([{ iso: "2026-02-28" }, { iso: "2026-02-01" }]);
    expect(ticks).toHaveLength(28);
    expect(ticks[0]).toEqual({ across: 0, kind: "note" });
    expect(ticks[27]).toEqual({ across: 1, kind: "note" });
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

describe("drawMonthArc", () => {
  it("draws each kind of tick apart, standing on the arc", () => {
    const drawn = drawMonthArc(
      [
        { across: 0, kind: "quiet" },
        { across: 0.5, kind: "note" },
        { across: 1, kind: "quiet" },
      ],
      736,
      76,
    );
    expect(drawn.notes).toBe("M368.0 -4.0L368.0 -19.0");
    expect(drawn.quiet.match(/M/g)).toHaveLength(2);
    expect(drawn.essays).toBe("");
  });
});
