import { getWritingsNewestFirst } from "#lib/server/writings.ts";
import { buildTimeline } from "#lib/timeline.ts";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = () => ({
  timeline: buildTimeline(getWritingsNewestFirst()),
});
