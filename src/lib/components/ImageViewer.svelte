<!--
  @component
  Shows any image in an article full screen when it's clicked, or focused
  and activated with Enter or Space. Images inside links are left alone, so
  the links still work.

  The image can be zoomed and panned:
  - Touch: pinch to zoom, drag to pan, double-tap to zoom in or back out.
    A single tap on the image hides or shows the toolbar and description.
  - Mouse and trackpad: the wheel or a pinch zooms where the pointer is,
    clicking the image zooms in or back out, and dragging pans.
  - Keyboard: + and - zoom, 0 fits the image again, and the arrow keys pan.
  The toolbar also has zoom buttons and a link to the original file.
  Tapping outside the image, Escape or the close button closes it.

  It's mounted once, by the layout. Clicks are checked as they happen, so
  every article image opens it, including ones added after the page loads.
  After each navigation it also makes the page's article images focusable
  buttons, for keyboards and screen readers.
-->
<script lang="ts">
  import { afterNavigate } from "$app/navigation";
  import { tick } from "svelte";
  import { on } from "svelte/events";

  type Point = { x: number; y: number };

  const CENTER: Point = { x: 0, y: 0 };
  // Matches the length of the closing animation below.
  const CLOSE_DURATION = 200;
  // How soon a second tap counts as a double-tap, and how far apart.
  const DOUBLE_TAP_TIME = 280;
  const DOUBLE_TAP_DISTANCE = 30;
  // A press that moves further than this is a drag, not a tap.
  const TAP_SLOP = 8;
  const TAP_ZOOM = 2.5;
  const STEP_ZOOM = 1.6;
  const KEY_PAN = 80;

  let dialog: HTMLDialogElement;
  let stage: HTMLDivElement;
  let picture: HTMLImageElement;

  let src = $state("");
  let alt = $state("");
  let closing = $state(false);
  let closeTimer: ReturnType<typeof setTimeout> | undefined;
  // Whether the toolbar and description are showing.
  let chrome = $state(true);

  // The view: the image's scale, where 1 fits it on screen, and how far
  // its center sits from the middle of the stage.
  let scale = $state(1);
  let x = $state(0);
  let y = $state(0);
  // Glide to the next view, rather than follow a finger or the wheel.
  let settling = $state(false);
  let panning = $state(false);
  // How many of the image's own pixels it has across for each pixel it
  // takes up when fitted.
  let density = $state(1);

  const maxScale = $derived(Math.max(4, Math.min(12, density * 2)));
  // The size shown, against the image's own size.
  const percent = $derived(Math.round((scale / density) * 100));
  const zoomed = $derived(scale > 1.01);

  // ---- Opening and closing ----

  /** The image `target` is, if it's one in an article that should open. */
  const viewable = (target: EventTarget | null) =>
    target instanceof HTMLImageElement &&
    target.closest("article") &&
    !target.closest("a, button, dialog")
      ? target
      : null;

  // Also runs once the first page has loaded.
  afterNavigate(() => {
    for (const candidate of document.querySelectorAll("article img")) {
      const image = viewable(candidate);
      if (!image || image.hasAttribute("role")) continue;
      image.tabIndex = 0;
      image.setAttribute("role", "button");
      image.setAttribute("aria-haspopup", "dialog");
      image.setAttribute(
        "aria-label",
        image.alt ? `View larger: ${image.alt}` : "View larger",
      );
    }
  });

  // The dialog focuses the close button as it opens, and hands focus back
  // to the image when it closes.
  const show = async (image: HTMLImageElement) => {
    src = image.currentSrc || image.src;
    alt = image.alt;
    chrome = true;
    zoomAt(1, CENTER, false);
    await tick();
    dialog.showModal();
    // A cached image may not fire `load` again.
    if (picture.complete) measure();
  };

  // Fade out first, then close for real.
  const close = () => {
    if (!dialog.open || closing) return;
    closing = true;
    const instant = matchMedia("(prefers-reduced-motion: reduce)").matches;
    closeTimer = setTimeout(() => dialog.close(), instant ? 0 : CLOSE_DURATION);
  };

  const onClose = () => {
    clearTimeout(closeTimer);
    closing = false;
    pointers.clear();
    gesture = null;
    clearTimeout(tapTimer);
  };

  const onDocumentClick = (event: MouseEvent) => {
    const image = viewable(event.target);
    if (image) show(image);
  };

  const onDocumentKeydown = (event: KeyboardEvent) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const image = viewable(event.target);
    if (!image) return;
    // Space would otherwise scroll the page.
    event.preventDefault();
    show(image);
  };

  // ---- The view ----

  const clamp = (value: number, min: number, max: number) =>
    Math.min(max, Math.max(min, value));

  /** How far the image can move each way at `s` before an edge comes in. */
  const bounds = (s: number) => ({
    x: Math.max(0, (picture.offsetWidth * s - stage.clientWidth) / 2),
    y: Math.max(0, (picture.offsetHeight * s - stage.clientHeight) / 2),
  });

  /** A point on screen, measured from the middle of the stage. */
  const fromCenter = (point: Point): Point => {
    const rect = stage.getBoundingClientRect();
    return {
      x: point.x - (rect.left + rect.width / 2),
      y: point.y - (rect.top + rect.height / 2),
    };
  };

  /**
   * Zooms to `s`, keeping the spot at `point` (measured from the middle of
   * the stage) in place, and keeps the image within its limits. Zooming to
   * the current scale just pulls the image back within them.
   */
  const zoomAt = (s: number, point = CENTER, glide = true) => {
    const next = clamp(s, 1, maxScale);
    const limit = bounds(next);
    x = clamp(point.x - ((point.x - x) * next) / scale, -limit.x, limit.x);
    y = clamp(point.y - ((point.y - y) * next) / scale, -limit.y, limit.y);
    scale = next;
    settling = glide;
  };

  const measure = () => {
    if (!picture.offsetWidth) return;
    density = Math.max(1, picture.naturalWidth / picture.offsetWidth);
    zoomAt(scale, CENTER, false);
  };

  // ---- Touch, pen and mouse ----

  const pointers = new Map<number, Point>();
  let gesture:
    | { kind: "pan"; start: Point; from: Point }
    | { kind: "pinch"; scale: number; from: Point; middle: Point; distance: number }
    | null = null;
  // The press that might turn out to be a tap.
  let press: Point | null = null;
  let lastTap = { time: 0, x: 0, y: 0 };
  let tapTimer: ReturnType<typeof setTimeout> | undefined;

  const middleOf = (a: Point, b: Point) =>
    fromCenter({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

  /** Starts panning or pinching from wherever the fingers are now. */
  const begin = () => {
    const [a, b] = pointers.values();
    gesture = b
      ? {
          kind: "pinch",
          scale,
          from: { x, y },
          middle: middleOf(a, b),
          distance: Math.hypot(a.x - b.x, a.y - b.y) || 1,
        }
      : { kind: "pan", start: a, from: { x, y } };
  };

  /** Lets a drag go past the edge, but with growing resistance. */
  const resist = (value: number, limit: number) =>
    clamp(value, -limit, limit) + (value - clamp(value, -limit, limit)) * 0.3;

  const onPointerDown = (event: PointerEvent) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    stage.setPointerCapture(event.pointerId);
    const point = { x: event.clientX, y: event.clientY };
    pointers.set(event.pointerId, point);
    press = pointers.size === 1 ? point : null;
    settling = false;
    begin();
  };

  const onPointerMove = (event: PointerEvent) => {
    if (!pointers.has(event.pointerId)) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (gesture?.kind === "pan") {
      const dx = event.clientX - gesture.start.x;
      const dy = event.clientY - gesture.start.y;
      if (press && Math.hypot(dx, dy) > TAP_SLOP) press = null;
      if (press) return;
      panning = true;
      const limit = bounds(scale);
      x = resist(gesture.from.x + dx, limit.x);
      y = resist(gesture.from.y + dy, limit.y);
    } else if (gesture?.kind === "pinch") {
      const [a, b] = pointers.values();
      const middle = middleOf(a, b);
      // Past the limits, the image gives a little and springs back.
      const s = clamp(
        (gesture.scale * Math.hypot(a.x - b.x, a.y - b.y)) / gesture.distance,
        0.6,
        maxScale * 1.4,
      );
      // Keep the spot first pinched under the fingers as they move.
      x = middle.x - ((gesture.middle.x - gesture.from.x) * s) / gesture.scale;
      y = middle.y - ((gesture.middle.y - gesture.from.y) * s) / gesture.scale;
      scale = s;
    }
  };

  const onPointerUp = (event: PointerEvent) => {
    if (!pointers.delete(event.pointerId)) return;
    // With fingers still down, carry on with what they're doing.
    if (pointers.size > 0) return begin();
    gesture = null;
    panning = false;
    zoomAt(scale);
    if (press && event.type === "pointerup") onTap(event);
    press = null;
  };

  const onTap = (event: PointerEvent) => {
    const point = { x: event.clientX, y: event.clientY };
    const rect = picture.getBoundingClientRect();
    const onImage =
      point.x >= rect.left &&
      point.x <= rect.right &&
      point.y >= rect.top &&
      point.y <= rect.bottom;
    const toggleZoom = () =>
      zoomed ? zoomAt(1) : zoomAt(TAP_ZOOM, fromCenter(point));

    // A mouse click acts at once; there's no double-tap to wait for.
    if (event.pointerType === "mouse") {
      if (onImage) toggleZoom();
      else close();
      return;
    }

    clearTimeout(tapTimer);
    const now = performance.now();
    if (
      now - lastTap.time < DOUBLE_TAP_TIME &&
      Math.hypot(point.x - lastTap.x, point.y - lastTap.y) < DOUBLE_TAP_DISTANCE
    ) {
      lastTap.time = 0;
      toggleZoom();
      return;
    }
    lastTap = { time: now, ...point };
    tapTimer = setTimeout(() => {
      if (onImage) chrome = !chrome;
      else close();
    }, DOUBLE_TAP_TIME);
  };

  // Listeners that cancel the browser's own zoom can't be passive, which
  // Svelte's `onwheel` is.
  $effect(() => {
    // The wheel, and a pinch on a trackpad, which arrives as the wheel
    // with Ctrl held.
    const offWheel = on(
      stage,
      "wheel",
      (event) => {
        event.preventDefault();
        const lines = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1;
        const rate = event.ctrlKey ? 0.01 : 0.0015;
        zoomAt(
          scale * Math.exp(-event.deltaY * lines * rate),
          fromCenter({ x: event.clientX, y: event.clientY }),
          false,
        );
      },
      { passive: false },
    );

    // Safari's own pinch events. On a Mac trackpad they're the only sign
    // of a pinch; on iPhone the pointers handle it, and these are only
    // stopped so the page itself doesn't zoom.
    type GestureEvent = UIEvent & { scale: number; clientX: number; clientY: number };
    let startScale = 1;
    const offGestureStart = on(
      dialog,
      "gesturestart",
      (event) => {
        event.preventDefault();
        startScale = scale;
      },
      { passive: false },
    );
    const offGestureChange = on(
      dialog,
      "gesturechange",
      (event) => {
        event.preventDefault();
        if (pointers.size > 0) return;
        const pinch = event as GestureEvent;
        zoomAt(
          startScale * pinch.scale,
          fromCenter({ x: pinch.clientX, y: pinch.clientY }),
          false,
        );
      },
      { passive: false },
    );

    return () => {
      offWheel();
      offGestureStart();
      offGestureChange();
    };
  });

  const onKeydown = (event: KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const pan = {
      ArrowLeft: [KEY_PAN, 0],
      ArrowRight: [-KEY_PAN, 0],
      ArrowUp: [0, KEY_PAN],
      ArrowDown: [0, -KEY_PAN],
    }[event.key];
    if (event.key === "+" || event.key === "=") zoomAt(scale * STEP_ZOOM);
    else if (event.key === "-" || event.key === "_") zoomAt(scale / STEP_ZOOM);
    else if (event.key === "0") zoomAt(1);
    else if (pan) {
      x += pan[0];
      y += pan[1];
      zoomAt(scale);
    } else return;
    event.preventDefault();
  };
</script>

<svelte:document onclick={onDocumentClick} onkeydown={onDocumentKeydown} />
<svelte:window onresize={measure} />

<dialog
  bind:this={dialog}
  class="lightbox theme-dark fixed inset-0 m-0 h-dvh max-h-none w-dvw max-w-none flex-col overflow-hidden border-0 bg-transparent p-0 text-ink open:flex"
  class:closing
  aria-label={alt ? `Image: ${alt}` : "Image"}
  oncancel={(event) => {
    // Escape would close it at once; fade it out instead.
    event.preventDefault();
    close();
  }}
  onclose={onClose}
  onkeydown={onKeydown}
>
  <div
    class="bar relative z-10 flex shrink-0 items-center gap-2 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3"
    class:hidden-chrome={!chrome}
    onfocusin={() => (chrome = true)}
  >
    <a
      class="tool mr-auto"
      href={src}
      target="_blank"
      rel="noopener"
      aria-label="Open the original image in a new tab"
      title="Open original"
    >
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path d="M9 2.75h4.25V7M13 3L7.5 8.5M11.5 9.5v3a.75.75 0 0 1-.75.75h-7a.75.75 0 0 1-.75-.75v-7a.75.75 0 0 1 .75-.75h3" />
      </svg>
    </a>
    <button
      type="button"
      class="tool"
      aria-label="Zoom out"
      title="Zoom out (−)"
      disabled={!zoomed}
      onclick={() => zoomAt(scale / STEP_ZOOM)}
    >
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8h9" /></svg>
    </button>
    <button
      type="button"
      class="tool wide font-label text-[0.72rem] tracking-[0.08em]"
      aria-label="Fit to screen, now at {percent}%"
      title="Fit to screen (0)"
      onclick={() => zoomAt(1)}
    >
      {percent}%
    </button>
    <button
      type="button"
      class="tool"
      aria-label="Zoom in"
      title="Zoom in (+)"
      disabled={scale >= maxScale - 0.01}
      onclick={() => zoomAt(scale * STEP_ZOOM)}
    >
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8h9M8 3.5v9" /></svg>
    </button>
    <!-- The dialog focuses this as it opens. Svelte only allows autofocus
         directly inside a dialog. -->
    <!-- svelte-ignore a11y_autofocus -->
    <button
      type="button"
      class="tool ml-2"
      aria-label="Close"
      title="Close (Esc)"
      autofocus
      onclick={close}
    >
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 3.5l9 9M12.5 3.5l-9 9" /></svg>
    </button>
  </div>

  <div
    bind:this={stage}
    class="stage relative min-h-0 flex-1 touch-none select-none"
    onpointerdown={onPointerDown}
    onpointermove={onPointerMove}
    onpointerup={onPointerUp}
    onpointercancel={onPointerUp}
    role="presentation"
  >
    <img
      bind:this={picture}
      class="absolute inset-0 m-auto max-h-full max-w-full"
      class:settling
      style:transform="translate3d({x}px, {y}px, 0) scale({scale})"
      style:cursor={panning ? "grabbing" : zoomed ? "grab" : "zoom-in"}
      draggable="false"
      onload={measure}
      {src}
      {alt}
    />
  </div>

  {#if alt}
    <p
      class="bar relative z-10 m-0 max-h-[28dvh] shrink-0 overflow-y-auto overscroll-contain px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] text-center text-[0.9em] leading-relaxed text-ink-muted"
      class:hidden-chrome={!chrome}
    >
      <span class="mx-auto block max-w-[42rem]">{alt}</span>
    </p>
  {/if}
</dialog>

<style>
  .lightbox::backdrop {
    background: rgb(2 3 8 / 0.95);
    backdrop-filter: blur(16px);
  }

  .lightbox[open],
  .lightbox[open]::backdrop {
    animation: lightbox-in 240ms ease-out;
  }

  .lightbox[open] .stage {
    animation: stage-in 320ms cubic-bezier(0.2, 0.7, 0.1, 1);
  }

  .lightbox.closing,
  .lightbox.closing::backdrop {
    animation: lightbox-out 200ms ease-in forwards;
  }

  /* The toolbar and description sit over the image once it's zoomed in
     far enough to reach them. */
  .bar {
    background: rgb(2 3 8 / 0.72);
    backdrop-filter: blur(12px);
    transition: opacity 200ms ease;
  }

  .bar.hidden-chrome {
    opacity: 0;
    pointer-events: none;
  }

  .tool {
    display: inline-flex;
    flex-shrink: 0;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    width: 2.75rem;
    height: 2.75rem;
    padding: 0;
    border-radius: 999px;
    border: 1px solid rgb(255 255 255 / 0.14);
    background: rgb(255 255 255 / 0.06);
    color: var(--color-ink-strong);
    transition:
      background-color 150ms ease,
      border-color 150ms ease,
      opacity 150ms ease;
  }

  .tool.wide {
    width: auto;
    min-width: 4.25rem;
    padding: 0 0.75rem;
  }

  .tool:hover:not(:disabled) {
    color: var(--color-ink-strong);
    background: rgb(255 255 255 / 0.12);
    border-color: rgb(255 255 255 / 0.28);
  }

  .tool:disabled {
    opacity: 0.35;
    cursor: default;
  }

  .tool svg {
    width: 1rem;
    height: 1rem;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.6;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  img {
    transform-origin: center;
    will-change: transform;
  }

  img.settling {
    transition: transform 240ms cubic-bezier(0.2, 0.7, 0.1, 1);
  }

  /* Keep the page behind from scrolling while the viewer is open. */
  :global(html:has(dialog.lightbox[open])) {
    overflow: hidden;
  }

  @keyframes lightbox-in {
    from {
      opacity: 0;
    }
  }

  @keyframes stage-in {
    from {
      transform: scale(0.96);
    }
  }

  @keyframes lightbox-out {
    to {
      opacity: 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    img.settling {
      transition: none;
    }
  }
</style>
