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
  const tool =
    "box-border inline-flex h-11 shrink-0 items-center justify-center rounded-full border border-white/14 bg-white/6 text-ink-strong transition-[background-color,border-color,opacity] duration-150 not-disabled:hover:border-white/28 not-disabled:hover:bg-white/12 not-disabled:hover:text-ink-strong disabled:cursor-default disabled:opacity-35";
  const iconTool = `${tool} w-11 p-0`;
</script>

{#snippet icon(path: string)}
  <svg
    class="size-4"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    stroke-width="1.6"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path d={path} />
  </svg>
{/snippet}

<svelte:document onclick={onDocumentClick} onkeydown={onDocumentKeydown} />
<svelte:window onresize={measure} />

<dialog
  bind:this={dialog}
  class={[
    "theme-dark fixed inset-0 m-0 h-dvh max-h-none w-dvw max-w-none flex-col overflow-hidden border-0 bg-transparent p-0 text-ink backdrop:bg-[rgb(2_3_8/0.95)] backdrop:backdrop-blur-lg open:flex",
    closing.closing
      ? "animate-fade-out backdrop:animate-fade-out"
      : "animate-fade-in backdrop:animate-fade-in",
  ]}
  aria-label={alt ? `Image: ${alt}` : "Image"}
  oncancel={(event) => {
    // Escape would close it at once; fade it out instead.
    event.preventDefault();
    closing.start();
  }}
  onclose={onClose}
  onkeydown={onKeydown}
>
  <!-- The image reaches under the bars once it's zoomed in. -->
  <div
    class={[
      "relative z-10 flex shrink-0 items-center gap-2 bg-[rgb(2_3_8/0.72)] px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 backdrop-blur-md transition-opacity duration-200",
      !controlsShown && "pointer-events-none opacity-0",
    ]}
    onfocusin={() => (controlsShown = true)}
  >
    <a
      class="{iconTool} mr-auto"
      href={src}
      target="_blank"
      rel="noopener"
      aria-label="Open the original image in a new tab"
      title="Open original"
    >
      {@render icon("M9 2.75h4.25V7M13 3L7.5 8.5M11.5 9.5v3a.75.75 0 0 1-.75.75h-7a.75.75 0 0 1-.75-.75v-7a.75.75 0 0 1 .75-.75h3")}
    </a>
    <button
      type="button"
      class={iconTool}
      aria-label="Zoom out"
      title="Zoom out (−)"
      disabled={!zoomed}
      onclick={() => zoomAt(scale / STEP_ZOOM)}
    >
      {@render icon("M3.5 8h9")}
    </button>
    <button
      type="button"
      class="{tool} min-w-17 px-3 py-0 font-label text-[0.72rem] tracking-[0.08em]"
      aria-label="Fit to screen, now at {percent}%"
      title="Fit to screen (0)"
      onclick={() => zoomAt(1)}
    >
      {percent}%
    </button>
    <button
      type="button"
      class={iconTool}
      aria-label="Zoom in"
      title="Zoom in (+)"
      disabled={scale >= maxScale - 0.01}
      onclick={() => zoomAt(scale * STEP_ZOOM)}
    >
      {@render icon("M3.5 8h9M8 3.5v9")}
    </button>
    <!-- Svelte only allows autofocus directly inside a dialog. -->
    <!-- svelte-ignore a11y_autofocus -->
    <button
      type="button"
      class="{iconTool} ml-2"
      aria-label="Close"
      title="Close (Esc)"
      autofocus
      onclick={() => closing.start()}
    >
      {@render icon("M3.5 3.5l9 9M12.5 3.5l-9 9")}
    </button>
  </div>

  <div
    bind:this={stage}
    class="relative min-h-0 flex-1 animate-stage-in touch-none select-none"
    onpointerdown={onPointerDown}
    onpointermove={onPointerMove}
    onpointerup={onPointerUp}
    onpointercancel={onPointerUp}
    role="presentation"
  >
    <img
      bind:this={picture}
      class={[
        "absolute inset-0 m-auto max-h-full max-w-full origin-center will-change-transform",
        panning ? "cursor-grabbing" : zoomed ? "cursor-grab" : "cursor-zoom-in",
        settling &&
          "transition-transform duration-240 ease-settle motion-reduce:transition-none",
      ]}
      style:transform="translate3d({x}px, {y}px, 0) scale({scale})"
      draggable="false"
      onload={measure}
      {src}
      {alt}
    />
  </div>

  {#if alt}
    <p
      class={[
        "relative z-10 m-0 max-h-[28dvh] shrink-0 overflow-y-auto overscroll-contain bg-[rgb(2_3_8/0.72)] px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] text-center text-[0.9em] leading-relaxed text-ink-muted backdrop-blur-md transition-opacity duration-200",
        !controlsShown && "pointer-events-none opacity-0",
      ]}
    >
      <span class="mx-auto block max-w-[42rem]">{alt}</span>
    </p>
  {/if}
</dialog>
