import { END, NOON, START, STEP } from "./daylight.ts";

// Minutes after midnight, independent of the light/dark preference.
// Keep the most recent fixed time when switching back to Automatic.
const KEY = "scene-time";

function read() {
  if (typeof window !== "undefined") {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? "null");
      if (
        typeof saved?.automatic === "boolean" &&
        Number.isInteger(saved.minutes) &&
        saved.minutes >= START &&
        saved.minutes <= END &&
        saved.minutes % STEP === 0
      ) {
        return { automatic: saved.automatic, minutes: Number(saved.minutes) };
      }
    } catch {
      // Storage may be unavailable or the saved value invalid.
    }
  }
  return { automatic: true, minutes: NOON };
}

let preference = $state(read());
let now = $state(new Date());

function save(automatic: boolean, minutes: number) {
  preference = { automatic, minutes };
  try {
    localStorage.setItem(KEY, JSON.stringify(preference));
  } catch {
    // The preference still works for this visit.
  }
}

export const sceneTime = {
  get now() {
    return now;
  },
  get automatic() {
    return preference.automatic;
  },
  get minutes() {
    return preference.minutes;
  },
  setAutomatic(automatic: boolean) {
    if (automatic) now = new Date();
    save(automatic, preference.minutes);
  },
  setFixed(minutes: number) {
    save(false, minutes);
  },
  // Mounted once with the light-mode background, across page navigations.
  followClock() {
    let timer: number;
    const update = () => {
      clearTimeout(timer);
      if (document.hidden) return;
      now = new Date();
      timer = window.setTimeout(update, 60_000 - (now.getTime() % 60_000));
    };
    update();
    document.addEventListener("visibilitychange", update);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", update);
    };
  },
};
