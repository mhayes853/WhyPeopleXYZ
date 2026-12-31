// The light between night and day waits for this work, so that it fades out
// over a finished scene rather than one that pops in or stutters.

const pending = new Set<Promise<unknown>>();

export const holdLightUntil = (work: Promise<unknown>) => {
  pending.add(work);
  const release = () => pending.delete(work);
  work.then(release, release);
};

export const settled = (timeoutMs: number) =>
  Promise.race([
    Promise.allSettled([...pending]),
    new Promise((resolve) => setTimeout(resolve, timeoutMs)),
  ]).then(() => {});
