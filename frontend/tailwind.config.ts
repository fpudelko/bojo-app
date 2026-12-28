import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
    // `src/lib` też trzyma nazwy klas: skalę warstw (`lib/warstwy.ts`) i toasty
    // (`lib/toast.tsx`). Bez tej ścieżki Tailwind ich nie widzi i po prostu NIE
    // GENERUJE — komponent dostaje nazwę klasy, której nie ma w CSS, więc
    // element zostaje bez z-indexu. Tak zniknęły wszystkie modale pod paskiem
    // „Dołącz" (`z-30`), a toast `z-[9999]` nie działał już wcześniej.
    './src/lib/**/*.{js,ts,jsx,tsx,mdx}',
  ],

  // Warstwy trzymamy dodatkowo tutaj. Skanowanie plików to heurystyka po
  // tekście — wystarczy, że ktoś złoży nazwę klasy ze zmiennej albo zawęzi
  // `content`, i cała kolejność nakładania znika bez jednego błędu w konsoli.
  // Te cztery klasy są zbyt tanie i zbyt krytyczne, żeby na tym polegać.
  safelist: ['z-[1100]', 'z-[1150]', 'z-[1200]', 'z-[1250]', 'z-[1260]', 'z-[1300]', 'z-[1301]', 'z-[9999]'],
  theme: {
    extend: {
      colors: {
        // SLATE IS GREEN (2026-12-04). Bojo is dark-only ("scoreboard" look,
        // docs/makiety.md), and ~900 places use slate for cards, borders and
        // muted text, mostly through `dark:` variants that beat the remaps in
        // globals.css. Re-tinting the scale here turns every one of them from
        // navy to pitch green at once, without touching component logic.
        slate: {
          50: '#f2f7f4',
          100: '#e2eee7',
          200: '#cfe3d7',
          300: '#b3cfbf',
          400: '#9dbfab',
          500: '#6f9381',
          600: '#2a5f43',
          700: '#1d4a32',
          800: '#0b2a1a',
          900: '#061d12',
          950: '#04150d',
        },
        // Working brand palette — finalną zatwierdzi grafik.
        primary: {
          50:  '#f0fdf5',
          100: '#d8f5e4',
          200: '#b2ebca',
          300: '#7dd8a8',
          400: '#44be80',
          500: '#22a361',
          600: '#15803d',   // legacy compat
          700: '#15663E',   // brand green — main
          800: '#104d2e',
          900: '#0b3420',
          950: '#061d12',
        },
        secondary: {
          50: '#eff6ff',
          100: '#dbeafe',
          200: '#bfdbfe',
          300: '#93c5fd',
          400: '#60a5fa',
          500: '#3b82f6',
          600: '#2563eb',
          700: '#1d4ed8',
          800: '#1e40af',
          900: '#1e3a8a',
          950: '#172554',
        },
        // Amber accent #F5A623 — CTA główny, highlights
        accent: {
          50:  '#fffbeb',
          100: '#fef3c7',
          200: '#fde68a',
          300: '#fcd34d',
          400: '#fbbf24',
          500: '#F5A623',   // brand amber
          600: '#d97706',
          700: '#b45309',
          800: '#92400e',
          900: '#78350f',
        },
        ink:    'var(--color-ink)',
        canvas: 'var(--color-canvas)',
        surface: {
          DEFAULT: 'var(--color-surface)',
          raised:  'var(--color-surface-raised)',
          overlay: 'var(--color-surface-overlay)',
        },
      },
      fontFamily: {
        sans: ['var(--font-inter)', 'system-ui', 'sans-serif'],
        display: ['var(--font-display)', 'var(--font-inter)', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px 0 rgb(15 23 42 / 0.04), 0 1px 3px 0 rgb(15 23 42 / 0.06)',
        'card-hover': '0 10px 30px -12px rgb(15 23 42 / 0.18), 0 4px 12px -6px rgb(15 23 42 / 0.10)',
        'glow-accent': '0 0 0 1px rgb(132 204 22 / 0.25), 0 8px 24px -8px rgb(132 204 22 / 0.45)',
      },
      keyframes: {
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(12px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        'slide-up': {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'slide-down': {
          '0%': { opacity: '0', transform: 'translateY(-8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        'fade-up': 'fade-up 0.7s cubic-bezier(0.22, 1, 0.36, 1) both',
        'fade-in': 'fade-in 0.9s ease-out both',
        'slide-up': 'slide-up 0.2s ease-out both',
        'slide-down': 'slide-down 0.2s ease-out both',
      },
    },
  },
  plugins: [],
};

export default config;
