import { SvelteMap } from "svelte/reactivity";

const KEY = "reading-history";

/** Whether an article has been left unopened, opened, or read to the end. */
export type ReadingStatus = "unread" | "viewed" | "read";

/** An article that's been opened. */
type Visit = {
  /** How long it's been open in front of the reader, over every visit. */
  seconds: number;
  /** When it was first read to the end, as a timestamp. */
  readAt?: number;
};

const isVisit = (value: unknown): value is Visit => {
  const { seconds, readAt } = (value ?? {}) as Partial<Visit>;
  return (
    Number.isFinite(seconds) &&
    (readAt === undefined || Number.isFinite(readAt))
  );
};

/**
 * Remembers which articles a visitor has opened and read, by their address
 * on the site (e.g. "/monads"). It's kept in their browser and never sent
 * anywhere. Without storage, it lasts until the page is closed.
 *
 * Pages are rendered ahead of time without knowing any of this, so it's
 * empty until `start` is called, once the page has started.
 */
export class ReadingHistory {
  #visits = new SvelteMap<string, Visit>();
  #storage: () => Pick<Storage, "getItem" | "setItem">;
  #canStore = true;

  /** Reading `localStorage` can throw, so it's only read when it's needed. */
  constructor(
    storage: () => Pick<Storage, "getItem" | "setItem"> = () => localStorage,
  ) {
    this.#storage = storage;
  }

  /** Loads the history, and follows changes made in other tabs. */
  start(): () => void {
    this.#load();
    const onstorage = ({ key }: StorageEvent) => {
      // There's no key when everything was cleared.
      if (key === KEY || key === null) this.#load();
    };
    window.addEventListener("storage", onstorage);
    return () => window.removeEventListener("storage", onstorage);
  }

  status(path: string): ReadingStatus {
    const visit = this.#visits.get(path);
    if (!visit) return "unread";
    return visit.readAt === undefined ? "viewed" : "read";
  }

  /** When the article was first read, if it has been. */
  readAt(path: string): Date | undefined {
    const readAt = this.#visits.get(path)?.readAt;
    return readAt === undefined ? undefined : new Date(readAt);
  }

  /** How long the article has been open, over every visit. */
  secondsSpent(path: string): number {
    return this.#visits.get(path)?.seconds ?? 0;
  }

  /** Records that an article was opened. */
  view(path: string) {
    this.#update(path, (visit) => visit);
  }

  /** Adds to how long an article has been open. */
  addTime(path: string, seconds: number) {
    this.#update(path, (visit) => ({
      ...visit,
      seconds: visit.seconds + seconds,
    }));
  }

  /** Records that an article was read. It stays read from then on. */
  finish(path: string) {
    this.#update(path, (visit) => ({ readAt: Date.now(), ...visit }));
  }

  #update(path: string, change: (visit: Visit) => Visit) {
    // Another tab may have saved something since.
    this.#load();
    this.#visits.set(path, change(this.#visits.get(path) ?? { seconds: 0 }));
    this.#save();
  }

  #load() {
    // What's stored would be missing what couldn't be saved.
    if (!this.#canStore) return;
    let saved: string | null;
    try {
      saved = this.#storage().getItem(KEY);
    } catch {
      this.#canStore = false;
      return;
    }
    const visits = parse(saved);
    for (const path of this.#visits.keys()) {
      if (!visits.has(path)) this.#visits.delete(path);
    }
    for (const [path, visit] of visits) {
      const known = this.#visits.get(path);
      if (known?.seconds !== visit.seconds || known.readAt !== visit.readAt) {
        this.#visits.set(path, visit);
      }
    }
  }

  #save() {
    if (!this.#canStore) return;
    try {
      this.#storage().setItem(
        KEY,
        JSON.stringify(Object.fromEntries(this.#visits)),
      );
    } catch {
      this.#canStore = false;
    }
  }
}

/** Reads what was stored, leaving out anything that isn't a visit. */
const parse = (saved: string | null): Map<string, Visit> => {
  try {
    return new Map(
      Object.entries<unknown>(JSON.parse(saved ?? "{}") ?? {}).filter(
        (entry): entry is [string, Visit] => isVisit(entry[1]),
      ),
    );
  } catch {
    return new Map();
  }
};

/** The visitor's history on this site. */
export const readingHistory = new ReadingHistory();
