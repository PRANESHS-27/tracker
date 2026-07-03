import type { Config } from "tailwindcss";

const config: Config = {
  // Class-based dark mode: setting `dark` on <html> (done by the
  // pre-paint script in app/layout.tsx) flips every `dark:*` class.
  // We keep the option open so individual components can override per
  // surface, but the bulk of the app swaps via CSS variables in
  // globals.css (see :root and .dark).
  darkMode: "class",
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./hooks/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Money green palette — unchanged in dark mode (the primary
        // works on both light and dark surfaces).
        primary: {
          DEFAULT: "#1F9D55",
          50: "#EAF7EE",
          100: "#CDEED7",
          200: "#A8E1B8",
          300: "#6FCB89",
          400: "#3FB46A",
          500: "#1F9D55",
          600: "#16823F",
          700: "#0F6630",
          800: "#0B4A23",
          900: "#073218",
        },
        // Ink (text) and bg (surfaces) resolve to CSS variables defined
        // in globals.css so they swap automatically with the .dark class.
        // The pre-Tailwind hardcoded values stay as fallbacks for any
        // consumer that runs before the stylesheet loads.
        ink: {
          DEFAULT: "var(--ink)",
          soft: "var(--ink-soft)",
        },
        danger: "#D24B4B",
        warning: "#E0A82E",
        bg: {
          DEFAULT: "var(--bg)",
          soft: "var(--surface-2)",
        },
        // New tokens for the dark-mode pass. Most components won't need
        // to reference these directly — they exist so the chrome (topbar,
        // sidebar, mobile nav) can name what it paints explicitly.
        surface: "var(--surface)",
        "surface-2": "var(--surface-2)",
        border: "var(--border)",
        "primary-tint": "var(--primary-tint)",
        "danger-tint": "var(--danger-tint)",
        "warning-tint": "var(--warning-tint)",
        // Editorial accent palette. Used sparingly for "watch" vibe
        // (amber) and "good vibe" / hero highlights (plum). Both have
        // a paired tint token for soft backgrounds.
        accent: {
          amber: "var(--accent-amber)",
          plum: "var(--accent-plum)",
          "amber-tint": "var(--accent-amber-tint)",
          "plum-tint": "var(--accent-plum-tint)",
        },
      },
      fontFamily: {
        // Primary UI font, bound to the CSS var set by next/font in
        // app/layout.tsx. The system fallbacks keep things readable if
        // next/font fails to load (offline dev, blocked CDN, etc.).
        sans: [
          "var(--font-sans)",
          "ui-sans-serif",
          "system-ui",
          "Segoe UI",
          "Roboto",
          "sans-serif",
        ],
        // Serif display font for hero numbers, page titles, and the
        // AI Summary headline. Reads as "editorial finance" — calmer
        // than a black sans, more interesting than a system default.
        display: [
          "var(--font-display)",
          "ui-serif",
          "Georgia",
          "Cambria",
          "serif",
        ],
      },
      boxShadow: {
        // Layered, soft shadow used on the default Card surface. The
        // double stop gives the card a slight "lift" off the background
        // without feeling heavy.
        soft: "var(--shadow-card)",
        // Stronger, wider shadow used on hover and on the modal dialog.
        ring: "0 0 0 4px rgba(31, 157, 85, 0.12)",
        glow: "0 0 0 1px rgba(31, 157, 85, 0.18), 0 8px 24px -4px rgba(31, 157, 85, 0.18)",
        "card-hover": "var(--shadow-card-hover)",
        // A plum-tinted glow used on the AI Summary "good vibe" hero.
        "glow-accent":
          "0 0 0 1px rgba(122, 91, 217, 0.18), 0 8px 24px -4px rgba(122, 91, 217, 0.18)",
      },
      borderRadius: {
        "2xl": "1rem",
        "3xl": "1.5rem",
        // Used by the new <Modal> surface.
        "4xl": "2rem",
      },
      transitionTimingFunction: {
        // Expo-out — gentle settle, used for entrances
        smooth: "cubic-bezier(0.22, 1, 0.36, 1)",
        // Slight overshoot — used for pops and toggles
        spring: "cubic-bezier(0.34, 1.56, 0.64, 1)",
        // Snappier entrance — the new standard for the universal
        // `animate-enter` keyframe (replaces `smooth` for staggered
        // page-load reveals).
        "out-expo": "cubic-bezier(0.16, 1, 0.3, 1)",
        // Symmetric — used for value tweens where the start and end
        // feel should be identical.
        "in-out-soft": "cubic-bezier(0.65, 0, 0.35, 1)",
      },
      transitionDuration: {
        180: "180ms",
        250: "250ms",
        350: "350ms",
        400: "400ms",
      },
      keyframes: {
        "fade-in": {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        "fade-in-up": {
          "0%": { opacity: "0", transform: "translateY(12px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        // The new universal page-load reveal. Slightly snappier than
        // `fade-in-up` (12px → 0 over 400ms with `out-expo`) — feels
        // decisive without being abrupt.
        enter: {
          "0%": { opacity: "0", transform: "translateY(12px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "scale-in": {
          "0%": { opacity: "0", transform: "scale(0.96)" },
          "100%": { opacity: "1", transform: "scale(1)" },
        },
        "slide-down": {
          "0%": { opacity: "0", transform: "translateY(-6px) scale(0.98)" },
          "100%": { opacity: "1", transform: "translateY(0) scale(1)" },
        },
        "accordion-down": {
          "0%": { height: "0", opacity: "0" },
          "100%": { height: "var(--radix-accordion-content-height)", opacity: "1" },
        },
        shake: {
          "0%, 100%": { transform: "translateX(0)" },
          "25%": { transform: "translateX(-3px)" },
          "75%": { transform: "translateX(3px)" },
        },
        shimmer: {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
        "pulse-soft": {
          "0%, 100%": { opacity: "0.7" },
          "50%": { opacity: "1" },
        },
        "spin-slow": {
          "0%": { transform: "rotate(0deg)" },
          "100%": { transform: "rotate(360deg)" },
        },
        // Press feedback — used by the `press` utility on `:active`.
        // Slightly larger drop than `scale(0.97)` for a more "tactile"
        // feel on touch devices.
        press: {
          "0%, 100%": { transform: "scale(1)" },
          "50%": { transform: "scale(0.97)" },
        },
        // Vertical slide used by the RollingNumber component. Each
        // digit is wrapped in an overflow:hidden container; the inner
        // span is `transform: translateY(-N * 1.1em)` to land on the
        // new digit. Not used directly via className — RollingNumber
        // sets the inline style.
        "number-roll": {
          "0%": { transform: "translateY(0)" },
          "100%": { transform: "translateY(-1.1em)" },
        },
      },
      animation: {
        "fade-in": "fade-in 400ms cubic-bezier(0.16, 1, 0.3, 1) both",
        "fade-in-up": "fade-in-up 500ms cubic-bezier(0.22, 1, 0.36, 1) both",
        enter: "enter 400ms cubic-bezier(0.16, 1, 0.3, 1) both",
        "scale-in": "scale-in 200ms cubic-bezier(0.22, 1, 0.36, 1) both",
        "slide-down": "slide-down 180ms cubic-bezier(0.22, 1, 0.36, 1) both",
        shake: "shake 240ms ease-in-out both",
        shimmer: "shimmer 1.6s linear infinite",
        "pulse-soft": "pulse-soft 3s ease-in-out infinite",
        "spin-slow": "spin-slow 0.8s linear infinite",
        press: "press 120ms ease-out both",
      },
    },
  },
  plugins: [],
};
export default config;
