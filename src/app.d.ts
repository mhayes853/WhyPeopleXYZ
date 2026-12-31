import type { PageMetadata } from "#lib/content/pages.ts";

// See https://svelte.dev/docs/kit/types#app.d.ts
declare global {
  namespace App {
    interface PageData {
      /** What a standalone page says about itself. */
      metadata?: PageMetadata;
    }
  }
}

export {};
