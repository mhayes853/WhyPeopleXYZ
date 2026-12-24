/** Where a note sits on the timeline. */
export type Spot = {
  /** How far across the column, from 0 (left) to 1 (right). */
  across: number;
  /** How much of the usual range of space is left above it, from 0 to 1. */
  above: number;
};

// The least two notes in a row differ by, as a fraction of the column, so
// chance never lines them up.
const MIN_STEP = 0.24;

/** A repeatable random number in [0, 1) from a string (FNV-1a, mixed). */
const random = (text: string) => {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  }
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
  return ((hash ^ (hash >>> 16)) >>> 0) / 2 ** 32;
};

/**
 * Scatters notes down the timeline at random, given each one's address,
 * newest first. The spots depend only on a note's address and the notes
 * older than it, so they're the same on every visit, and publishing a note
 * doesn't move the others.
 */
export const scatter = (addresses: string[]): Spot[] => {
  const spots: Spot[] = [];
  let previous = Infinity;
  for (const address of addresses.toReversed()) {
    let across = random(address);
    for (let i = 1; Math.abs(across - previous) < MIN_STEP; i++) {
      across = random(`${address} ${i}`);
    }
    previous = across;
    spots.push({ across, above: random(`${address} above`) });
  }
  return spots.reverse();
};
