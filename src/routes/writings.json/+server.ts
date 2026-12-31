import { json } from "@sveltejs/kit";
import { getWritingsNewestFirst } from "#lib/server/writings.ts";
import { toMark } from "#lib/timeline.ts";
import type { RequestHandler } from "./$types";

// The timeline below each article shows everything written, which would
// otherwise be repeated in every article's page.
export const prerender = true;

export const GET: RequestHandler = () => json(getWritingsNewestFirst().map(toMark));
