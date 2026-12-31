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

  const unfolds =
    "motion-safe:[transition:grid-template-rows_260ms_var(--ease-unfold),opacity_160ms_ease-out_45ms] inert:invisible inert:opacity-0 motion-safe:inert:[transition:grid-template-rows_260ms_var(--ease-unfold),opacity_100ms,visibility_0s_100ms]";

  // The popover is in the browser's top layer, so CSS can't place it by the
  // button.
  function placeBelowTrigger() {
    if (!panel) return;
    const rect = trigger.getBoundingClientRect();
    panel.style.top = `${rect.bottom + window.scrollY + 13}px`;
    panel.style.right = `${document.documentElement.clientWidth - rect.right}px`;
  }
</script>

<svelte:window onresize={() => panel?.matches(":popover-open") && placeBelowTrigger()} />

<button
  bind:this={trigger}
  type="button"
  class="hidden size-[33px] place-items-center rounded-full border border-[#ffffffd9] bg-transparent bg-[linear-gradient(160deg,#ffffffe8,#f3f7ff91)] p-0 text-[#273859] shadow-[0_2px_7px_#253f7524,0_0_0_1px_#455f880f] backdrop-blur-[10px] hover:bg-white hover:bg-none light:grid"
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

{#snippet stepButton(label: string, sign: string, change: number, end: number)}
  <button
    type="button"
    class="size-[30px] rounded-full border border-[#5568932b] bg-[#ffffffb5] p-0 text-[21px]/none text-[#39486b] shadow-[0_2px_4px_#203b6912] enabled:hover:bg-white disabled:cursor-default disabled:opacity-45"
    aria-label={label}
    disabled={minutes === end}
    onclick={() => sceneTime.setFixed(minutes + change)}>{sign}</button
  >
{/snippet}

{#if theme.current === "light"}
  <!-- The transition keeps the panel in the top layer until its exit
       finishes. -->
  <div
    bind:this={panel}
    {id}
    popover="auto"
    class="absolute inset-auto m-0 box-border max-h-[calc(100dvh-5.5rem)] w-[326px] max-w-[calc(100vw-40px)] origin-[calc(100%-16.5px)_top] rounded-[20px] border border-[#ffffffed] bg-[#f2f6fcda] bg-[linear-gradient(140deg,#ffffffbd,transparent_73%)] px-4 pt-3.5 pb-[15px] text-center font-sans text-[13px]/[1.35] font-medium tracking-[-0.015em] text-[#171e32] shadow-[0_1px_3px_#1d395512,0_0_0_1px_#263d610f,0_14px_38px_-8px_#21396840,inset_0_1px_0_#fff] backdrop-blur-xl backdrop-saturate-135 transition-[opacity,translate,scale,display,overlay] transition-discrete duration-140 ease-in [--muted:#525e76] not-open:pointer-events-none not-open:-translate-y-1.5 not-open:scale-96 not-open:opacity-0 open:duration-200 open:ease-[cubic-bezier(0.22,0.8,0.25,1)] motion-reduce:transition-none starting:open:-translate-y-1.5 starting:open:scale-96 starting:open:opacity-0"
    role="group"
    aria-label="Time of day"
    onbeforetoggle={(event) => {
      if (event.newState === "open") placeBelowTrigger();
    }}
  >
    <div
      class={[
        "relative flex rounded-[11px] bg-[#344e7a15] p-[3px] shadow-[inset_0_1px_2px_#36436b0b] before:absolute before:inset-y-[3px] before:right-1/2 before:left-[3px] before:rounded-lg before:bg-white before:shadow-[0_1px_4px_#263f6c26] before:transition-[translate] before:duration-260 before:ease-unfold motion-reduce:before:transition-none",
        !sceneTime.automatic && "before:translate-x-full",
      ]}
    >
      {#each [{ label: "Automatic", automatic: true }, { label: "Fixed time", automatic: false }] as mode (mode.label)}
        <button
          type="button"
          class="relative h-[30px] w-1/2 rounded-lg border-0 bg-transparent p-0 leading-[inherit] text-(--muted) transition-[color,font-weight] duration-180 aria-pressed:font-semibold aria-pressed:text-inherit motion-reduce:transition-none"
          aria-pressed={sceneTime.automatic === mode.automatic}
          onclick={() => sceneTime.setAutomatic(mode.automatic)}
          >{mode.label}</button
        >
      {/each}
    </div>
    <!-- They share a cell, so the controls unfold from the local-time row. -->
    <div class="grid *:col-start-1 *:row-start-1 *:self-start">
      <div
        class="pt-3 text-[#46526c] {unfolds}"
        inert={!sceneTime.automatic}
      >
        Using local time · {sceneTime.now.toLocaleTimeString("en-US", {
          hour: "numeric", minute: "2-digit",
        })}
      </div>
      <div
        class="grid grid-rows-[1fr] inert:grid-rows-[0fr] {unfolds}"
        inert={sceneTime.automatic}
      >
        <!-- Room for the slider thumb and selection ring; Safari ignores
             `overflow-clip-margin`. -->
        <div class="-mx-4 -mb-2 min-h-0 overflow-clip px-4 pb-2">
          <div class="mx-px mt-[11px] mb-4 flex items-center justify-between">
            {@render stepButton("15 minutes earlier", "−", -STEP, START)}
            <output
              class="font-display text-[29px]/[1.2] font-[610] tracking-[-0.04em] tabular-nums"
              >{digits}
              <small
                class="font-sans text-[15px]/[normal] font-semibold tracking-[-0.03em] text-(--muted)"
                >{period}</small
              ></output
            >
            {@render stepButton("15 minutes later", "+", STEP, END)}
          </div>
          <div
            class="relative mx-[9px] h-2 rounded-[10px] bg-[linear-gradient(90deg,#8c92d6,#91b9ec_22%,#66bcec_45%,#9dd9ef_58%,#ffe0a1_79%,#fc916d)] shadow-[inset_0_1px_2px_#33426122,0_1px_0_white]"
          >
            <input
              type="range"
              class="absolute -inset-x-[11px] -inset-y-3.5 m-0 h-9 w-[calc(100%+22px)] cursor-pointer touch-pan-y appearance-none bg-transparent"
              aria-label="Fixed time"
              aria-valuetext="{digits} {period}"
              min={START}
              max={END}
              step={STEP}
              value={minutes}
              oninput={(event) => sceneTime.setFixed(event.currentTarget.valueAsNumber)}
            />
          </div>
          <div class="mt-5 grid grid-cols-3 gap-[9px]">
            {#each presets as preset}
              <button
                type="button"
                class={[
                  "relative aspect-[1.45] rounded-[11px] border-0 bg-transparent p-0 transition-shadow duration-160 ease-out motion-reduce:transition-none",
                  minutes === preset.minutes
                    ? "shadow-[0_0_0_2px_white,0_0_0_3.5px_#df2448]"
                    : nearest === preset.minutes
                      ? "shadow-[0_0_0_2px_white,0_0_0_3.5px_#df244880]"
                      : "shadow-[0_1px_3px_#193b572e]",
                ]}
                aria-pressed={minutes === preset.minutes}
                onclick={() => sceneTime.setFixed(preset.minutes)}
              >
                <img
                  class="absolute inset-0 size-full rounded-[inherit] object-cover"
                  src={preset.image}
                  alt=""
                  loading="lazy"
                />
                <span
                  class="absolute inset-0 box-border grid items-end rounded-[inherit] bg-[linear-gradient(transparent_24%,#091c3533_47%,#07162ed6)] pb-1.5 text-[12px] leading-[1.35] font-semibold text-white text-shadow-[0_1px_4px_#07162ecc]"
                  >{preset.label}</span
                >
                {#if minutes === preset.minutes}
                  <svg
                    class="absolute top-[5px] right-[5px] rounded-full bg-white text-[#bd1739] shadow-[0_1px_4px_#30172630]"
                    aria-hidden="true" width="16" height="16" viewBox="0 0 16 16">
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
  input {
    --sun: radial-gradient(circle at 35% 30%, #fff6c9, #ffc34f 62%, #ff982d);
    --halo: 0 2px 5px #2b35594a, 0 0 12px #ffbd4a88;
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
</style>
