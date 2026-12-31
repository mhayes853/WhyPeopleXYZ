<script lang="ts">
  import { onMount } from "svelte";
  import { theme } from "#lib/theme.svelte.ts";
  import { EVERY_FRAME, onFrame } from "./frame-clock.ts";
  import { fit } from "./canvas.ts";
  import { PreparedStage, type Shader, type Texture } from "./stage.ts";
  import SMOKE from "./shaders/timeline-aura.frag.glsl?raw";
  import { alone, enqueue, hurry } from "./startup.ts";
  import { bakeNoise, TILED_NOISE } from "./tiled-noise.ts";
  import { clamp, mix, smooth } from "#lib/math.ts";
  import { prefersReducedMotion } from "#lib/motion.ts";
  import { whileOnScreen } from "#lib/on-screen.ts";

  // The smoke is soft, so the full resolution wouldn't show.
  const PIXEL_RATIO = 0.5;
  const SMOKE_START_SECONDS = 30;
  const MAX_CRYSTALS = 6;
  const HALO_REACH = 21;
  const FRAGMENT = `
    const int MAX_CRYSTALS = ${MAX_CRYSTALS};
    const float HALO_REACH = ${HALO_REACH.toFixed(1)};
    ${SMOKE}`;
  const DIMS_OVER = 40;
  const MAX_WIDTH = 1160;
  // It sinks near the end of the page, so it still passes the whole timeline.
  const READING_LINE = 0.56;
  const READING_LINE_AT_PAGE_END = 0.86;
  const READING_LINE_SINKS_OVER = 300;

  let canvas: HTMLCanvasElement;
  let revealed = $state(false);
  let redrawForTheme = $state<() => void>();

  let measureAgain = () => {};

  // For changes to the writing that don't resize the timeline, which it can't
  // notice by itself.
  export const remeasure = () => measureAgain();

  $effect(() => {
    if (theme.current) redrawForTheme?.();
  });

  type Crystal = {
    x: number;
    y: number;
    distanceToEntryEnd: number;
  };

  type Writing = {
    left: number;
    right: number;
    top: number;
    bottom: number;
    dimsAbove: number;
    dimsBelow: number;
  };

  onMount(() => {
    const track = canvas.parentElement!;
    const reducedMotion = prefersReducedMotion();
    let smoke: Shader | undefined;
    let rowsTexture: Texture;

    let dots: { x: number; y: number; check: boolean }[] = [];
    let crystals: Crystal[] = [];
    let writing: Writing[] = [];
    let start = 0;
    let end = 0;
    let trackHeight = 0;
    // Measured only when the layout changes, because measuring on each draw would
    // make the browser lay the page out while it scrolls.
    let trackTop = 0;
    let scrollEnd = 0;
    let left = 0;
    let width = 0;
    let height = 0;
    let top = 0;
    let topWhenCentered = 0;
    let drawnScroll = NaN;

    const measure = () => {
      const box = track.getBoundingClientRect();
      const screen = document.documentElement.clientWidth;
      trackHeight = box.height;
      trackTop = box.top + scrollY;
      scrollEnd = document.documentElement.scrollHeight - innerHeight;
      width = Math.min(screen, MAX_WIDTH);
      left = (screen - width) / 2 - box.left;
      canvas.style.left = `${left}px`;
      canvas.style.width = `${width}px`;
      height = canvas.clientHeight;

      const middle = (element: Element) => {
        const rect = element.getBoundingClientRect();
        return {
          x: rect.left + rect.width / 2 - box.left,
          y: rect.top + rect.height / 2 - box.top,
        };
      };
      dots = [...track.querySelectorAll<HTMLElement>("[data-dot]")].map(
        (element) => ({
          ...middle(element),
          check: element.dataset.dot === "check",
        }),
      );
      crystals = [...track.querySelectorAll("[data-crystal]")].map((element) => {
        const { x, y } = middle(element);
        const entry = element.closest("li") ?? element;
        return {
          x,
          y,
          distanceToEntryEnd: entry.getBoundingClientRect().bottom - box.top - y,
        };
      });
      writing = [...track.querySelectorAll("[data-writing]")].map((element) => {
        const rect = element.getBoundingClientRect();
        return {
          left: rect.left - box.left,
          right: rect.right - box.left,
          top: rect.top - box.top,
          bottom: rect.bottom - box.top,
          dimsAbove: DIMS_OVER,
          dimsBelow: DIMS_OVER,
        };
      });
      // Neighbors share the room between them.
      for (let i = 1; i < writing.length; i++) {
        const [a, b] = [writing[i - 1], writing[i]];
        const room = Math.max(1, b.top - a.bottom);
        a.dimsBelow = b.dimsAbove = Math.min(DIMS_OVER, room / 2);
      }
      start = writing[0]?.top ?? 0;
      end = Math.max(dots.at(-1)?.y ?? 0, crystals.at(-1)?.y ?? 0);
      moveCanvas(-box.top);
    };

    const strayedFraction = () => {
      const margin = (height - innerHeight) / 2;
      return Math.abs(scrollY - trackTop - margin - topWhenCentered) / margin;
    };

    // The timeline is many screens tall, so the canvas covers only the screen
    // and a margin around it. It scrolls with the page, which keeps the smoke
    // fixed to the writing, and is moved along as the screen nears its edge.
    const moveCanvas = (scrolledDownTrack: number) => {
      topWhenCentered = scrolledDownTrack - (height - innerHeight) / 2;
      // Past the track's ends there's no smoke, and past the page's end a
      // canvas would make it scroll on.
      top = clamp(topWhenCentered, -200, trackHeight + 100 - height);
      canvas.style.transform = `translateY(${top}px)`;
      if (!smoke) return;

      fit(canvas, width * PIXEL_RATIO, height * PIXEL_RATIO);
      const rows = canvas.height;
      const texels = new Uint8Array(rows * 8);
      const toRow = (y: number) => ((y - top) / height) * rows;
      const byte = (fraction: number) =>
        Math.round(clamp(fraction) * 255);
      for (const box of writing) {
        const first = Math.max(0, Math.floor(toRow(box.top - box.dimsAbove)));
        const last = Math.min(rows, Math.ceil(toRow(box.bottom + box.dimsBelow)));
        for (let row = first; row < last; row++) {
          const y = top + ((row + 0.5) / rows) * height;
          const past = Math.max(
            (box.top - y) / box.dimsAbove,
            (y - box.bottom) / box.dimsBelow,
            0,
          );
          const dim = Math.max(0, 1 - past);
          texels[row * 8] = byte((box.left - left) / width);
          texels[row * 8 + 1] = byte((box.right - left) / width);
          texels[row * 8 + 2] = byte(smooth(dim));
        }
      }
      for (const dot of dots) {
        const first = Math.max(0, Math.ceil(toRow(dot.y - HALO_REACH)));
        const last = Math.min(rows, Math.floor(toRow(dot.y + HALO_REACH)));
        const across = Math.round(((dot.x - left) / width) * 65535);
        for (let row = first; row < last; row++) {
          const y = top + ((row + 0.5) / rows) * height;
          texels[row * 8 + 4] = across >> 8;
          texels[row * 8 + 5] = across & 255;
          texels[row * 8 + 6] = byte(((dot.y - y) / HALO_REACH) * 0.5 + 0.5);
          texels[row * 8 + 7] = dot.check ? 255 : 128;
        }
      }
      rowsTexture.upload({ width: 2, height: rows, data: texels });
    };

    const render = (now = performance.now()) => {
      drawnScroll = scrollY;
      const scrolledDownTrack = scrollY - trackTop;
      if (strayedFraction() > 0.4) moveCanvas(scrolledDownTrack);
      if (!smoke) return;

      const remaining = scrollEnd - scrollY;
      const sunk = clamp(1 - remaining / READING_LINE_SINKS_OVER);
      const lineOnScreen = mix(READING_LINE, READING_LINE_AT_PAGE_END, sunk);
      const readingLine = scrolledDownTrack + innerHeight * lineOnScreen;
      const narrow = width < 720;
      const crystalSlots = new Float32Array(MAX_CRYSTALS * 4);
      crystals
        .filter(
          ({ y, distanceToEntryEnd: reach }) =>
            y + reach * 2 > top && y - reach < top + height,
        )
        .slice(0, MAX_CRYSTALS)
        .forEach(({ x, y, distanceToEntryEnd }, i) =>
          crystalSlots.set([x - left, y, distanceToEntryEnd, 1], i * 4),
        );
      smoke.set({
        uPixelRatio: canvas.height / height,
        uTime: SMOKE_START_SECONDS + (reducedMotion ? 0 : now / 1000),
        uCanvasTop: top,
        uPlumeStart: start,
        uPlumeEnd: end,
        uReadingLine: readingLine,
        uTimelineBottom: trackHeight,
        uColumnMiddle: track.clientWidth / 2 - left,
        uColumnWidth: narrow ? 22 : 38,
        uBurstReach: narrow ? 200 : 330,
        uDay: theme.current === "light" ? 1 : 0,
        uCrystals: crystalSlots,
      });
      smoke.draw();
    };

    const prepared = new PreparedStage(
      canvas,
      { alpha: true, premultipliedAlpha: true },
      {
        shaders: [FRAGMENT, TILED_NOISE],
        fitCanvas: () => fit(canvas, width * PIXEL_RATIO, height * PIXEL_RATIO),
      },
    );
    const mixSmoke = alone(() => {
      const { stage } = prepared;
      rowsTexture = stage.texture({ smooth: false });
      const shader = stage.shader(FRAGMENT);
      shader.set({ uNoise: bakeNoise(stage), uRows: rowsTexture.texture });
      smoke = shader;
    });
    const setup = new AbortController();
    const ready = enqueue(
      "hidden",
      [...prepared.steps, mixSmoke],
      setup.signal,
    );
    ready.then((done) => {
      if (!done || setup.signal.aborted) return;
      moveCanvas(scrollY - trackTop);
      render();
      revealed = true;
    });

    const stop = whileOnScreen(track, () => {
      hurry(ready);
      render();
      return onFrame(
        (now) => {
          if (!reducedMotion || scrollY !== drawnScroll) render(now);
        },
        () => (strayedFraction() > 0.6 ? EVERY_FRAME : 1),
      );
    });

    // The canvas is as tall as the screen allows, so watching it catches the
    // window's height changing, and the body catches the track moving.
    const remeasure = () => {
      measure();
      render();
    };
    const sizing = new ResizeObserver(remeasure);
    sizing.observe(track);
    sizing.observe(canvas);
    sizing.observe(document.body);
    // A font arriving late can shift the notes sideways without resizing
    // anything above.
    document.fonts.addEventListener("loadingdone", remeasure);
    redrawForTheme = () => render();
    measureAgain = remeasure;

    return () => {
      setup.abort();
      stop();
      sizing.disconnect();
      document.fonts.removeEventListener("loadingdone", remeasure);
      prepared.dispose();
    };
  });
</script>

<!-- Sized by the largest the screen gets, so a phone's toolbar sliding away
     doesn't resize it. -->
<canvas
  bind:this={canvas}
  class="pointer-events-none absolute top-0 left-0 h-[150lvh] max-w-none transition-opacity duration-1000 ease-out motion-reduce:transition-none"
  class:opacity-0={!revealed}
  aria-hidden="true"
></canvas>
