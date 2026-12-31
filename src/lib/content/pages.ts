import type { Component } from "svelte";
import type { NavLinkName } from "../components/nav";

export type PageMetadata = {
  title: string;
  description: string;
  nav: NavLinkName[];
  progressBar?: boolean;
  planet?: boolean;
  tracksReading?: boolean;
};

export type PageModule = { default: Component; metadata: PageMetadata };

const PREFIX = "./pages/";

const loaders = Object.fromEntries(
  Object.entries(import.meta.glob<PageModule>("./pages/*.svelte")).map(
    ([path, load]) => [path.slice(PREFIX.length, -".svelte".length), load],
  ),
);

export const pageSlugs = Object.keys(loaders).sort();

export const loadPage = (slug: string): Promise<PageModule> | undefined =>
  loaders[slug]?.();
