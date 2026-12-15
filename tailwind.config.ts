import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        tart: {
          red: "var(--tart-red)",
          "red-dark": "var(--tart-red-dark)",
          "red-light": "var(--tart-red-light)",
          charcoal: "var(--tart-charcoal)",
          cream: "var(--tart-cream)",
          wheat: "var(--tart-wheat)",
          gold: "var(--tart-gold)",
          brown: "var(--tart-brown)",
          muted: "var(--tart-muted)",
          green: "var(--tart-green)",
          warning: "var(--tart-warning)",
          info: "var(--tart-info)"
        }
      },
      fontFamily: {
        sans: ["var(--font-vazirmatn)", "Tahoma", "sans-serif"],
        latin: ["var(--font-space-grotesk)", "Arial", "sans-serif"]
      },
      borderRadius: {
        sm: "8px",
        md: "16px",
        lg: "24px",
        xl: "32px"
      },
      boxShadow: {
        soft: "0 4px 24px rgba(26,26,26,.06)",
        hover: "0 12px 40px rgba(217,38,38,.18)",
        card: "0 24px 60px rgba(26,26,26,.14)"
      }
    }
  },
  plugins: []
};

export default config;
