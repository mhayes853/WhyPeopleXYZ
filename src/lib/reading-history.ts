import { SvelteMap } from "svelte/reactivity";

const KEY = "reading-history";

export type ReadingStatus = "unread" | "viewed" | "read";

type Visit = {
  seconds: number;
  readAt?: number;
};

const isVisit = (value: unknown): value is Visit => {
  const { seconds, readAt } = (value ?? {}) as Partial<Visit>;
  return (
    Number.isFinite(seconds) &&
    (readAt === undefined || Number.isFinite(readAt))
  );
};

// Pages are rendered ahead of time without knowing any of this, so it's empty
// until `start` is called. It's never sent anywhere.
export class ReadingHistory {
  #visits = new SvelteMap<string, Visit>();
  #storage: () => Pick<Storage, "getItem" | "setItem">;
  #canStore = true;

  // Reading `localStorage` can throw, so it's only read when it's needed.
  constructor(
    storage: () => Pick<Storage, "getItem" | "setItem"> = () => localStorage,
  ) {
    this.#storage = storage;
  }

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

  readAt(path: string): Date | undefined {
    const readAt = this.#visits.get(path)?.readAt;
    return readAt === undefined ? undefined : new Date(readAt);
  }

  secondsSpent(path: string): number {
    return this.#visits.get(path)?.seconds ?? 0;
  }

  view(path: string) {
    this.#update(path, (visit) => visit);
  }

  addTime(path: string, seconds: number) {
    this.#update(path, (visit) => ({
      ...visit,
      seconds: visit.seconds + seconds,
    }));
  }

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
    const visits = parseVisits(saved);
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

const parseVisits = (saved: string | null): Map<string, Visit> => {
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

export const readingHistory = new ReadingHistory();
