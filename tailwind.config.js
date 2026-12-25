/** @type {import('tailwindcss').Config} */
const config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        paper: "var(--body-bg)",
        elev: "var(--bg-elev)",
        ink: "var(--body-color)",
        "ink-hover": "var(--body-color-hover)",
        muted: "var(--muted)",
        "muted-subtle": "var(--muted-subtle)",
        hairline: "var(--hairline)",
        divider: "var(--divider-color)",
        underline: "var(--underline)",
        "underline-hover": "var(--underline-hover)",
        hover: "var(--hover)",
        "input-border": "var(--input-border)",
        focus: "var(--focus-color)",
        error: "var(--error-color)",
        "accent-bridge": "var(--accent-bridge)",
        mark: "#0b1f2a",
      },
      fontFamily: {
        sans: ["var(--font-primary)"],
      },
      fontSize: {
        "ds-xs": ["var(--text-xs)", { lineHeight: "1.5" }],
        "ds-sm": ["var(--text-sm)", { lineHeight: "1.5" }],
        "ds-ui": ["var(--text-ui)", { lineHeight: "1.5" }],
        "ds-base": ["var(--text-base)", { lineHeight: "1.6" }],
        "ds-h2": ["var(--text-h2)", { lineHeight: "1.4" }],
        "ds-h1": ["var(--text-h1)", { lineHeight: "1.2" }],
        "ds-title": ["var(--text-title)", { lineHeight: "1.2" }],
      },
      maxWidth: {
        reading: "var(--w)",
      },
      transitionTimingFunction: {
        editorial: "var(--ease)",
      },
      boxShadow: {
        hairline: "inset 0 0 0 1px var(--hairline)",
        "input-focus":
          "inset 0 0 0 1px var(--underline-hover), 0 0 0 3px var(--hover)",
      },
      screens: {
        xs: "560px",
        toc: "1081px",
      },
    },
  },
  plugins: [],
};

export default config;
