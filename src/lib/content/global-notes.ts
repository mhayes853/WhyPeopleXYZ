import type { Component } from "svelte";

export type GlobalNoteMetadata = {
  title: string;
  date: string;
  // Older notes' anchors predate their file names, and `/global-notes#<anchor>`
  // links, which redirect to the home page, have to keep working.
  anchor?: string;
};

export type GlobalNoteModule = {
  default: Component;
  metadata: GlobalNoteMetadata;
};

export type GlobalNoteSummary = GlobalNoteMetadata & {
  slug: string;
  anchor: string;
  timestamp: number;
  readingMinutes: number;
  excerpt: string;
};

const PREFIX = "./global-notes/";

export const slugFromPath = (path: string) =>
  path.slice(path.lastIndexOf("/") + 1, -".svelte".length);

const loaders = Object.fromEntries(
  Object.entries(import.meta.glob<GlobalNoteModule>("./global-notes/*.svelte")).map(
    ([path, load]) => [path.slice(PREFIX.length, -".svelte".length), load],
  ),
);

export const globalNotePath = (slug: string) => `/global-notes/${slug}`;

export const globalNoteSlugs = Object.keys(loaders);

export const loadGlobalNote = (
  slug: string,
): Promise<GlobalNoteModule> | undefined => loaders[slug]?.();
