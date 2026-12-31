import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ReadingHistory } from "./reading-history";

const KEY = "reading-history";

class FakeStorage {
  readonly values = new Map<string, string>();

  constructor(saved?: string) {
    if (saved !== undefined) this.values.set(KEY, saved);
  }

  getItem(key: string) {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string) {
    this.values.set(key, value);
  }
}

let page: EventTarget;

beforeEach(() => {
  page = new EventTarget();
  vi.stubGlobal("window", page);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const open = (storage: FakeStorage) => {
  const history = new ReadingHistory(() => storage);
  history.start();
  return history;
};

/** What the browser tells a tab when another one changes the storage. */
const changedElsewhere = (key: string | null) =>
  page.dispatchEvent(Object.assign(new Event("storage"), { key }));

describe("ReadingHistory", () => {
  it("goes from unread to viewed to read", () => {
    const history = open(new FakeStorage());
    expect(history.status("/monads")).toBe("unread");
    history.view("/monads");
    expect(history.status("/monads")).toBe("viewed");
    history.finish("/monads");
    expect(history.status("/monads")).toBe("read");
    expect(history.status("/root")).toBe("unread");
  });

  it("stays read, from when it was first read", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 12));
    const history = open(new FakeStorage());
    history.finish("/monads");
    vi.setSystemTime(new Date(2026, 11, 27));
    history.view("/monads");
    history.addTime("/monads", 30);
    history.finish("/monads");
    expect(history.status("/monads")).toBe("read");
    expect(history.readAt("/monads")).toEqual(new Date(2026, 11, 12));
  });

  it("remembers across visits and adds up the time spent", () => {
    const storage = new FakeStorage();
    open(storage).addTime("/monads", 40);
    const later = open(storage);
    expect(later.status("/monads")).toBe("viewed");
    later.addTime("/monads", 25);
    expect(open(storage).secondsSpent("/monads")).toBe(65);
  });

  it("is empty until it's started", () => {
    const storage = new FakeStorage();
    open(storage).finish("/monads");
    const history = new ReadingHistory(() => storage);
    expect(history.status("/monads")).toBe("unread");
    history.start();
    expect(history.status("/monads")).toBe("read");
  });

  it("keeps what other tabs saved in the meantime", () => {
    const storage = new FakeStorage();
    const [a, b] = [open(storage), open(storage)];
    a.finish("/monads");
    b.view("/root");
    const later = open(storage);
    expect(later.status("/monads")).toBe("read");
    expect(later.status("/root")).toBe("viewed");
  });

  it("follows other tabs until it's stopped", () => {
    const storage = new FakeStorage();
    const history = new ReadingHistory(() => storage);
    const stop = history.start();
    open(storage).finish("/monads");
    changedElsewhere("theme");
    expect(history.status("/monads")).toBe("unread");
    changedElsewhere(KEY);
    expect(history.status("/monads")).toBe("read");
    storage.values.clear();
    changedElsewhere(null);
    expect(history.status("/monads")).toBe("unread");
    stop();
    open(storage).finish("/monads");
    changedElsewhere(KEY);
    expect(history.status("/monads")).toBe("unread");
  });

  it.each(["not json", "null", "[1]", '"text"', '{"/monads":{"seconds":"9"}}'])(
    "ignores %s in storage",
    (saved) => {
      const history = open(new FakeStorage(saved));
      expect(history.status("/monads")).toBe("unread");
      history.view("/monads");
      expect(history.status("/monads")).toBe("viewed");
    },
  );

  it("keeps the valid visits beside invalid ones", () => {
    const history = open(
      new FakeStorage('{"/a":null,"/b":{"seconds":5},"/c":{"seconds":1,"readAt":"x"}}'),
    );
    expect(["/a", "/b", "/c"].map((path) => history.status(path))).toEqual([
      "unread",
      "viewed",
      "unread",
    ]);
  });

  it("still works for this visit when saving or storage is blocked", () => {
    const full = new FakeStorage();
    full.setItem = () => {
      throw new Error("Full");
    };
    const blocked = () => {
      throw new Error("Blocked");
    };
    for (const history of [open(full), new ReadingHistory(blocked)]) {
      history.view("/root");
      history.finish("/monads");
      expect(history.status("/root")).toBe("viewed");
      expect(history.status("/monads")).toBe("read");
    }
  });
});
