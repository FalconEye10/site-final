
/** @type {import('tailwindcss').Config} */
// Design direction: docs/design/DESIGN_DIRECTION.md ("Carnetul de voluntar").
// Paper + ink, one accent (Rotary blue), gold only as material, three families
// (Newsreader / Hanken Grotesk / Caveat), tight uncolored shadows.
// Runtime tokens live in public/ornaments.css (--ink, --paper, --rotary-blue, ...);
// the static hex values below mirror the light-mode tokens for classes that need
// Tailwind opacity modifiers.
const FONT_UI = ['"Hanken Grotesk"', 'system-ui', '-apple-system', '"Segoe UI"', 'sans-serif'];
const FONT_DISPLAY = ['"Newsreader"', 'Georgia', '"Times New Roman"', 'serif'];
const FONT_HAND = ['"Caveat"', '"Segoe Print"', 'cursive'];

module.exports = {
  darkMode: 'class',
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        // Direction tokens (theme-aware through CSS variables, with light fallbacks)
        ink: {
          DEFAULT: 'var(--ink, #101D34)',
          soft: 'var(--ink-soft, #44506A)',
        },
        paper: {
          DEFAULT: 'var(--paper, #FAF5E9)',
          card: 'var(--paper-card, #FFFDF7)',
        },
        rotary: {
          blue: 'var(--rotary-blue, #17458F)',
          gold: '#F7A81B',
        },
        line: 'var(--line, rgba(16, 29, 52, 0.14))',
        status: {
          ok: 'var(--ok, #1F6B4A)',
          bad: 'var(--bad, #A3202E)',
          warn: 'var(--warn, #8A5A00)',
        },

        // Legacy names kept (used by index.html and views), remapped to the palette
        brand_signature: {
          baby_blue: '#8DB4F0', // light Rotary blue (readable on ink)
          cream: '#FAF5E9',     // paper
          taupe: '#44506A',     // ink-soft
          brown: '#101D34',     // ink
        },
        'brand-primary': '#17458F',
        'brand-accent': '#101D34',
        'brand-muted': '#44506A',
        'brand-cream': '#FAF5E9',
        surface: {
          background: '#FFFDF7',
          dark: '#141E33',
          darkBase: '#0D1526',
        },
        text: {
          executive_dark: '#101D34',
          light: '#EDE7D8',
        },
        emerald: {
          50: '#ecfdf5',
          100: '#d1fae5',
          200: '#a7f3d0',
          300: '#6ee7b7',
          400: '#34d399',
          500: '#10b981',
          600: '#059669',
          700: '#047857',
          800: '#065f46',
          900: '#064e3b',
          950: '#022c22',
          DEFAULT: '#10B981',
        },
        orangeWarm: '#F97316',
        darkBase: '#0D1526',
        // Extended slate palette for dark UI
        slate: {
          750: '#293548',
          850: '#172033',
        },
        // The former neon-cyan ramp (#28FAFC) is folded into a Rotary-blue ramp so
        // remaining cyan-* classes in views read as the single blue accent.
        cyan: {
          50: '#EEF3FB',
          100: '#DCE6F6',
          200: '#BCD0EE',
          300: '#8DB4F0',
          400: '#5B8AD6',
          500: '#2F63B5',
          600: '#17458F',
          700: '#133A78',
          800: '#0F2F61',
          900: '#0B244A',
          950: '#081A36',
        },
      },
      fontFamily: {
        sans: FONT_UI,
        display: FONT_DISPLAY,
        headings: FONT_UI,
        data: FONT_UI,
        anthropic: FONT_UI,
        anthropicSerif: FONT_DISPLAY,
        hand: FONT_HAND,
      },
      borderRadius: {
        control: '4px',
        paper: '6px',
      },
      boxShadow: {
        // Tight, uncolored, never larger than the element.
        'xs': '0 1px 2px 0 rgba(16, 29, 52, 0.06)',
        'paper': '0 1px 0 rgba(16, 29, 52, 0.14), 0 6px 14px -8px rgba(16, 29, 52, 0.28)',
        // Kept because it is referenced in src/App.tsx; now a flat hairline instead of a cyan glow.
        'glow': '0 0 0 1px rgba(16, 29, 52, 0.14)',
      },
      backdropBlur: {
        // Referenced by one modal backdrop; glass blur is disabled by the direction.
        xs: '0px',
      },
      animation: {
        'shimmer': 'shimmer 2.5s infinite linear',
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'fade-in': 'fadeIn 200ms ease-out forwards',
      },
      keyframes: {
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
        fadeIn: {
          '0%': { opacity: '0', transform: 'translateY(4px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
    }
  },
  plugins: [],
}
