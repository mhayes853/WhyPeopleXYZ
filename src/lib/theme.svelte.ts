import { prefersReducedMotion } from "#lib/motion.ts";

export type Theme = "light" | "dark";

const KEY = "theme";
const systemQuery = "(prefers-color-scheme: light)";

const systemTheme = (): Theme =>
  matchMedia(systemQuery).matches ? "light" : "dark";

const chosenTheme = (): Theme | null => {
  try {
    const value = localStorage.getItem(KEY);
    return value === "light" || value === "dark" ? value : null;
  } catch {
    return null;
  }
};

const initialTheme = (): Theme => {
  if (typeof document === "undefined") return "dark";
  const set = document.documentElement.dataset.theme;
  return set === "light" || set === "dark" ? set : systemTheme();
};

let current = $state<Theme>(initialTheme());
// The page was rendered ahead of time without knowing the visitor's look,
// so anything that differs between them waits until the page has started.
let started = $state(false);

const apply = (theme: Theme) => {
  current = theme;
  document.documentElement.dataset.theme = theme;
};

if (typeof window !== "undefined") {
  matchMedia(systemQuery).addEventListener("change", () => {
    if (!chosenTheme()) apply(systemTheme());
  });
}

let passage:
  | { cover: () => Promise<void>; reveal: () => Promise<void> }
  | undefined;
let switching = false;

export const theme = {
  get current() {
    return started ? current : undefined;
  },
  start() {
    started = true;
  },
  set passage(value: typeof passage) {
    passage = value;
  },
};

export const toggleTheme = async () => {
  // The veil intercepts clicks, but the focused button can still receive
  // keyboard input.
  if (switching) return;
  const next: Theme = current === "dark" ? "light" : "dark";
  try {
    localStorage.setItem(KEY, next);
  } catch {
    // It still switches, even if it isn't remembered.
  }
  if (!passage || prefersReducedMotion()) {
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
