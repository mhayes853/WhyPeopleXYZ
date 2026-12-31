<!--
  @component
  The smoke behind the home page's timeline, in the colors of the crystal's
  own (`CrystalScene.svelte`). It runs straight down the middle of its
  positioned parent, gathers around the parent's `[data-crystal]` elements,
  and dims behind its `[data-writing]` elements so they're easy to read. It
  also draws the halos around the `[data-dot]` elements, which are wider and
  deeper in color behind a check, `data-dot="check"`.

  Smoke above a reading line, a little below the middle of the screen, is
  bright, and the rest is faint, and halos light up as they pass it. All of
  that is drawn here, so scrolling changes nothing on the page itself:
  fading the halos with CSS made the browser lay the page out on nearly
  every frame.

  The timeline is many screens tall, so the canvas covers only the screen
  and a margin above and below. It scrolls with the page like anything else
  on it, which keeps the smoke fixed to the writing, and is moved along
  whenever the screen nears its edge.

  It's a WebGL shader at half resolution, reading noise baked once into a
  texture, set up through the startup queue (`startup.ts`). It draws with
  the other backgrounds' 20 Hz ticks, even while the page scrolls, and only
  while on screen. A fast scroll that's about to leave the canvas behind
  brings the next draw forward. For people who prefer reduced motion
  the smoke holds still, and only the reading line moves. Without WebGL
  there's no smoke, and the rest works the same.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { theme } from "#lib/theme.svelte.ts";
  import { onFrame } from "./frame-clock.ts";
  import {
    fit,
    prepareFullscreenShader,
    type FullscreenShader,
  } from "./gl.ts";
  import NOISE from "./shaders/tiled-noise.frag.glsl?raw";
  import FRAGMENT from "./shaders/timeline-aura.frag.glsl?raw";
  import { alone, enqueue, hurry } from "./startup.ts";
  import { clamp, smooth } from "#lib/math.ts";
  import { prefersReducedMotion } from "#lib/motion.ts";

  // The smoke is soft, so it's drawn at half the CSS resolution.
  const SCALE = 0.5;
  // A moment in the smoke's flow to start from, and to hold for reduced
  // motion.
  const START = 30;
  // The baked noise's size. It tiles, so each side is a power of two.
  const NOISE_SIZE = 512;
  // Matches the constant of the same name in the shader.
  const CORES = 6;
  // How far above and below writing the smoke takes to dim, where the
  // writing next to it leaves the room.
  const DIMS_OVER = 40;
  // The widest the canvas gets, which is as far as the smoke reaches.
  const MAX_WIDTH = 1160;
  // The reading line, as a fraction of the screen's height. Over the last
  // stretch of the page it sinks, so it still passes the whole timeline.
  const LINE = 0.56;
  const LINE_END = 0.86;
  const LINE_SINKS_OVER = 300;

  let canvas: HTMLCanvasElement;
  let revealed = $state(false);
  let refresh = $state<() => void>();

  let measureAgain = () => {};

  /**
   * Finds everything again, for changes to the writing that don't resize the
   * timeline, which it can't notice by itself.
   */
  export const remeasure = () => measureAgain();

  // Night and day draw the smoke differently.
  $effect(() => {
    if (theme.current) refresh?.();
  });

  // The farthest a halo reaches. Matches the shader's.
  const HALO = 21;

  type Crystal = {
    x: number;
    y: number;
    /** How far below the crystal its entry ends. */
    drop: number;
  };

  /** The box around some writing, and how far past it the smoke dims. */
  type Writing = {
    left: number;
    right: number;
    top: number;
    bottom: number;
    above: number;
    below: number;
  };

  onMount(() => {
    const track = canvas.parentElement!;
    const reducedMotion = prefersReducedMotion();
    let shader: FullscreenShader | null = null;
    let rowsTexture: WebGLTexture | null = null;

    // Everything here is in CSS pixels from the track's top left.
    let dots: { x: number; y: number; check: boolean }[] = [];
    let crystals: Crystal[] = [];
    let writing: Writing[] = [];
    let start = 0;
    let end = 0;
    let trackHeight = 0;
    // The track's top on the page, and how far the page scrolls. They're
    // measured only when the layout changes, not on each draw, which would
    // make the browser lay the page out while it scrolls.
    let trackTop = 0;
    let scrollEnd = 0;
    let left = 0;
    let width = 0;
    let height = 0;
    let top = 0;
    // Where the canvas would be, centered on the screen, if it didn't stop
    // at the track's ends.
    let centered = 0;
    // The scroll position last drawn.
    let drawnAt = NaN;

    /** Lays the canvas over the track and finds what's on it. */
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

      /** The middle of an element. */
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
          drop: entry.getBoundingClientRect().bottom - box.top - y,
        };
      });
      writing = [...track.querySelectorAll("[data-writing]")].map((element) => {
        const rect = element.getBoundingClientRect();
        return {
          left: rect.left - box.left,
          right: rect.right - box.left,
          top: rect.top - box.top,
          bottom: rect.bottom - box.top,
          above: DIMS_OVER,
          below: DIMS_OVER,
        };
      });
      // Neighbors share the room between them.
      for (let i = 1; i < writing.length; i++) {
        const [a, b] = [writing[i - 1], writing[i]];
        a.below = b.above = Math.min(DIMS_OVER, Math.max(1, b.top - a.bottom) / 2);
      }
      start = writing[0]?.top ?? 0;
      end = Math.max(dots.at(-1)?.y ?? 0, crystals.at(-1)?.y ?? 0);
      place(-box.top);
    };

    /**
     * How far the canvas is from being centered on the screen, as a
     * fraction of the way to the screen leaving it.
     */
    const strayed = () => {
      const margin = (height - innerHeight) / 2;
      return Math.abs(scrollY - trackTop - margin - centered) / margin;
    };

    /** Moves the canvas to the screen, `scrolled` down the track. */
    const place = (scrolled: number) => {
      centered = scrolled - (height - innerHeight) / 2;
      // Past the track's ends there's no smoke, and past the page's end a
      // canvas would make it scroll on.
      top = clamp(centered, -200, trackHeight + 100 - height);
      canvas.style.transform = `translateY(${top}px)`;
      if (!shader) return;

      fit(canvas, width * SCALE, height * SCALE);
      const { gl } = shader;
      gl.viewport(0, 0, canvas.width, canvas.height);
      const rows = canvas.height;
      const texels = new Uint8Array(rows * 8);
      const toRow = (y: number) => ((y - top) / height) * rows;
      const byte = (fraction: number) =>
        Math.round(clamp(fraction) * 255);
      for (const box of writing) {
        const first = Math.max(0, Math.floor(toRow(box.top - box.above)));
        const last = Math.min(rows, Math.ceil(toRow(box.bottom + box.below)));
        for (let row = first; row < last; row++) {
          const y = top + ((row + 0.5) / rows) * height;
          const past = Math.max(
            (box.top - y) / box.above,
            (y - box.bottom) / box.below,
            0,
          );
          const dim = Math.max(0, 1 - past);
          texels[row * 8] = byte((box.left - left) / width);
          texels[row * 8 + 1] = byte((box.right - left) / width);
          texels[row * 8 + 2] = byte(smooth(dim));
        }
      }
      for (const dot of dots) {
        const first = Math.max(0, Math.ceil(toRow(dot.y - HALO)));
        const last = Math.min(rows, Math.floor(toRow(dot.y + HALO)));
        const across = Math.round(((dot.x - left) / width) * 65535);
        for (let row = first; row < last; row++) {
          const y = top + ((row + 0.5) / rows) * height;
          texels[row * 8 + 4] = across >> 8;
          texels[row * 8 + 5] = across & 255;
          texels[row * 8 + 6] = byte(((dot.y - y) / HALO) * 0.5 + 0.5);
          texels[row * 8 + 7] = dot.check ? 255 : 128;
        }
      }
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, rowsTexture);
      gl.texImage2D(
        gl.TEXTURE_2D, 0, gl.RGBA, 2, rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, texels,
      );
    };

    const render = (now = performance.now()) => {
      drawnAt = scrollY;
      const scrolled = scrollY - trackTop;
      if (strayed() > 0.4) place(scrolled);
      if (!shader) return;

      const remaining = scrollEnd - scrollY;
      const sunk = clamp(1 - remaining / LINE_SINKS_OVER);
      const line =
        scrolled + innerHeight * (LINE + (LINE_END - LINE) * sunk);
      const { gl, uniform, draw } = shader;
      const narrow = width < 720;
      const cores = new Float32Array(CORES * 4);
      crystals
        .filter(({ y, drop }) => y + drop * 2 > top && y - drop < top + height)
        .slice(0, CORES)
        .forEach(({ x, y, drop }, i) => cores.set([x - left, y, drop, 1], i * 4));
      gl.uniform2f(uniform("uResolution"), canvas.width, canvas.height);
      gl.uniform1f(uniform("uScale"), canvas.height / height);
      gl.uniform1f(
        uniform("uTime"),
        START + (reducedMotion ? 0 : now / 1000),
      );
      gl.uniform1f(uniform("uTop"), top);
      gl.uniform4f(uniform("uSpan"), start, end, line, trackHeight);
      gl.uniform1f(uniform("uMiddle"), track.clientWidth / 2 - left);
      gl.uniform1f(uniform("uWidth"), narrow ? 22 : 38);
      gl.uniform1f(uniform("uReach"), narrow ? 200 : 330);
      gl.uniform1f(uniform("uDay"), theme.current === "light" ? 1 : 0);
      gl.uniform4fv(uniform("uCores[0]"), cores);
      draw();
    };

    const prepared = prepareFullscreenShader(
      canvas,
      FRAGMENT,
      { alpha: true, premultipliedAlpha: true },
      {
        extras: [NOISE],
        size: () => fit(canvas, width * SCALE, height * SCALE),
      },
    );
    const bakeNoise = alone(() => {
      const { gl, uniform, bake } = prepared.shader!;
      const noise = bake(NOISE, NOISE_SIZE, NOISE_SIZE, { tile: true });
      rowsTexture = gl.createTexture();
      if (!noise || !rowsTexture) return "fail";
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, noise);
      gl.uniform1i(uniform("uNoise"), 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, rowsTexture);
      for (const [name, value] of [
        [gl.TEXTURE_MIN_FILTER, gl.NEAREST],
        [gl.TEXTURE_MAG_FILTER, gl.NEAREST],
        [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
      ]) {
        gl.texParameteri(gl.TEXTURE_2D, name, value);
      }
      gl.uniform1i(uniform("uRows"), 1);
    });
    const setup = new AbortController();
    const ready = enqueue(
      "hidden",
      [...prepared.steps, bakeNoise],
      setup.signal,
    );
    ready.then((done) => {
      if (!done || setup.signal.aborted) return;
      shader = prepared.shader;
      place(scrollY - trackTop);
      render();
      revealed = true;
    });

    let stop = () => {};
    const visibility = new IntersectionObserver(([entry]) => {
      stop();
      stop = () => {};
      if (!entry.isIntersecting) return;
      hurry(ready);
      render();
      stop = onFrame(
        (now) => {
          if (!reducedMotion || scrollY !== drawnAt) render(now);
        },
        () => (strayed() > 0.6 ? 0 : 1),
      );
    });
    visibility.observe(track);

    // The canvas is as tall as the screen allows, so this also catches the
    // window's height changing, and the body, anything above the track
    // moving it. It first runs right after the page's first layout, before
    // the startup queue creates the canvas's context.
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
    refresh = () => render();
    measureAgain = remeasure;

    return () => {
      setup.abort();
      stop();
      visibility.disconnect();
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
