import type { Config } from "tailwindcss";
import tailwindcssAnimate from "tailwindcss-animate";

/**
 * Eventora design tokens.
 *
 * Brand colours (primary / secondary) are driven by CSS variables in
 * `src/app/globals.css` so that shadcn primitives (Button, Badge, …) and
 * hand-written Tailwind classes resolve to the same values. The
 * `<alpha-value>` placeholder keeps opacity modifiers (`bg-primary/10`) working.
 *
 * `neutral` is intentionally an alias of Tailwind's `slate` scale so the
 * existing `neutral-*` and `slate-*` classes render identically.
 */
const withAlpha = (variable: string) => `hsl(var(${variable}) / <alpha-value>)`;

export default {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-geist-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["var(--font-geist-mono)", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      colors: {
        primary: {
          DEFAULT: withAlpha("--primary"), // #0284C7
          foreground: withAlpha("--primary-foreground"), // #FFFFFF
          light: "#38BDF8",
          dark: "#0369A1",
        },
        secondary: {
          DEFAULT: withAlpha("--secondary"), // #F97316
          foreground: withAlpha("--secondary-foreground"), // #FFFFFF
          light: "#FDBA74",
          dark: "#EA580C",
        },
        neutral: {
          50: "#F8FAFC",
          100: "#F1F5F9",
          200: "#E2E8F0",
          300: "#CBD5E1",
          400: "#94A3B8",
          500: "#64748B",
          600: "#475569",
          700: "#334155",
          800: "#1E293B",
          900: "#0F172A",
          950: "#020617",
        },
        success: "#22C55E",
        warning: "#FACC15",
        error: "#EF4444",
        info: "#0EA5E9",

        background: withAlpha("--background"),
        foreground: withAlpha("--foreground"),
        card: {
          DEFAULT: withAlpha("--card"),
          foreground: withAlpha("--card-foreground"),
        },
        popover: {
          DEFAULT: withAlpha("--popover"),
          foreground: withAlpha("--popover-foreground"),
        },
        muted: {
          DEFAULT: withAlpha("--muted"),
          foreground: withAlpha("--muted-foreground"),
        },
        accent: {
          DEFAULT: withAlpha("--accent"),
          foreground: withAlpha("--accent-foreground"),
        },
        destructive: {
          DEFAULT: withAlpha("--destructive"),
          foreground: withAlpha("--destructive-foreground"),
        },
        border: withAlpha("--border"),
        input: withAlpha("--input"),
        ring: withAlpha("--ring"),
        sidebar: {
          DEFAULT: "hsl(var(--sidebar-background))",
          foreground: "hsl(var(--sidebar-foreground))",
          primary: "hsl(var(--sidebar-primary))",
          "primary-foreground": "hsl(var(--sidebar-primary-foreground))",
          accent: "hsl(var(--sidebar-accent))",
          "accent-foreground": "hsl(var(--sidebar-accent-foreground))",
          border: "hsl(var(--sidebar-border))",
          ring: "hsl(var(--sidebar-ring))",
        },
      },
      borderRadius: {
        // Radius scale: sm/md/lg (shadcn), card = 1rem, panel = 2rem.
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
        card: "1rem",
        panel: "2rem",
      },
      keyframes: {
        "caret-blink": {
          "0%,70%,100%": { opacity: "1" },
          "20%,50%": { opacity: "0" },
        },
        "wave-drift": {
          from: { transform: "translateX(0)" },
          to: { transform: "translateX(-50%)" },
        },
        "bounce-slow": {
          "0%, 100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-8px)" },
        },
      },
      animation: {
        "wave-drift": "wave-drift 14s linear infinite",
        "wave-drift-slow": "wave-drift 24s linear infinite reverse",
        "caret-blink": "caret-blink 1.25s ease-out infinite",
        "bounce-slow": "bounce-slow 4s ease-in-out infinite",
      },
    },
  },
  plugins: [tailwindcssAnimate],
} satisfies Config;
