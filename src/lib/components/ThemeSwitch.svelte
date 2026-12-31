<!--
  @component
  The switch between night and day, drawn as a tiny window onto the site's
  two skies: by night the nebula, stars and the ringed gas giant; by day
  the hazy blue sky, clouds and the sun. Which one shows is set in CSS from
  `data-theme`, so it's right before the page has started.

  The burst of light that changes the look hides the whole page, switch
  included, so the switch plays its own change first: the knob slides
  across while one sky gives way to the other, and then the burst begins.
-->
<script lang="ts">
  import { theme, toggleTheme, type Theme } from "#lib/theme.svelte.ts";
  import { prefersReducedMotion } from "#lib/motion.ts";

  // How long the knob takes to cross; matches `--slide` below.
  const SLIDE = 450;

  // While the switch plays its change, the look it's heading to.
  let heading = $state<Theme>();

  const flip = async () => {
    if (heading || theme.current === undefined) return;
    heading = theme.current === "dark" ? "light" : "dark";
    try {
      if (!prefersReducedMotion()) {
        await new Promise((done) => setTimeout(done, SLIDE));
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
  class="switch"
  data-heading={heading}
  aria-label="Daytime"
  aria-checked={theme.current === undefined
    ? undefined
    : (heading ?? theme.current) === "light"}
  title="Night or day"
  onclick={flip}
>
  <span class="sky" aria-hidden="true">
    <span class="night"><span class="stars"></span></span>
    <span class="day"><span class="clouds"></span></span>
  </span>
  <span class="knob" aria-hidden="true">
    <span class="ring back"></span>
    <span class="planet"></span>
    <span class="ring front"></span>
    <span class="sun"></span>
  </span>
</button>

<style>
  .switch {
    --travel: 1.75rem;
    --slide: 450ms;
    position: relative;
    flex-shrink: 0;
    width: 3.9rem;
    height: 2rem;
    margin-block: -0.25rem;
    padding: 0;
    border: 1px solid rgb(157 125 255 / 0.45);
    border-radius: 999px;
    background: none;
    cursor: pointer;
    /* A violet rim and halo so it stands out against the night sky. */
    box-shadow:
      0 0 0.9rem rgb(157 125 255 / 0.28),
      0 0 0 1px rgb(5 6 13 / 0.6);
    transition:
      border-color 0.2s,
      box-shadow var(--slide);
  }
  .switch:hover {
    border-color: rgb(from var(--color-accent) r g b / 0.7);
  }

  .sky,
  .night,
  .day {
    position: absolute;
    inset: 0;
    border-radius: inherit;
  }
  .sky {
    overflow: hidden;
  }
  .night,
  .day {
    transition: opacity var(--slide);
  }

  /* The nebula's violet and teal, brighter than the sky around it. */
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
  .stars,
  .clouds {
    transition:
      translate var(--slide) ease-out,
      opacity var(--slide);
  }
  .stars {
    position: absolute;
    top: 0;
    left: 0;
    width: 1px;
    height: 1px;
    border-radius: 50%;
    box-shadow:
      34px 7px rgb(255 255 255 / 0.95),
      45px 18px rgb(255 255 255 / 0.7),
      52px 9px rgb(255 255 255 / 0.8),
      40px 24px rgb(255 255 255 / 0.5),
      28px 20px rgb(255 255 255 / 0.6),
      56px 22px rgb(200 210 255 / 0.7);
  }
  .stars::after {
    /* One brighter star with a soft glow. */
    content: "";
    position: absolute;
    left: 47px;
    top: 4px;
    width: 2px;
    height: 2px;
    border-radius: 50%;
    background: #fff;
    box-shadow: 0 0 3px 1px rgb(255 255 255 / 0.6);
  }

  /* The vista's sky: deep blue overhead, warm haze at the horizon. */
  .day {
    opacity: 0;
    background: linear-gradient(180deg, #2f66c0 0%, #86aee6 55%, #f6e3da 100%);
    box-shadow: inset 0 1px 3px rgb(20 40 90 / 0.35);
  }
  .clouds {
    position: absolute;
    left: 5px;
    bottom: 5px;
    width: 9px;
    height: 5px;
    border-radius: 999px;
    background: #fffaf2;
    box-shadow:
      5px -2px 0 1px #fffaf2,
      14px 3px 0 -1px rgb(255 250 242 / 0.8);
    /* Waiting off to the left, to drift in at daybreak. */
    translate: -0.9rem 0;
    opacity: 0;
  }

  .knob {
    position: absolute;
    top: 50%;
    left: 0.2rem;
    width: 1.5rem;
    height: 1.5rem;
    translate: 0 -50%;
    transition: translate var(--slide) cubic-bezier(0.5, 1.4, 0.5, 1);
  }
  .switch:hover .knob {
    translate: 0.15rem -50%;
  }
  .planet,
  .sun,
  .ring {
    position: absolute;
    transition: opacity var(--slide);
  }

  /* The gas giant: cream and ochre bands, shadowed on the far side, with a
     blue atmosphere at the limb and a dusty ring. */
  .planet {
    inset: 0;
    border-radius: 50%;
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
    box-shadow: 0 0 0.5rem rgb(122 178 255 / 0.55);
  }
  .ring {
    left: -14%;
    top: 37%;
    width: 128%;
    height: 26%;
    border-radius: 50%;
    rotate: -18deg;
  }
  .ring.back {
    border: 1.5px solid rgb(216 200 176 / 0.55);
  }
  .ring.front {
    border: 1.5px solid transparent;
    border-bottom-color: rgb(230 214 190 / 0.95);
  }

  .sun {
    inset: 0;
    opacity: 0;
    border-radius: 50%;
    background: radial-gradient(
      circle at 38% 36%,
      #fffbea,
      #ffd873 55%,
      #ffb43c
    );
    box-shadow:
      0 0 0.6rem 0.1rem rgb(255 196 92 / 0.75),
      0 0 1.4rem 0.3rem rgb(255 225 170 / 0.35);
  }

  /* Day: in the daytime look, unless the switch is heading to night, or
     while it's heading to day. */
  :global([data-theme="light"]) .switch:not([data-heading="dark"]),
  .switch[data-heading="light"] {
    border-color: rgb(30 45 90 / 0.22);
    box-shadow:
      0 0 0.9rem rgb(255 196 92 / 0.3),
      0 0 0 1px rgb(255 255 255 / 0.35);
  }
  :global([data-theme="light"]) .switch:not([data-heading="dark"]):hover,
  .switch[data-heading="light"]:hover {
    border-color: rgb(from var(--color-accent) r g b / 0.7);
  }
  :global([data-theme="light"]) .switch:not([data-heading="dark"]) .night,
  .switch[data-heading="light"] .night {
    opacity: 0;
  }
  :global([data-theme="light"]) .switch:not([data-heading="dark"]) .day,
  .switch[data-heading="light"] .day {
    opacity: 1;
  }
  :global([data-theme="light"]) .switch:not([data-heading="dark"]) .stars,
  .switch[data-heading="light"] .stars {
    /* The stars drift off to the right as the sun comes up. */
    translate: 0.9rem 0;
    opacity: 0;
  }
  :global([data-theme="light"]) .switch:not([data-heading="dark"]) .clouds,
  .switch[data-heading="light"] .clouds {
    translate: 0 0;
    opacity: 1;
  }
  :global([data-theme="light"]) .switch:not([data-heading="dark"]) .knob,
  .switch[data-heading="light"] .knob {
    translate: var(--travel) -50%;
  }
  :global([data-theme="light"]) .switch:not([data-heading="dark"]):hover .knob,
  .switch[data-heading="light"]:hover .knob {
    translate: calc(var(--travel) - 0.15rem) -50%;
  }
  :global([data-theme="light"]) .switch:not([data-heading="dark"]) .sun,
  .switch[data-heading="light"] .sun {
    opacity: 1;
  }
  :global([data-theme="light"]) .switch:not([data-heading="dark"]) .planet,
  :global([data-theme="light"]) .switch:not([data-heading="dark"]) .ring,
  .switch[data-heading="light"] .planet,
  .switch[data-heading="light"] .ring {
    opacity: 0;
  }

  @media (prefers-reduced-motion: reduce) {
    .switch,
    .knob,
    .night,
    .day,
    .stars,
    .clouds,
    .planet,
    .sun,
    .ring {
      transition: none;
    }
  }
</style>
