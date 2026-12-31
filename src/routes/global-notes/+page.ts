import { redirect } from "@sveltejs/kit";
import type { PageLoad } from "./$types";

// Global notes are now part of the home page's timeline. Netlify serves a real
// 301 via `static/_redirects`, which keeps the anchor in links like
// `/global-notes#some-note`, and this is the fallback for anywhere else the
// static build is served.
export const prerender = true;

export const load: PageLoad = () => {
  redirect(301, "/");
};
