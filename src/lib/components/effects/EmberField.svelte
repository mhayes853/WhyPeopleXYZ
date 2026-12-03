<!--
  @component
  A canvas of drifting golden sparks.

  In `burst` mode, sparks and light streaks stream outward from an origin
  point, like embers thrown off by an explosion of light. In `ambient` mode,
  they rise slowly from the bottom of the canvas. Both modes also scatter
  faint twinkling dust across the whole canvas.

  The animation pauses while the canvas is off screen or the tab is hidden,
  and a single still frame is drawn for people who prefer reduced motion.
-->
<script lang="ts">
  import { onMount } from "svelte";

  let {
    mode = "burst",
    originX = 0.5,
    originY = 0.4,
    density = 1,
    class: className = "",
  }: {
    mode?: "burst" | "ambient";
    /** The burst origin, in CSS pixels from the canvas's left edge, or a fraction of its width when ≤ 1. */
    originX?: number;
    /** The burst origin, in CSS pixels from the canvas's top edge, or a fraction of its height when ≤ 1. */
    originY?: number;
    /** Multiplies the number of particles. */
    density?: number;
    class?: string;
  } = $props();

  type Particle = {
    x: number;
    y: number;
    vx: number;
    vy: number;
    age: number;
    life: number;
    size: number;
    sprite: number;
    streak: boolean;
    twinkle: number;
  };

  type Dust = { x: number; y: number; size: number; phase: number; speed: number };

  // Hot white-gold, gold, ember orange and a rare violet spark.
  const COLORS = ["255,244,214", "255,196,98", "255,128,52", "190,150,255"];
  const COLOR_WEIGHTS = [0.3, 0.42, 0.22, 0.06];

  let canvas: HTMLCanvasElement;

  const pickColor = () => {
    let roll = Math.random();
    for (let i = 0; i < COLOR_WEIGHTS.length; i++) {
      roll -= COLOR_WEIGHTS[i];
      if (roll <= 0) return i;
    }
    return 0;
  };

  // A soft glowing dot per color, drawn once and stamped for every particle.
  const makeSprites = (dpr: number) =>
    COLORS.map((rgb) => {
      const size = Math.ceil(32 * dpr);
      const sprite = document.createElement("canvas");
      sprite.width = sprite.height = size;
      const ctx = sprite.getContext("2d")!;
      const r = size / 2;
      const gradient = ctx.createRadialGradient(r, r, 0, r, r, r);
      gradient.addColorStop(0, `rgba(255,255,255,1)`);
      gradient.addColorStop(0.12, `rgba(${rgb},0.95)`);
      gradient.addColorStop(0.35, `rgba(${rgb},0.28)`);
      gradient.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, size, size);
      return sprite;
    });

  onMount(() => {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let sprites: HTMLCanvasElement[] = [];
    let particles: Particle[] = [];
    let dust: Dust[] = [];
    let frame = 0;
    let last = 0;
    let visible = true;

    const origin = () => ({
      x: originX <= 1 ? originX * width : originX,
      y: originY <= 1 ? originY * height : originY,
    });

    const spawn = (preAge: boolean): Particle => {
      const streak = Math.random() < 0.24;
      const life = 5 + Math.random() * 9;
      let x: number;
      let y: number;
      let vx: number;
      let vy: number;
      if (mode === "burst") {
        const o = origin();
        const angle = Math.random() * Math.PI * 2;
        // Most sparks are slow; a few fly out fast.
        const speed = 10 + Math.pow(Math.random(), 2.2) * (streak ? 150 : 90);
        const start = Math.random() * 40;
        x = o.x + Math.cos(angle) * start;
        y = o.y + Math.sin(angle) * start;
        vx = Math.cos(angle) * speed;
        vy = Math.sin(angle) * speed - 6;
      } else {
        x = Math.random() * width;
        y = height + 10;
        vx = (Math.random() - 0.5) * 14;
        vy = -(8 + Math.random() * 28);
      }
      const particle: Particle = {
        x,
        y,
        vx,
        vy,
        age: 0,
        life,
        size: streak ? 0.9 + Math.random() * 0.8 : 0.6 + Math.pow(Math.random(), 3) * 3.2,
        sprite: pickColor(),
        streak,
        twinkle: Math.random() * Math.PI * 2,
      };
      if (preAge) {
        // Spread particles along their paths so the first frame is full.
        const t = Math.random() * life;
        if (mode === "ambient") particle.y = Math.random() * height;
        step(particle, t);
      }
      return particle;
    };

    const step = (p: Particle, dt: number) => {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      // A gentle drag and upward drift, like embers in warm air.
      const drag = Math.pow(0.985, dt * 60);
      p.vx *= drag;
      p.vy = p.vy * drag - 4 * dt;
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      sprites = makeSprites(dpr);
      const area = width * height;
      const count = Math.round(
        Math.min(mode === "burst" ? 420 : 90, area / (mode === "burst" ? 2800 : 9000)) * density,
      );
      particles = Array.from({ length: count }, () => spawn(true));
      dust = Array.from({ length: Math.round((area / 5200) * density) }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        size: 0.4 + Math.random() * 1.1,
        phase: Math.random() * Math.PI * 2,
        speed: 0.6 + Math.random() * 1.8,
      }));
    };

    const draw = (time: number) => {
      const seconds = time / 1000;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.globalCompositeOperation = "lighter";

      for (const d of dust) {
        const alpha = 0.12 + 0.3 * (0.5 + 0.5 * Math.sin(seconds * d.speed + d.phase));
        ctx.globalAlpha = alpha;
        const s = d.size * 6;
        ctx.drawImage(sprites[1], d.x - s / 2, d.y - s / 2, s, s);
      }

      for (const p of particles) {
        const t = p.age / p.life;
        // Fade in quickly, then out slowly.
        const fade = Math.min(1, t * 6) * Math.pow(1 - t, 1.4);
        const flicker = 0.75 + 0.25 * Math.sin(seconds * 6 + p.twinkle);
        const alpha = Math.max(0, fade * flicker);
        if (alpha <= 0.01) continue;
        ctx.globalAlpha = alpha;
        if (p.streak) {
          const speed = Math.hypot(p.vx, p.vy) || 1;
          const length = Math.min(26, 4 + speed * 0.2);
          const rgb = COLORS[p.sprite];
          ctx.strokeStyle = `rgba(${rgb},1)`;
          ctx.lineWidth = p.size;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - (p.vx / speed) * length, p.y - (p.vy / speed) * length);
          ctx.stroke();
        } else {
          const s = p.size * 7;
          ctx.drawImage(sprites[p.sprite], p.x - s / 2, p.y - s / 2, s, s);
        }
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
    };

    const tick = (time: number) => {
      const dt = Math.min(0.05, last ? (time - last) / 1000 : 0);
      last = time;
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        step(p, dt);
        const out = p.x < -40 || p.x > width + 40 || p.y < -40 || p.y > height + 40;
        if (p.age >= p.life || out) particles[i] = spawn(false);
      }
      draw(time);
      frame = requestAnimationFrame(tick);
    };

    const start = () => {
      if (reducedMotion || frame || !visible || document.hidden) return;
      last = 0;
      frame = requestAnimationFrame(tick);
    };

    const stop = () => {
      cancelAnimationFrame(frame);
      frame = 0;
    };

    resize();
    draw(0);
    start();

    const resizeObserver = new ResizeObserver(() => {
      resize();
      draw(performance.now());
    });
    resizeObserver.observe(canvas);

    const intersectionObserver = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) start();
      else stop();
    });
    intersectionObserver.observe(canvas);

    const onVisibility = () => (document.hidden ? stop() : start());
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      stop();
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  });
</script>

<canvas bind:this={canvas} class={className} aria-hidden="true"></canvas>
