import { describe, expect, it } from "vitest";
import { scatter } from "./scatter";

const addresses = Array.from({ length: 200 }, (_, i) => `/global-notes/${i}`);

describe("scatter", () => {
  it("gives the same spots every time", () => {
    expect(scatter(addresses)).toEqual(scatter([...addresses]));
  });

  it("leaves older notes in place when a new one is published", () => {
    expect(scatter(["/global-notes/new", ...addresses]).slice(1)).toEqual(
      scatter(addresses),
    );
  });

  it("uses the whole column, without lining up neighbors", () => {
    const across = scatter(addresses).map((spot) => spot.across);
    expect(Math.min(...across)).toBeLessThan(0.05);
    expect(Math.max(...across)).toBeGreaterThan(0.95);
    for (let i = 1; i < across.length; i++) {
      expect(Math.abs(across[i] - across[i - 1])).toBeGreaterThanOrEqual(0.24);
    }
  });
});
