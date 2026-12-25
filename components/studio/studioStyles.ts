/** Shared Tailwind utility class strings used across multiple Studio components. */

export const STUDIO_ICON_BTN =
  "w-8 h-8 rounded-full inline-flex items-center justify-center bg-transparent border-0 text-ink cursor-pointer transition-[background-color,opacity] duration-150 hover:enabled:bg-hairline data-[open=true]:bg-hairline disabled:opacity-30 disabled:cursor-default";

export const STUDIO_PILL_PRIMARY =
  "px-[0.95rem] py-[0.425rem] rounded-full border-0 bg-ink text-paper text-ds-sm font-medium cursor-pointer transition-opacity duration-150 hover:enabled:opacity-[0.86] disabled:opacity-35 disabled:cursor-not-allowed";

export const STUDIO_POPOVER =
  "absolute top-[calc(100%+0.375rem)] right-0 min-w-[11.5rem] p-1.5 rounded-xl bg-paper border border-divider shadow-[0_10px_30px_color-mix(in_srgb,var(--body-color)_10%,transparent)] z-40 flex flex-col gap-0.5";

export const STUDIO_POPOVER_ITEM =
  "w-full flex items-center gap-2 px-2.5 py-2 rounded-lg border-0 bg-transparent text-ink text-ds-sm font-medium text-left no-underline cursor-pointer transition-colors duration-100 hover:bg-hairline";

export const STUDIO_POPOVER_DANGER_ITEM =
  "w-full flex items-center gap-2 px-2.5 py-2 rounded-lg border-0 bg-transparent text-error text-ds-sm font-medium text-left no-underline cursor-pointer transition-colors duration-100 hover:bg-[color-mix(in_srgb,var(--error-color)_10%,transparent)]";

export const STUDIO_POPOVER_DIVIDER = "h-px bg-hairline my-1 mx-1.5";

export const STUDIO_MEDIA_OVERLAY =
  "absolute top-3 right-3 left-3 flex items-center justify-between pointer-events-none opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100";

export const STUDIO_MEDIA_PILL =
  "pointer-events-auto border-0 bg-[color-mix(in_srgb,var(--body-color)_76%,transparent)] text-paper cursor-pointer backdrop-blur-[6px] transition-opacity duration-150 hover:opacity-90 px-3 py-[0.3rem] rounded-full text-ds-xs font-medium";

export const STUDIO_MEDIA_CLOSE =
  "pointer-events-auto border-0 bg-[color-mix(in_srgb,var(--body-color)_76%,transparent)] text-paper cursor-pointer backdrop-blur-[6px] transition-opacity duration-150 hover:opacity-90 w-7 h-7 rounded-full inline-flex items-center justify-center";
