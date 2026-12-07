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
  let closeButton: HTMLButtonElement;

  let open = $state(false);
  let closing = $state(false);
  let closeTimer: ReturnType<typeof setTimeout> | undefined;
  // The image that opened the viewer, to hand focus back to.
  let opener: HTMLElement | null = null;

  let src = $state("");
  let alt = $state("");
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
    !target.closest("a, button") &&
    !target.closest("dialog")
      ? target
      : null;

  const enhance = () => {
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
  };

  // Also runs once the first page has loaded.
  afterNavigate(enhance);

  /**
   * Opens the viewer on `image`. `fromKeyboard` shows the focus ring on the
   * close button, as it would be after tabbing to it.
   */
  const show = async (image: HTMLImageElement, fromKeyboard: boolean) => {
    clearTimeout(closeTimer);
    closing = false;
    opener = image;
    src = image.currentSrc || image.src;
    alt = image.alt;
    chrome = true;
    reset(false);
    open = true;
    await tick();
    if (!dialog.open) dialog.showModal();
    // `focusVisible` isn't in TypeScript's DOM types yet.
    closeButton.focus({ focusVisible: fromKeyboard } as FocusOptions);
    // A cached image may not fire `load` again.
    if (picture.complete) measure();
  };

  const close = () => {
    if (!dialog.open || closing) return;
    clearTimeout(tapTimer);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      dialog.close();
      return;
    }
    closing = true;
    closeTimer = setTimeout(() => dialog.close(), CLOSE_DURATION);
  };

  // Escape would close the dialog at once; animate it out instead.
  const onCancel = (event: Event) => {
    event.preventDefault();
    close();
  };

  const onClose = () => {
    clearTimeout(closeTimer);
    closing = false;
    open = false;
    pointers.clear();
    gesture = null;
    if (opener?.isConnected) opener.focus();
    opener = null;
  };

  const onDocumentClick = (event: MouseEvent) => {
    const image = viewable(event.target);
    // A click from Enter or Space on the image has no pointer position.
    if (image) show(image, event.detail === 0);
  };

  const onDocumentKeydown = (event: KeyboardEvent) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const image = viewable(event.target);
    if (!image) return;
    // Space would otherwise scroll the page.
    event.preventDefault();
    show(image, true);
  };

  // ---- The view ----

  const clamp = (value: number, min: number, max: number) =>
    Math.min(max, Math.max(min, value));

  /** How far the image can move each way at `s` before an edge comes in. */
  const bounds = (s: number) => ({
    x: Math.max(0, (picture.offsetWidth * s - stage.clientWidth) / 2),
    y: Math.max(0, (picture.offsetHeight * s - stage.clientHeight) / 2),
  });

  /** Shows the image at `s`, moved by `nx`, `ny`, kept within bounds. */
  const view = (s: number, nx: number, ny: number, glide: boolean) => {
    s = clamp(s, 1, maxScale);
    const limit = bounds(s);
    scale = s;
    x = clamp(nx, -limit.x, limit.x);
    y = clamp(ny, -limit.y, limit.y);
    settling = glide;
  };

  const reset = (glide: boolean) => {
    scale = 1;
    x = 0;
    y = 0;
    settling = glide;
  };

  /** A point on screen, measured from the middle of the stage. */
  const fromCenter = (clientX: number, clientY: number) => {
    const rect = stage.getBoundingClientRect();
    return {
      x: clientX - (rect.left + rect.width / 2),
      y: clientY - (rect.top + rect.height / 2),
    };
  };

  /** Zooms to `s`, keeping the spot under a point on screen in place. */
  const zoomAt = (s: number, clientX: number, clientY: number, glide: boolean) => {
    const point = fromCenter(clientX, clientY);
    const next = clamp(s, 1, maxScale);
    view(
      next,
      point.x - ((point.x - x) * next) / scale,
      point.y - ((point.y - y) * next) / scale,
      glide,
    );
  };

  const zoomByStep = (factor: number) => {
    const rect = stage.getBoundingClientRect();
    zoomAt(
      scale * factor,
      rect.left + rect.width / 2,
      rect.top + rect.height / 2,
      true,
    );
  };

  const toggleZoom = (clientX: number, clientY: number) => {
    if (zoomed) reset(true);
    else zoomAt(TAP_ZOOM, clientX, clientY, true);
  };

  const measure = () => {
    if (!picture.offsetWidth) return;
    density = Math.max(1, picture.naturalWidth / picture.offsetWidth);
    view(scale, x, y, false);
  };

  // ---- Touch, pen and mouse ----

  type Point = { x: number; y: number };
  const pointers = new Map<number, Point>();
  let gesture:
    | { kind: "pan"; start: Point; from: Point }
    | { kind: "pinch"; scale: number; from: Point; middle: Point; distance: number }
    | null = null;
  // The press that might turn out to be a tap.
  let press: Point | null = null;
  let lastTap = { time: 0, x: 0, y: 0 };
  let tapTimer: ReturnType<typeof setTimeout> | undefined;

  /** Lets a drag go past the edge, but with growing resistance. */
  const resist = (value: number, limit: number) => {
    if (value > limit) return limit + (value - limit) * 0.3;
    if (value < -limit) return -limit + (value + limit) * 0.3;
    return value;
  };

  const startPan = (point: Point) => {
    gesture = { kind: "pan", start: point, from: { x, y } };
  };

  const startPinch = () => {
    const [a, b] = [...pointers.values()];
    gesture = {
      kind: "pinch",
      scale,
      from: { x, y },
      middle: fromCenter((a.x + b.x) / 2, (a.y + b.y) / 2),
      distance: Math.hypot(a.x - b.x, a.y - b.y) || 1,
    };
  };

  const onPointerDown = (event: PointerEvent) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    stage.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    settling = false;
    if (pointers.size === 1) {
      press = { x: event.clientX, y: event.clientY };
      startPan(press);
    } else {
      press = null;
      if (pointers.size === 2) startPinch();
    }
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
      const [a, b] = [...pointers.values()];
      const middle = fromCenter((a.x + b.x) / 2, (a.y + b.y) / 2);
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      // Past the limits, the image gives a little and springs back.
      const s = clamp(
        (gesture.scale * distance) / gesture.distance,
        0.6,
        maxScale * 1.4,
      );
      // Keep the spot first pinched under the fingers as they move.
      scale = s;
      x = middle.x - ((gesture.middle.x - gesture.from.x) * s) / gesture.scale;
      y = middle.y - ((gesture.middle.y - gesture.from.y) * s) / gesture.scale;
    }
  };

  const onPointerUp = (event: PointerEvent) => {
    if (!pointers.delete(event.pointerId)) return;
    if (pointers.size === 1) {
      // One finger lifted from a pinch; carry on panning with the other.
      startPan([...pointers.values()][0]);
      return;
    }
    if (pointers.size > 0) {
      if (pointers.size === 2) startPinch();
      return;
    }
    gesture = null;
    panning = false;
    // Spring back within the limits.
    const s = clamp(scale, 1, maxScale);
    view(s, (x * s) / scale, (y * s) / scale, true);
    if (press && event.type === "pointerup") onTap(event);
    press = null;
  };

  const onTap = (event: PointerEvent) => {
    const rect = picture.getBoundingClientRect();
    const onImage =
      event.clientX >= rect.left &&
      event.clientX <= rect.right &&
      event.clientY >= rect.top &&
      event.clientY <= rect.bottom;

    // A mouse click acts at once; there's no double-tap to wait for.
    if (event.pointerType === "mouse") {
      if (onImage) toggleZoom(event.clientX, event.clientY);
      else close();
      return;
    }

    const now = performance.now();
    if (
      now - lastTap.time < DOUBLE_TAP_TIME &&
      Math.hypot(event.clientX - lastTap.x, event.clientY - lastTap.y) <
        DOUBLE_TAP_DISTANCE
    ) {
      clearTimeout(tapTimer);
      lastTap.time = 0;
      toggleZoom(event.clientX, event.clientY);
      return;
    }
    lastTap = { time: now, x: event.clientX, y: event.clientY };
    clearTimeout(tapTimer);
    tapTimer = setTimeout(() => {
      if (onImage) chrome = !chrome;
      else close();
    }, DOUBLE_TAP_TIME);
  };

  // The wheel, and a pinch on a trackpad, which arrives as the wheel with
  // Ctrl held.
  const onWheel = (event: WheelEvent) => {
    event.preventDefault();
    const lines = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1;
    const rate = event.ctrlKey ? 0.01 : 0.0015;
    zoomAt(
      scale * Math.exp(-event.deltaY * lines * rate),
      event.clientX,
      event.clientY,
      false,
    );
  };

  // Safari's own pinch events. On a Mac trackpad they're the only sign of
  // a pinch; on iPhone the pointers above handle it, and these are only
  // stopped so the page itself doesn't zoom.
  type GestureEvent = UIEvent & { scale: number; clientX: number; clientY: number };
  let gestureScale = 1;
  const onGestureStart = (event: Event) => {
    event.preventDefault();
    gestureScale = scale;
  };
  const onGestureChange = (event: Event) => {
    event.preventDefault();
    if (pointers.size > 0) return;
    const { scale: pinch, clientX, clientY } = event as GestureEvent;
    zoomAt(gestureScale * pinch, clientX, clientY, false);
  };

  $effect(() => {
    // Listeners that can cancel the browser's own zoom can't be passive.
    const options = { passive: false };
    stage.addEventListener("wheel", onWheel, options);
    dialog.addEventListener("gesturestart", onGestureStart, options);
    dialog.addEventListener("gesturechange", onGestureChange, options);
    return () => {
      stage.removeEventListener("wheel", onWheel);
      dialog.removeEventListener("gesturestart", onGestureStart);
      dialog.removeEventListener("gesturechange", onGestureChange);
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
    if (event.key === "+" || event.key === "=") zoomByStep(STEP_ZOOM);
    else if (event.key === "-" || event.key === "_") zoomByStep(1 / STEP_ZOOM);
    else if (event.key === "0") reset(true);
    else if (pan && zoomed) view(scale, x + pan[0], y + pan[1], true);
    else return;
    event.preventDefault();
  };
</script>

<svelte:document onclick={onDocumentClick} onkeydown={onDocumentKeydown} />
<svelte:window onresize={() => open && measure()} />

<dialog
  bind:this={dialog}
  class="lightbox fixed inset-0 m-0 h-dvh max-h-none w-dvw max-w-none flex-col overflow-hidden border-0 bg-transparent p-0 text-ink open:flex"
  class:closing
  aria-label={alt ? `Image: ${alt}` : "Image"}
  oncancel={onCancel}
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
      onclick={() => zoomByStep(1 / STEP_ZOOM)}
    >
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8h9" /></svg>
    </button>
    <button
      type="button"
      class="tool wide font-label text-[0.72rem] tracking-[0.08em]"
      aria-label="Fit to screen, now at {percent}%"
      title="Fit to screen (0)"
      onclick={() => reset(true)}
    >
      {percent}%
    </button>
    <button
      type="button"
      class="tool"
      aria-label="Zoom in"
      title="Zoom in (+)"
      disabled={scale >= maxScale - 0.01}
      onclick={() => zoomByStep(STEP_ZOOM)}
    >
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8h9M8 3.5v9" /></svg>
    </button>
    <button
      bind:this={closeButton}
      type="button"
      class="tool ml-2"
      aria-label="Close"
      title="Close (Esc)"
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
      class="absolute inset-0 m-auto block max-h-full max-w-full rounded-none"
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
    .lightbox[open],
    .lightbox[open]::backdrop,
    .lightbox[open] .stage,
    .lightbox.closing,
    .lightbox.closing::backdrop {
      animation: none;
    }

    img.settling {
      transition: none;
    }
  }
</style>
