<script lang="ts">
  import { afterNavigate } from "$app/navigation";
  import { tick } from "svelte";
  import { on } from "svelte/events";
  import { Closing } from "#lib/closing.svelte.ts";
  import { clamp } from "#lib/math.ts";

  type Point = { x: number; y: number };

  const CENTER: Point = { x: 0, y: 0 };
  const DOUBLE_TAP_MS = 280;
  const DOUBLE_TAP_DISTANCE = 30;
  const MAX_TAP_MOVEMENT = 8;
  const TAP_ZOOM = 2.5;
  const STEP_ZOOM = 1.6;
  const KEY_PAN = 80;

  let dialog: HTMLDialogElement;
  let stage: HTMLDivElement;
  let picture: HTMLImageElement;

  let src = $state("");
  let alt = $state("");
  const closing = new Closing(() => dialog);
  let controlsShown = $state(true);

  let scale = $state(1);
  let x = $state(0);
  let y = $state(0);
  let settling = $state(false);
  let panning = $state(false);
  let imagePixelsPerFittedPixel = $state(1);

  const maxScale = $derived(clamp(imagePixelsPerFittedPixel * 2, 4, 12));
  const percent = $derived(Math.round((scale / imagePixelsPerFittedPixel) * 100));
  const zoomed = $derived(scale > 1.01);

  // Images inside links are left alone, so the links still work.
  const viewable = (target: EventTarget | null) =>
    target instanceof HTMLImageElement &&
    target.closest("article") &&
    !target.closest("a, button, dialog")
      ? target
      : null;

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

  const show = async (image: HTMLImageElement) => {
    src = image.currentSrc || image.src;
    alt = image.alt;
    controlsShown = true;
    zoomAt(1, CENTER, false);
    await tick();
    dialog.showModal();
    // A cached image may not fire `load` again.
    if (picture.complete) measure();
  };

  const onClose = () => {
    closing.reset();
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

  const panLimitsAt = (scale: number) => ({
    x: Math.max(0, (picture.offsetWidth * scale - stage.clientWidth) / 2),
    y: Math.max(0, (picture.offsetHeight * scale - stage.clientHeight) / 2),
  });

  const fromStageCenter = (point: Point): Point => {
    const rect = stage.getBoundingClientRect();
    return {
      x: point.x - (rect.left + rect.width / 2),
      y: point.y - (rect.top + rect.height / 2),
    };
  };

  const zoomAt = (wanted: number, fixedPoint = CENTER, glide = true) => {
    const next = clamp(wanted, 1, maxScale);
    const limit = panLimitsAt(next);
    x = clamp(
      fixedPoint.x - ((fixedPoint.x - x) * next) / scale,
      -limit.x,
      limit.x,
    );
    y = clamp(
      fixedPoint.y - ((fixedPoint.y - y) * next) / scale,
      -limit.y,
      limit.y,
    );
    scale = next;
    settling = glide;
  };

  const measure = () => {
    if (!picture.offsetWidth) return;
    imagePixelsPerFittedPixel = Math.max(
      1,
      picture.naturalWidth / picture.offsetWidth,
    );
    zoomAt(scale, CENTER, false);
  };

  const pointers = new Map<number, Point>();
  let gesture:
    | { kind: "pan"; start: Point; from: Point }
    | { kind: "pinch"; scale: number; from: Point; middle: Point; distance: number }
    | null = null;
  let possibleTap: Point | null = null;
  let lastTap = { time: 0, x: 0, y: 0 };
  let tapTimer: ReturnType<typeof setTimeout> | undefined;

  const middleOf = (a: Point, b: Point) =>
    fromStageCenter({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

  const beginGesture = () => {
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

  const resistPastEdge = (value: number, limit: number) =>
    clamp(value, -limit, limit) + (value - clamp(value, -limit, limit)) * 0.3;

  const onPointerDown = (event: PointerEvent) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    stage.setPointerCapture(event.pointerId);
    const point = { x: event.clientX, y: event.clientY };
    pointers.set(event.pointerId, point);
    possibleTap = pointers.size === 1 ? point : null;
    settling = false;
    beginGesture();
  };

  const onPointerMove = (event: PointerEvent) => {
    if (!pointers.has(event.pointerId)) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (gesture?.kind === "pan") {
      const dx = event.clientX - gesture.start.x;
      const dy = event.clientY - gesture.start.y;
      if (possibleTap && Math.hypot(dx, dy) <= MAX_TAP_MOVEMENT) return;
      possibleTap = null;
      panning = true;
      const limit = panLimitsAt(scale);
      x = resistPastEdge(gesture.from.x + dx, limit.x);
      y = resistPastEdge(gesture.from.y + dy, limit.y);
    } else if (gesture?.kind === "pinch") {
      const [a, b] = pointers.values();
      const middle = middleOf(a, b);
      // Past the limits, the image gives a little and springs back.
      const s = clamp(
        (gesture.scale * Math.hypot(a.x - b.x, a.y - b.y)) / gesture.distance,
        0.6,
        maxScale * 1.4,
      );
      // Keeps the spot first pinched under the fingers as they move.
      x = middle.x - ((gesture.middle.x - gesture.from.x) * s) / gesture.scale;
      y = middle.y - ((gesture.middle.y - gesture.from.y) * s) / gesture.scale;
      scale = s;
    }
  };

  const onPointerUp = (event: PointerEvent) => {
    if (!pointers.delete(event.pointerId)) return;
    const fingersStillDown = pointers.size > 0;
    if (fingersStillDown) return beginGesture();
    gesture = null;
    panning = false;
    zoomAt(scale);
    if (possibleTap && event.type === "pointerup") onTap(event);
    possibleTap = null;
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
      zoomed ? zoomAt(1) : zoomAt(TAP_ZOOM, fromStageCenter(point));

    // A mouse has no double-tap to wait for.
    if (event.pointerType === "mouse") {
      if (onImage) toggleZoom();
      else closing.start();
      return;
    }

    clearTimeout(tapTimer);
    const now = performance.now();
    if (
      now - lastTap.time < DOUBLE_TAP_MS &&
      Math.hypot(point.x - lastTap.x, point.y - lastTap.y) < DOUBLE_TAP_DISTANCE
    ) {
      lastTap.time = 0;
      toggleZoom();
      return;
    }
    lastTap = { time: now, ...point };
    tapTimer = setTimeout(() => {
      if (onImage) controlsShown = !controlsShown;
      else closing.start();
    }, DOUBLE_TAP_MS);
  };

  // Listeners that cancel the browser's own zoom can't be passive, which
  // Svelte's `onwheel` is.
  $effect(() => {
    const offWheel = on(
      stage,
      "wheel",
      (event) => {
        event.preventDefault();
        const lines = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1;
        // Browsers report a trackpad pinch as the wheel with Ctrl held.
        const rate = event.ctrlKey ? 0.01 : 0.0015;
        zoomAt(
          scale * Math.exp(-event.deltaY * lines * rate),
          fromStageCenter({ x: event.clientX, y: event.clientY }),
          false,
        );
      },
      { passive: false },
    );

    // On a Mac trackpad, Safari's own events are the only sign of a pinch. On
    // iPhone the pointers handle it, and these are only stopped so the page
    // itself doesn't zoom.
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
          fromStageCenter({ x: pinch.clientX, y: pinch.clientY }),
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
  class:closing={closing.closing}
  aria-label={alt ? `Image: ${alt}` : "Image"}
  oncancel={(event) => {
    // Escape would close it at once; fade it out instead.
    event.preventDefault();
    closing.start();
  }}
  onclose={onClose}
  onkeydown={onKeydown}
>
  <div
    class="bar relative z-10 flex shrink-0 items-center gap-2 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3"
    class:hidden-chrome={!controlsShown}
    onfocusin={() => (controlsShown = true)}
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
    <!-- Svelte only allows autofocus directly inside a dialog. -->
    <!-- svelte-ignore a11y_autofocus -->
    <button
      type="button"
      class="tool ml-2"
      aria-label="Close"
      title="Close (Esc)"
      autofocus
      onclick={() => closing.start()}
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
      class:hidden-chrome={!controlsShown}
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

  /* The image reaches under these once it's zoomed in. */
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
