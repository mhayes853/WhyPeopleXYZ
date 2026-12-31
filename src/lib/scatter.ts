export type Spot = {
  across: number;
  spaceAbove: number;
};

// Chance would line up neighboring notes now and then.
const MIN_STEP = 0.24;

const randomFrom = (text: string) => {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  }
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
  return ((hash ^ (hash >>> 16)) >>> 0) / 2 ** 32;
};

// Each spot depends only on a note's address and the notes older than it, so
// publishing one doesn't move the others.
export const scatter = (newestFirst: string[]): Spot[] => {
  const spots: Spot[] = [];
  let previous = Infinity;
  for (const address of newestFirst.toReversed()) {
    let across = randomFrom(address);
    for (let i = 1; Math.abs(across - previous) < MIN_STEP; i++) {
      across = randomFrom(`${address} ${i}`);
    }
    previous = across;
    spots.push({ across, spaceAbove: randomFrom(`${address} above`) });
  }
  return spots.reverse();
};
