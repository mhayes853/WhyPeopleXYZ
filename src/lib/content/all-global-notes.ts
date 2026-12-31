// Only for server code: a page that imports this pulls every note into its
// bundle.
import { slugFromPath, type GlobalNoteModule } from "./global-notes";

export const allGlobalNotes: Record<string, GlobalNoteModule> =
  Object.fromEntries(
    Object.entries(
      import.meta.glob<GlobalNoteModule>("./global-notes/*.svelte", {
        eager: true,
      }),
    ).map(([path, module]) => [slugFromPath(path), module]),
  );
