<!--
  @component
  A fixed, full-viewport field of stars behind the whole site.

  Stars sit on three depth layers that drift slowly and shift with scrolling
  for a sense of parallax. Some twinkle, the brightest carry small diffraction
  spikes, and the occasional shooting star crosses the sky. With `motes`,
  soft points of light also float through the view, like drifting memories.

  The stars drift only a few pixels a second, so the sky redraws 20 times a
  second, and on every frame while a shooting star is crossing or the page
  is scrolling. The animation pauses while the tab is hidden, and a single
  still frame is drawn for people who prefer reduced motion.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { onFrame } from "./frame-clock.ts";
  import { prefersReducedMotion } from "#lib/motion.ts";

  let {
    density = 1,
    motes = 0,
    shootingStars = true,
  }: {
    /** Multiplies the number of stars. */
    density?: number;
    /** The number of floating motes of light. */
    motes?: number;
    shootingStars?: boolean;
  } = $props();

  type Star = {
    x: number;
    y: number;
    layer: number;
    radius: number;
    alpha: number;
    color: number;
    twinkleSpeed: number;
    phase: number;
    bright: boolean;
  };

  type Mote = {
    x: number;
    y: number;
    vx: number;
    vy: number;
    radius: number;
    color: number;
    phase: number;
    age: number;
    life: number;
  };

  type Meteor = {
    x: number;
    y: number;
    vx: number;
    vy: number;
    age: number;
    life: number;
  };

  // Blue-white, white, pale gold, warm orange and deep blue starlight.
  const STAR_COLORS = [
    "206,222,255",
    "255,255,255",
    "255,236,200",
    "255,200,160",
    "160,190,255",
  ];
  const STAR_FILLS = STAR_COLORS.map((rgb) => `rgb(${rgb})`);
  const STAR_WEIGHTS = [0.34, 0.36, 0.16, 0.05, 0.09];
  // Starlight gold, memory cyan and nebula violet.
  const MOTE_COLORS = ["255,214,140", "140,220,255", "180,150,255"];

  // Depth layers: how far each one drifts and shifts with scrolling.
  const LAYERS = [
    { share: 0.55, scale: 0.55, drift: 1.2, parallax: 0.04 },
    { share: 0.32, scale: 0.85, drift: 2.6, parallax: 0.09 },
    { share: 0.13, scale: 1.25, drift: 5, parallax: 0.16 },
  ];

  let canvas: HTMLCanvasElement;

  const weighted = (weights: number[]) => {
    let roll = Math.random();
    for (let i = 0; i < weights.length; i++) {
      roll -= weights[i];
      if (roll <= 0) return i;
    }
    return 0;
  };

  const glowSprite = (rgb: string, size: number) => {
    const sprite = document.createElement("canvas");
    sprite.width = sprite.height = size;
    const ctx = sprite.getContext("2d")!;
    const r = size / 2;
    const gradient = ctx.createRadialGradient(r, r, 0, r, r, r);
    gradient.addColorStop(0, "rgba(255,255,255,1)");
    gradient.addColorStop(0.08, `rgba(${rgb},0.9)`);
    gradient.addColorStop(0.3, `rgba(${rgb},0.22)`);
    gradient.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
    return sprite;
  };

  onMount(() => {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reducedMotion = prefersReducedMotion();

    let width = 0;
    let height = 0;
    let dpr = 1;
    let stars: Star[] = [];
    let moteList: Mote[] = [];
    let meteors: Meteor[] = [];
    let starSprites: HTMLCanvasElement[] = [];
    let moteSprites: HTMLCanvasElement[] = [];
    let lastTick = 0;
    let drawnScroll = 0;
    let nextMeteor = 4 + Math.random() * 6;
    let elapsed = 0;

    const spawnMote = (preAge: boolean): Mote => {
      const mote: Mote = {
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 10,
        vy: -(3 + Math.random() * 9),
        radius: 6 + Math.random() * 16,
        color: weighted([0.5, 0.32, 0.18]),
        phase: Math.random() * Math.PI * 2,
        age: 0,
        life: 10 + Math.random() * 14,
      };
      if (preAge) mote.age = Math.random() * mote.life;
      return mote;
    };

    const spawnMeteor = (): Meteor => {
      const angle = (Math.PI / 180) * (18 + Math.random() * 22);
      const speed = 700 + Math.random() * 500;
      const direction = Math.random() < 0.5 ? 1 : -1;
      return {
        x:
          direction > 0
            ? Math.random() * width * 0.6
            : width * (0.4 + Math.random() * 0.6),
        y: Math.random() * height * 0.45,
        vx: Math.cos(angle) * speed * direction,
        vy: Math.sin(angle) * speed,
        age: 0,
        life: 0.7 + Math.random() * 0.5,
      };
    };

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      starSprites = STAR_COLORS.map((rgb) =>
        glowSprite(rgb, Math.ceil(24 * dpr)),
      );
      moteSprites = MOTE_COLORS.map((rgb) =>
        glowSprite(rgb, Math.ceil(64 * dpr)),
      );

      const count = Math.round(
        Math.min(900, (width * height) / 2600) * density,
      );
      stars = [];
      LAYERS.forEach((layer, index) => {
        for (let i = 0; i < Math.round(count * layer.share); i++) {
          const bright = index === 2 && Math.random() < 0.12;
          stars.push({
            x: Math.random() * width,
            y: Math.random() * height,
            layer: index,
            radius:
              (0.35 + Math.pow(Math.random(), 2.5) * 0.9) *
              layer.scale *
              (bright ? 1.6 : 1),
            alpha: 0.35 + Math.random() * 0.65,
            color: weighted(STAR_WEIGHTS),
            twinkleSpeed:
              Math.random() < 0.4 ? 0.6 + Math.random() * 2.4 : 0,
            phase: Math.random() * Math.PI * 2,
            bright,
          });
        }
      });
      // Stars add their light together, so the order they're drawn in
      // doesn't matter. Grouping them by how they're drawn and their color
      // means the fill color changes only a few times a frame.
      const kind = (star: Star) =>
        star.bright ? 2 : star.radius > 0.7 ? 1 : 0;
      stars.sort((a, b) => kind(a) - kind(b) || a.color - b.color);
      moteList = Array.from({ length: motes }, () => spawnMote(true));
    };

    const wrap = (value: number, size: number) =>
      ((value % size) + size) % size;

    const draw = (seconds: number) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.globalCompositeOperation = "lighter";
      const scroll = window.scrollY;
      drawnScroll = scroll;
      let fill = -1;

      for (const star of stars) {
        const layer = LAYERS[star.layer];
        const x = wrap(star.x - seconds * layer.drift, width);
        const y = wrap(star.y - scroll * layer.parallax, height);
        const twinkle = star.twinkleSpeed
          ? 0.55 + 0.45 * Math.sin(seconds * star.twinkleSpeed + star.phase)
          : 1;
        const alpha = star.alpha * twinkle;
        ctx.globalAlpha = alpha;
        if (star.bright) {
          const s = star.radius * 14;
          ctx.drawImage(starSprites[star.color], x - s / 2, y - s / 2, s, s);
          // Faint diffraction spikes.
          ctx.globalAlpha = alpha * 0.45;
          if (fill !== star.color) {
            fill = star.color;
            ctx.fillStyle = STAR_FILLS[fill];
          }
          const spike = star.radius * 9;
          ctx.fillRect(x - spike, y - 0.3, spike * 2, 0.6);
          ctx.fillRect(x - 0.3, y - spike, 0.6, spike * 2);
        } else if (star.radius > 0.7) {
          const s = star.radius * 7;
          ctx.drawImage(starSprites[star.color], x - s / 2, y - s / 2, s, s);
        } else {
          if (fill !== star.color) {
            fill = star.color;
            ctx.fillStyle = STAR_FILLS[fill];
          }
          const d = star.radius * 2;
          ctx.fillRect(x - star.radius, y - star.radius, d, d);
        }
      }

      for (const mote of moteList) {
        const t = mote.age / mote.life;
        const fade = Math.sin(Math.PI * t);
        ctx.globalAlpha =
          fade * (0.35 + 0.2 * Math.sin(seconds * 1.3 + mote.phase));
        const x = mote.x + Math.sin(seconds * 0.4 + mote.phase) * 14;
        const s = mote.radius * 2;
        ctx.drawImage(moteSprites[mote.color], x - s / 2, mote.y - s / 2, s, s);
      }

      for (const meteor of meteors) {
        const t = meteor.age / meteor.life;
        const alpha = Math.sin(Math.PI * t);
        const speed = Math.hypot(meteor.vx, meteor.vy);
        const length = 140;
        const tailX = meteor.x - (meteor.vx / speed) * length;
        const tailY = meteor.y - (meteor.vy / speed) * length;
        const gradient = ctx.createLinearGradient(
          meteor.x,
          meteor.y,
          tailX,
          tailY,
        );
        gradient.addColorStop(0, `rgba(255,255,255,${alpha})`);
        gradient.addColorStop(0.3, `rgba(190,215,255,${alpha * 0.5})`);
        gradient.addColorStop(1, "rgba(190,215,255,0)");
        ctx.globalAlpha = 1;
        ctx.strokeStyle = gradient;
        ctx.lineWidth = 1.4;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(meteor.x, meteor.y);
        ctx.lineTo(tailX, tailY);
        ctx.stroke();
      }

      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
    };

    const update = (dt: number) => {
      elapsed += dt;
      for (let i = 0; i < moteList.length; i++) {
        const mote = moteList[i];
        mote.age += dt;
        mote.x += mote.vx * dt;
        mote.y += mote.vy * dt;
        if (mote.age >= mote.life) moteList[i] = spawnMote(false);
      }
      if (shootingStars) {
        nextMeteor -= dt;
        if (nextMeteor <= 0) {
          meteors.push(spawnMeteor());
          nextMeteor = 7 + Math.random() * 10;
        }
      }
      for (const meteor of meteors) {
        meteor.age += dt;
        meteor.x += meteor.vx * dt;
        meteor.y += meteor.vy * dt;
      }
      meteors = meteors.filter((meteor) => meteor.age < meteor.life);
    };

    const tick = (time: number) => {
      // Don't jump ahead after the tab has been hidden.
      const dt = Math.min(0.1, lastTick ? (time - lastTick) / 1000 : 0);
      lastTick = time;
      update(dt);
      draw(elapsed);
    };

    resize();
    draw(0);
    const stop = reducedMotion
      ? undefined
      : onFrame(tick, () =>
          meteors.length > 0 || window.scrollY !== drawnScroll ? 0 : 1,
        );

    const onResize = () => {
      // Mobile browsers resize the viewport as their toolbars show and hide;
      // keep the same sky through those small height changes.
      const sameWidth = Math.abs(window.innerWidth - width) < 1;
      if (sameWidth && Math.abs(window.innerHeight - height) < 160) return;
      resize();
      draw(elapsed);
    };
    // With motion reduced there's no loop, so redraw for the parallax.
    const onScroll = () => {
      if (reducedMotion) draw(elapsed);
    };
    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", onScroll, { passive: true });

    return () => {
      stop?.();
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onScroll);
    };
  });
</script>

<canvas
  bind:this={canvas}
  class="pointer-events-none fixed inset-0 z-0 size-full"
  aria-hidden="true"
></canvas>
