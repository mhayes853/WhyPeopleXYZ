/**
 * Lets a background that is still drawing itself after a page change hold
 * back the light between pages (Radiance.svelte), so the light fades out
 * over the finished scene rather than one that pops in or stutters.
 */

const pending = new Set<Promise<unknown>>();

/** Holds the light back until `work` settles. */
export const holdUntil = (work: Promise<unknown>) => {
  pending.add(work);
  const release = () => pending.delete(work);
  work.then(release, release);
};

/** Resolves once nothing is held, or after `timeout` milliseconds. */
export const settled = (timeout: number) =>
  Promise.race([
    Promise.allSettled([...pending]),
    new Promise((resolve) => setTimeout(resolve, timeout)),
  ]).then(() => {});
