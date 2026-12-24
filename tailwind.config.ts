import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
    "./modules/**/*.{ts,tsx}"
  ],
  theme: {
    /* نردبان رسپانسیو موبایل‌محور: پایهٔ ۳۷۵px، پیچیدگی با min-width در ۴۸۰/۷۶۸/۱۰۲۴.
       md و lg همان ۷۶۸ و ۱۰۲۴ هستند؛ xs نردبان ۴۸۰ را کامل می‌کند. */
    screens: {
      xs: "480px",
      sm: "640px",
      md: "768px",
      lg: "1024px",
      xl: "1280px",
      "2xl": "1536px"
    },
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
          info: "var(--tart-info)",
          /* نقش‌های معنایی فروشگاه (هم‌راستا با توکن‌های Astryx) */
          surface: "var(--tart-surface)",
          "surface-raised": "var(--tart-surface-raised)",
          "surface-sunken": "var(--tart-surface-sunken)",
          line: "var(--tart-line)",
          "line-strong": "var(--tart-line-strong)",
          ink: "var(--tart-ink)",
          "ink-soft": "var(--tart-ink-soft)",
          accent: "var(--tart-accent)",
          "accent-strong": "var(--tart-accent-strong)",
          "accent-soft": "var(--tart-accent-soft)",
          "on-dark": "var(--tart-on-dark)",
          "on-dark-muted": "var(--tart-on-dark-muted)",
          "on-dark-accent": "var(--tart-on-dark-accent)"
        },
        /* متغیرهای معنایی پنل مدیریت — فقط در محدودهٔ admin-shell تعریف می‌شوند */
        admin: {
          bg: "var(--admin-bg)",
          surface: "var(--admin-surface)",
          "surface-2": "var(--admin-surface-2)",
          text: "var(--admin-text)",
          label: "var(--admin-label)",
          muted: "var(--admin-muted)",
          accent: "var(--admin-accent)",
          "accent-text": "var(--admin-accent-text)",
          "sidebar-bg": "var(--admin-sidebar-bg)",
          "sidebar-text": "var(--admin-sidebar-text)",
          "sidebar-muted": "var(--admin-sidebar-muted)",
          "sidebar-accent": "var(--admin-sidebar-accent)",
          "sidebar-hover": "var(--admin-sidebar-hover)",
          "sidebar-border": "var(--admin-sidebar-border)"
        },
        /* نقش‌های معنایی M3 — فقط از متغیرهای معنایی خوانده می‌شوند تا با Dynamic Color جایگزین‌پذیر بمانند */
        primary: "var(--m3-primary)",
        "on-primary": "var(--m3-on-primary)",
        "primary-container": "var(--m3-primary-container)",
        "on-primary-container": "var(--m3-on-primary-container)",
        secondary: "var(--m3-secondary)",
        "on-secondary": "var(--m3-on-secondary)",
        "secondary-container": "var(--m3-secondary-container)",
        "on-secondary-container": "var(--m3-on-secondary-container)",
        background: "var(--m3-background)",
        surface: "var(--m3-surface)",
        "surface-variant": "var(--m3-surface-variant)",
        "on-surface": "var(--m3-on-surface)",
        "on-surface-variant": "var(--m3-on-surface-variant)",
        outline: "var(--m3-outline)",
        "outline-variant": "var(--m3-outline-variant)",
        error: "var(--m3-error)",
        "on-error": "var(--m3-on-error)",
        "error-container": "var(--m3-error-container)",
        "on-error-container": "var(--m3-on-error-container)",
        success: "var(--m3-success)",
        "on-success": "var(--m3-on-success)",
        "success-container": "var(--m3-success-container)",
        "on-success-container": "var(--m3-on-success-container)",
        scrim: "var(--m3-scrim)"
      },
      fontFamily: {
        sans: ["var(--font-vazirmatn)", "Tahoma", "sans-serif"],
        latin: ["var(--font-space-grotesk)", "Arial", "sans-serif"],
        /* دو خانوادهٔ پوستهٔ تازه: Display برای عناوین و قیمت‌ها، Neutral برای متن فارسی */
        display: ["var(--font-space-grotesk)", "Arial", "sans-serif"],
        neutral: ["var(--font-vazirmatn)", "Tahoma", "sans-serif"]
      },
      borderRadius: {
        sm: "8px",
        md: "16px",
        lg: "24px",
        xl: "32px",
        control: "var(--tart-radius-control)",
        inner: "var(--tart-radius-inner)",
        card: "var(--tart-radius-card)",
        panel: "var(--tart-radius-panel)",
        /* شعاع‌های توکن پوستهٔ تازه */
        "m3-sm": "var(--m3-radius-sm)",
        "m3-md": "var(--m3-radius-md)",
        "m3-lg": "var(--m3-radius-lg)",
        "m3-xl": "var(--m3-radius-xl)",
        "m3-full": "var(--m3-radius-full)"
      },
      boxShadow: {
        soft: "var(--tart-shadow-sm)",
        hover: "var(--tart-shadow-md)",
        card: "var(--tart-shadow-md)",
        /* سایه‌های نرم توکنی */
        "m3-1": "var(--m3-elev-1)",
        "m3-2": "var(--m3-elev-2)",
        "m3-3": "var(--m3-elev-3)"
      },
      transitionTimingFunction: {
        "m3-standard": "var(--m3-ease-standard)",
        "m3-emphasized-decelerate": "var(--m3-ease-emphasized-decelerate)",
        "m3-emphasized-accelerate": "var(--m3-ease-emphasized-accelerate)"
      }
    }
  },
  plugins: []
};

export default config;
