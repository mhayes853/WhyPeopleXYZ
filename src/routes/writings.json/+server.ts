import { json } from "@sveltejs/kit";
import { getWritings } from "#lib/server/writings.ts";
import { toMark } from "#lib/timeline.ts";
import type { RequestHandler } from "./$types";

// The timeline below each article shows everything written, so it's kept in
// a file of its own rather than repeated in every article's page.
export const prerender = true;

export const GET: RequestHandler = () => json(getWritings().map(toMark));
