import type { PageMetadata } from "#lib/content/pages.ts";

declare global {
  namespace App {
    interface PageData {
      metadata?: PageMetadata;
    }
  }
}

export {};
