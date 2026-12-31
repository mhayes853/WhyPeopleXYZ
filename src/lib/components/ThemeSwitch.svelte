<script lang="ts">
  import { theme, toggleTheme, type Theme } from "#lib/theme.svelte.ts";
  import { prefersReducedMotion } from "#lib/motion.ts";

  // Matches `--slide` below.
  const SLIDE_MS = 450;

  const fades =
    "transition-opacity duration-(--slide) motion-reduce:transition-none";
  const fadesIn = `${fades} opacity-(--night-to-day)`;
  const fadesOut = `${fades} opacity-[calc(1-var(--night-to-day))]`;
  const drifts =
    "[transition:translate_var(--slide)_ease-out,opacity_var(--slide)] motion-reduce:transition-none";
  const ring =
    "absolute top-[37%] left-[-14%] h-[26%] w-[128%] -rotate-18 rounded-[50%] border-[1.5px] ring";

  let heading = $state<Theme>();

  const flip = async () => {
    if (heading || theme.current === undefined) return;
    heading = theme.current === "dark" ? "light" : "dark";
    try {
      if (!prefersReducedMotion()) {
        // The burst of light that changes the look hides the switch, so the
        // switch plays its own change first.
        await new Promise((done) => setTimeout(done, SLIDE_MS));
      }
      await toggleTheme();
    } finally {
      heading = undefined;
    }
  };
</script>

<button
  type="button"
  role="switch"
  class="switch group relative -my-1 h-8 w-[3.9rem] shrink-0 cursor-pointer rounded-full border border-(--edge) bg-transparent p-0 shadow-[0_0_0.9rem_var(--halo),0_0_0_1px_var(--rim)] [transition:border-color_200ms,box-shadow_var(--slide)] hover:border-accent/70 motion-reduce:transition-none"
  data-heading={heading}
  aria-label="Daytime"
  aria-checked={theme.current === undefined
    ? undefined
    : (heading ?? theme.current) === "light"}
  title="Night or day"
  onclick={flip}
>
  <span
    class="absolute inset-0 overflow-hidden rounded-[inherit]"
    aria-hidden="true"
  >
    <span class="night absolute inset-0 rounded-[inherit] {fadesOut}">
      <span
        class="stars absolute top-0 left-0 size-px translate-x-[calc(var(--night-to-day)*0.9rem)] rounded-full after:absolute after:top-1 after:left-[47px] after:size-0.5 after:rounded-full after:bg-white after:shadow-[0_0_3px_1px_rgb(255_255_255/0.6)] {drifts} opacity-[calc(1-var(--night-to-day))]"
      ></span>
    </span>
    <span
      class="absolute inset-0 rounded-[inherit] bg-[linear-gradient(180deg,#2f66c0,#86aee6_55%,#f6e3da)] shadow-[inset_0_1px_3px_rgb(20_40_90/0.35)] {fadesIn}"
    >
      <span
        class="absolute bottom-[5px] left-[5px] h-[5px] w-[9px] translate-x-[calc((var(--night-to-day)-1)*0.9rem)] rounded-full bg-[#fffaf2] opacity-(--night-to-day) shadow-[5px_-2px_0_1px_#fffaf2,14px_3px_0_-1px_rgb(255_250_242/0.8)] {drifts}"
      ></span>
    </span>
  </span>
  <span
    class="absolute top-1/2 left-[0.2rem] size-6 translate-x-[calc(var(--night-to-day)*var(--travel))] -translate-y-1/2 transition-[translate] duration-(--slide) ease-[cubic-bezier(0.5,1.4,0.5,1)] group-hover:translate-x-[calc(var(--night-to-day)*(var(--travel)-0.3rem)+0.15rem)] motion-reduce:transition-none"
    aria-hidden="true"
  >
    <span class="{ring} border-[rgb(216_200_176/0.55)] {fadesOut}"></span>
    <span
      class="planet absolute inset-0 rounded-full shadow-[0_0_0.5rem_rgb(122_178_255/0.55)] {fadesOut}"
    ></span>
    <span
      class="{ring} border-transparent border-b-[rgb(230_214_190/0.95)] {fadesOut}"
    ></span>
    <span
      class="absolute inset-0 rounded-full bg-[radial-gradient(circle_at_38%_36%,#fffbea,#ffd873_55%,#ffb43c)] shadow-[0_0_0.6rem_0.1rem_rgb(255_196_92/0.75),0_0_1.4rem_0.3rem_rgb(255_225_170/0.35)] {fadesIn}"
    ></span>
  </span>
</button>

<style>
  .switch {
    --night-to-day: 0;
    --travel: 1.75rem;
    --slide: 450ms;
    --edge: rgb(157 125 255 / 0.45);
    --halo: rgb(157 125 255 / 0.28);
    --rim: rgb(5 6 13 / 0.6);
  }
  /* In CSS, so it's right before the page has started. */
  :global([data-theme="light"]) .switch:not([data-heading="dark"]),
  .switch[data-heading="light"] {
    --night-to-day: 1;
    --edge: rgb(30 45 90 / 0.22);
    --halo: rgb(255 196 92 / 0.3);
    --rim: rgb(255 255 255 / 0.35);
  }

  .night {
    background:
      radial-gradient(
        circle at 80% 120%,
        rgb(150 70 210 / 0.85),
        transparent 65%
      ),
      radial-gradient(circle at 50% -50%, rgb(30 100 180 / 0.8), transparent 65%),
      #12102e;
    box-shadow:
      inset 0 1px 0 rgb(255 255 255 / 0.1),
      inset 0 -2px 4px rgb(0 0 0 / 0.35);
  }

  .stars {
    box-shadow:
      34px 7px rgb(255 255 255 / 0.95),
      45px 18px rgb(255 255 255 / 0.7),
      52px 9px rgb(255 255 255 / 0.8),
      40px 24px rgb(255 255 255 / 0.5),
      28px 20px rgb(255 255 255 / 0.6),
      56px 22px rgb(200 210 255 / 0.7);
  }

  .planet {
    background:
      radial-gradient(
        circle at 30% 28%,
        transparent 45%,
        rgb(8 6 24 / 0.75) 100%
      ),
      linear-gradient(
        160deg,
        #f3e5cc 0 20%,
        #b98762 20% 28%,
        #ead6b8 28% 44%,
        #d0996b 44% 52%,
        #efdfc5 52% 68%,
        #a8775a 68% 76%,
        #e6d1b1 76%
      );
  }
</style>
