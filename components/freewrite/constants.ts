export type FontChoice = "sans" | "serif" | "mono";

export const FONT_FAMILIES: Record<FontChoice, string> = {
  sans: "var(--font-primary)",
  serif: 'Georgia, Cambria, "Times New Roman", Times, serif',
  mono: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace',
};

export const FONT_LABELS: Record<FontChoice, string> = {
  sans: "Inter",
  serif: "Serif",
  mono: "Mono",
};

export const FONT_ORDER: FontChoice[] = ["sans", "serif", "mono"];
export const FONT_SIZES = [16, 18, 20, 22, 24] as const;

export const PLACEHOLDERS = [
  "Begin writing...",
  "Pick a thought and let it flow...",
  "Write without stopping...",
  "What's on your mind today?",
] as const;
