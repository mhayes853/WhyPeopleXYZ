/**
 * Light and dark: by night the site floats in deep space, and by day it
 * looks out over a city from a hilltop. Until a visitor picks one, it
 * follows their system's setting. A script in app.html sets
 * `data-theme` on <html> before the page paints, so it never flashes the
 * wrong one, and styles follow it through the `light:` variant. This module
 * takes it from there.
 */

import { prefersReducedMotion } from "#lib/motion.ts";

export type Theme = "light" | "dark";

const KEY = "theme";
const systemQuery = "(prefers-color-scheme: light)";

const fromSystem = (): Theme =>
  matchMedia(systemQuery).matches ? "light" : "dark";

const stored = (): Theme | null => {
  try {
    const value = localStorage.getItem(KEY);
    return value === "light" || value === "dark" ? value : null;
  } catch {
    return null;
  }
};

const initial = (): Theme => {
  if (typeof document === "undefined") return "dark";
  const set = document.documentElement.dataset.theme;
  return set === "light" || set === "dark" ? set : fromSystem();
};

let current = $state<Theme>(initial());
// The page was rendered ahead of time without knowing the visitor's look,
// so anything that differs between them waits until the page has started.
let started = $state(false);

const apply = (theme: Theme) => {
  current = theme;
  document.documentElement.dataset.theme = theme;
};

if (typeof window !== "undefined") {
  // Until a visitor picks, follow the system as it changes.
  matchMedia(systemQuery).addEventListener("change", () => {
    if (!stored()) apply(fromSystem());
  });
}

/**
 * Plays between the two looks: `cover` hides the screen and resolves once
 * it's hidden, and `reveal` shows it again. Set by the layout.
 */
let passage:
  | { cover: () => Promise<void>; reveal: () => Promise<void> }
  | undefined;
let switching = false;

export const theme = {
  /** The look in use, once the page has started; until then, `undefined`. */
  get current() {
    return started ? current : undefined;
  },
  /** Called by the layout once it's mounted. */
  start() {
    started = true;
  },
  set passage(value: typeof passage) {
    passage = value;
  },
};

/** Switches to the other look, and remembers the choice. */
export const toggleTheme = async () => {
  // The veil intercepts clicks, but the focused button can still receive
  // keyboard input. Let the current transition finish before replaying it.
  if (switching) return;
  const next: Theme = current === "dark" ? "light" : "dark";
  try {
    localStorage.setItem(KEY, next);
  } catch {
    // Not remembered, but it still switches.
  }
  const still = prefersReducedMotion();
  if (!passage || still) {
    apply(next);
    return;
  }
  switching = true;
  try {
    await passage.cover();
    apply(next);
    await passage.reveal();
  } finally {
    switching = false;
  }
};
