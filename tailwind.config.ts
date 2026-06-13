import type { Config } from "tailwindcss";

/**
 * Tailwind is wired to the design tokens in src/styles/design-tokens.css.
 * Change the look of the entire app by editing that one file —
 * these utilities just read the CSS variables.
 */
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ivory: "var(--bn-bg)",
        ink: "var(--bn-ink)",
        graphite: "var(--bn-ink-2)",
        parchment: "var(--bn-frame)",
        prism: "var(--bn-accent)",
        prism2: "var(--bn-accent-2)",
        lilac: "var(--bn-lilac)",
        blush: "var(--bn-blush)",
        crimson: "var(--bn-alert)",
        card: "var(--bn-card)",
        hairline: "var(--bn-hairline)"
      },
      borderRadius: {
        polaroid: "var(--bn-radius-card)",
        chip: "var(--bn-radius-chip)"
      },
      fontFamily: {
        book: "var(--bn-font-book)",
        system: "var(--bn-font-system)",
        display: "var(--bn-font-display)"
      },
      boxShadow: {
        polaroid: "var(--bn-shadow-card)",
        lift: "var(--bn-shadow-lift)",
        halo: "var(--bn-glow)"
      },
      transitionDuration: { calm: "200ms" }
    }
  },
  plugins: []
};
export default config;
