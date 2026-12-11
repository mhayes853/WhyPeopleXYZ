import { redirect } from "@sveltejs/kit";
import type { PageLoad } from "./$types";

// The "now" page was folded into "about". Netlify serves a real 301 via
// `static/_redirects`; this prerenders a fallback redirect page for anywhere
// else the static build is served.
export const prerender = true;

export const load: PageLoad = () => {
  redirect(301, "/about");
};
