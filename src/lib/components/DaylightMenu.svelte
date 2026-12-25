<script lang="ts">
  import morning from "#lib/assets/overlook-morning.webp";
  import midday from "#lib/assets/overlook-midday.webp";
  import evening from "#lib/assets/overlook-evening.webp";
  import { theme } from "#lib/theme.svelte.ts";
  import { END, nearestPreset, NOON, START, STEP } from "./effects/daylight.ts";
  import { sceneTime } from "./effects/scene-time.svelte.ts";

  const id = $props.id();
  const presets = [
    { label: "Morning", minutes: START, image: morning },
    { label: "Midday", minutes: NOON, image: midday },
    { label: "Evening", minutes: END, image: evening },
  ];
  let trigger: HTMLButtonElement;
  let panel = $state<HTMLDivElement>();
  const minutes = $derived(sceneTime.minutes);
  const nearest = $derived(nearestPreset(minutes));
  const digits = $derived(
    `${Math.floor(minutes / 60) % 12 || 12}:${String(minutes % 60).padStart(2, "0")}`,
  );
  const period = $derived(minutes < NOON ? "AM" : "PM");

  // The native popover sits above the page in the browser's top layer.
  function position() {
    if (!panel) return;
    const rect = trigger.getBoundingClientRect();
    panel.style.top = `${rect.bottom + window.scrollY + 13}px`;
    panel.style.right = `${document.documentElement.clientWidth - rect.right}px`;
  }
</script>

<svelte:window onresize={() => panel?.matches(":popover-open") && position()} />

<button
  bind:this={trigger}
  type="button"
  class="clock hidden light:grid"
  aria-label="Time of day"
  title="Time of day"
  popovertarget={id}
>
  <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" stroke-width="1.75" stroke-linecap="round">
    <circle cx="12" cy="12" r="9" />
    <path d="M12 6.8V12l3.6 2.2" />
  </svg>
</button>

{#if theme.current === "light"}
  <div
    bind:this={panel}
    {id}
    popover="auto"
    class:fixedTime={!sceneTime.automatic}
    role="group"
    aria-label="Time of day"
    onbeforetoggle={(event) => {
      if (event.newState === "open") position();
    }}
  >
    <div class="modes">
      <button type="button" aria-pressed={sceneTime.automatic}
        onclick={() => sceneTime.setAutomatic(true)}>Automatic</button>
      <button type="button" aria-pressed={!sceneTime.automatic}
        onclick={() => sceneTime.setAutomatic(false)}>Fixed time</button>
    </div>
    <div class="details">
      <div class="local" inert={!sceneTime.automatic}>
        Using local time · {sceneTime.now.toLocaleTimeString("en-US", {
          hour: "numeric", minute: "2-digit",
        })}
      </div>
      <div class="reveal" inert={sceneTime.automatic}>
        <div class="controls">
          <div class="step">
            <button type="button" aria-label="15 minutes earlier"
              disabled={minutes === START}
              onclick={() => sceneTime.setFixed(minutes - STEP)}>−</button>
            <output>{digits} <small>{period}</small></output>
            <button type="button" aria-label="15 minutes later"
              disabled={minutes === END}
              onclick={() => sceneTime.setFixed(minutes + STEP)}>+</button>
          </div>
          <div class="track">
            <input
              type="range"
              aria-label="Fixed time"
              aria-valuetext="{digits} {period}"
              min={START}
              max={END}
              step={STEP}
              value={minutes}
              oninput={(event) => sceneTime.setFixed(event.currentTarget.valueAsNumber)}
            />
          </div>
          <div class="presets">
            {#each presets as preset}
              <button
                type="button"
                class:nearest={nearest === preset.minutes}
                aria-pressed={minutes === preset.minutes}
                onclick={() => sceneTime.setFixed(preset.minutes)}
              >
                <img src={preset.image} alt="" loading="lazy" />
                <span>{preset.label}</span>
                {#if minutes === preset.minutes}
                  <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16">
                    <path d="m4.5 8 2.2 2.2 4.8-4.8" stroke="currentColor"
                      fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
                  </svg>
                {/if}
              </button>
            {/each}
          </div>
        </div>
      </div>
    </div>
  </div>
{/if}

<style>
  button {
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }

  .clock {
    place-items: center;
    width: 33px;
    height: 33px;
    border-radius: 50%;
    background: linear-gradient(160deg, #ffffffe8, #f3f7ff91);
    border: 1px solid #ffffffd9;
    box-shadow: 0 2px 7px #253f7524, 0 0 0 1px #455f880f;
    color: #273859;
    backdrop-filter: blur(10px);
  }

  [popover] {
    --muted: #525e76;
    position: absolute;
    inset: auto;
    margin: 0;
    box-sizing: border-box;
    width: 326px;
    max-width: calc(100vw - 40px);
    max-height: calc(100dvh - 5.5rem);
    padding: 14px 16px 15px;
    background: linear-gradient(140deg, #ffffffbd, transparent 73%), #f2f6fcda;
    backdrop-filter: blur(24px) saturate(1.35);
    border-radius: 20px;
    border: 1px solid #ffffffed;
    box-shadow:
      0 1px 3px #1d395512,
      0 0 0 1px #263d610f,
      0 14px 38px -8px #21396840,
      inset 0 1px 0 #fff;
    color: #171e32;
    font: 500 13px/1.35 var(--font-sans);
    letter-spacing: -0.015em;
    text-align: center;
  }

  .modes {
    position: relative;
    display: flex;
    padding: 3px;
    background: #344e7a15;
    box-shadow: inset 0 1px 2px #36436b0b;
    border-radius: 11px;
  }
  .modes::before {
    content: "";
    position: absolute;
    inset: 3px 50% 3px 3px;
    border-radius: 8px;
    background: white;
    box-shadow: 0 1px 4px #263f6c26;
  }
  .fixedTime .modes::before {
    transform: translateX(100%);
  }
  .modes button {
    position: relative;
    width: 50%;
    height: 30px;
    border-radius: 8px;
    color: var(--muted);
  }
  .modes [aria-pressed="true"] {
    color: inherit;
    font-weight: 600;
  }

  /* Overlap the two views so the controls unfold from the local-time row. */
  .details {
    display: grid;
  }
  .local, .reveal {
    grid-area: 1 / 1;
    align-self: start;
  }
  .reveal {
    display: grid;
    grid-template-rows: 1fr;
  }
  .reveal[inert] {
    grid-template-rows: 0fr;
  }
  .controls {
    min-height: 0;
    overflow: clip;
    /* Room for the slider thumb and selection ring; Safari ignores overflow-clip-margin. */
    margin: 0 -16px -8px;
    padding: 0 16px 8px;
  }
  .details [inert] {
    opacity: 0;
    visibility: hidden;
  }
  @media (prefers-reduced-motion: no-preference) {
    [popover] {
      --slide: 260ms cubic-bezier(0.32, 0.1, 0.22, 1);
      transform-origin: calc(100% - 16.5px) top;
      /* Keep the panel in the top layer until the exit finishes. */
      transition-property: opacity, transform, display, overlay;
      transition-behavior: allow-discrete;
      transition-duration: 140ms;
      transition-timing-function: ease-in;
      opacity: 0;
      transform: translateY(-6px) scale(0.96);
      pointer-events: none;
    }
    [popover]:popover-open {
      transition-duration: 200ms;
      transition-timing-function: cubic-bezier(0.22, 0.8, 0.25, 1);
      opacity: 1;
      transform: none;
      pointer-events: auto;
    }
    @starting-style {
      [popover]:popover-open {
        opacity: 0;
        transform: translateY(-6px) scale(0.96);
      }
    }
    .modes::before {
      transition: transform var(--slide);
    }
    .modes button {
      transition: color 180ms, font-weight 180ms;
    }
    .presets button {
      transition: box-shadow 160ms ease-out;
    }
    .local, .reveal {
      transition: grid-template-rows var(--slide), opacity 160ms ease-out 45ms;
    }
    .details [inert] {
      transition: grid-template-rows var(--slide), opacity 100ms, visibility 0s 100ms;
    }
  }
  .local {
    color: #46526c;
    padding-top: 12px;
  }
  .step {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin: 11px 1px 16px;
  }
  output {
    font: 610 29px/1.2 var(--font-display);
    font-variant-numeric: tabular-nums;
    letter-spacing: -0.04em;
  }
  small {
    font: 600 15px var(--font-sans);
    color: var(--muted);
    letter-spacing: -0.03em;
  }
  .step button {
    width: 30px;
    height: 30px;
    background: #ffffffb5;
    border: 1px solid #5568932b;
    box-shadow: 0 2px 4px #203b6912;
    border-radius: 50%;
    color: #39486b;
    font: 500 21px/1 var(--font-sans);
  }
  .step button:disabled {
    opacity: 0.45;
    cursor: default;
  }
  .clock:hover, .step button:enabled:hover {
    background: white;
  }

  .track {
    position: relative;
    height: 8px;
    margin: 0 9px;
    border-radius: 10px;
    background: linear-gradient(
      90deg, #8c92d6, #91b9ec 22%, #66bcec 45%, #9dd9ef 58%, #ffe0a1 79%, #fc916d
    );
    box-shadow: inset 0 1px 2px #33426122, 0 1px 0 white;
  }
  input {
    --sun: radial-gradient(circle at 35% 30%, #fff6c9, #ffc34f 62%, #ff982d);
    --halo: 0 2px 5px #2b35594a, 0 0 12px #ffbd4a88;
    appearance: none;
    position: absolute;
    inset: -14px -11px;
    width: calc(100% + 22px);
    height: 36px;
    margin: 0;
    background: transparent;
    cursor: pointer;
    touch-action: pan-y;
  }
  input::-webkit-slider-thumb {
    appearance: none;
    width: 22px;
    height: 22px;
    border-radius: 50%;
    border: 2.5px solid white;
    background: var(--sun);
    box-shadow: var(--halo);
  }
  input::-moz-range-thumb {
    box-sizing: border-box;
    width: 22px;
    height: 22px;
    border-radius: 50%;
    border: 2.5px solid white;
    background: var(--sun);
    box-shadow: var(--halo);
  }

  .presets {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 9px;
    margin-top: 20px;
  }
  .presets button {
    position: relative;
    aspect-ratio: 1.45;
    box-shadow: 0 1px 3px #193b572e;
    border-radius: 11px;
  }
  .presets img, .presets span {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    border-radius: inherit;
    object-fit: cover;
  }
  .presets span {
    display: grid;
    align-items: end;
    box-sizing: border-box;
    padding-bottom: 6px;
    background: linear-gradient(transparent 24%, #091c3533 47%, #07162ed6);
    color: white;
    font-size: 12px;
    font-weight: 600;
    text-shadow: 0 1px 4px #07162ecc;
  }
  /* A soft ring marks the closest look. It turns solid at its exact time. */
  .presets .nearest {
    box-shadow: 0 0 0 2px white, 0 0 0 3.5px #df244880;
  }
  .presets [aria-pressed="true"] {
    box-shadow: 0 0 0 2px white, 0 0 0 3.5px #df2448;
  }
  .presets svg {
    position: absolute;
    top: 5px;
    right: 5px;
    border-radius: 50%;
    background: white;
    color: #bd1739;
    box-shadow: 0 1px 4px #30172630;
  }
</style>
