<script lang="ts">
  import { highlight } from "../highlight";
  import copyIcon from "../assets/copy.svg?raw";
  import checkIcon from "../assets/checkmark.svg?raw";

  const COPY_RESET_DELAY_MS = 1400;

  let {
    code,
    language,
    wrap = false,
  }: {
    code: string;
    language?: string;
    wrap?: boolean;
  } = $props();

  const source = $derived(code.replace(/^\r?\n/, "").replace(/\s+$/, ""));
  const highlighted = $derived(highlight(source, language));

  let copied = $state(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(source);
    } catch {
      return;
    }
    copied = true;
    setTimeout(() => (copied = false), COPY_RESET_DELAY_MS);
  };
</script>

<div
  class="theme-dark relative my-[1.75em] overflow-hidden rounded-[18px] border border-[rgb(170_185_255/0.14)] bg-[linear-gradient(180deg,rgb(255_255_255/0.08),transparent_3.1rem),linear-gradient(180deg,#0f1326,#0a0d1b)] shadow-[0_20px_40px_-18px_rgb(0_0_0/0.7),inset_0_1px_0_rgb(255_255_255/0.05)] max-[720px]:my-[1.4em] max-[720px]:rounded-2xl"
>
  <pre
    class={[
      "m-0 overflow-y-hidden overscroll-x-contain px-[1.15em] pt-[0.9em] pb-[1.05em] max-[720px]:px-[0.95em] max-[720px]:pt-[0.85em] max-[720px]:pb-[1em]",
      wrap
        ? "overflow-x-hidden wrap-anywhere whitespace-pre-wrap"
        : "overflow-x-auto",
    ]}><code
      class={[
        "hljs block rounded-none bg-transparent px-[0.2rem] pt-[0.45rem] pb-0 leading-[1.7] shadow-none selection:bg-[rgb(157_125_255/0.35)] max-[720px]:leading-[1.65]",
        !wrap && "box-border w-max min-w-full wrap-normal",
        language && `language-${language}`,
      ]}>{@html highlighted}</code
    ></pre>
  <button
    type="button"
    class={[
      "code-copy-button absolute top-[0.8em] right-[0.8em] inline-flex size-9 items-center justify-center rounded-xl backdrop-blur-md transition-[background-color,border-color,box-shadow] duration-160 hover:shadow-[0_8px_18px_rgb(13_18_38/0.28)] focus-visible:outline-offset-2 focus-visible:outline-white/75 max-[720px]:size-10",
      copied
        ? "border-[rgb(126_241_208/0.56)] bg-[rgb(126_241_208/0.16)]"
        : "border-white/18 bg-white/8 hover:border-white/32 hover:bg-white/14",
    ]}
    aria-label="Copy code"
    onclick={copy}
  >
    <span
      class="inline-flex shrink-0 text-(--code-text) *:size-[22px] *:max-w-none *:fill-current max-[720px]:*:size-[26px]"
      aria-hidden="true"
      >{@html copied ? checkIcon : copyIcon}</span
    >
  </button>
</div>
