/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        'brand-teal': 'rgb(var(--dh-brand-teal) / <alpha-value>)',
        surface: {
          DEFAULT: 'rgb(var(--dh-bg-main) / <alpha-value>)',
          shell: 'rgb(var(--dh-bg-shell) / <alpha-value>)',
          secondary: 'rgb(var(--dh-bg-secondary) / <alpha-value>)',
          card: 'rgb(var(--dh-bg-card) / <alpha-value>)',
          hover: 'rgb(var(--dh-bg-hover) / <alpha-value>)',
          border: 'rgb(var(--dh-border) / <alpha-value>)',
          'border-strong': 'rgb(var(--dh-border-strong) / <alpha-value>)',
        },
        content: {
          primary: 'rgb(var(--dh-text-primary) / <alpha-value>)',
          secondary: 'rgb(var(--dh-text-secondary) / <alpha-value>)',
          muted: 'rgb(var(--dh-text-muted) / <alpha-value>)',
        },
        pastel: {
          lime: 'rgb(var(--dh-pastel-lime-bg) / <alpha-value>)',
          'on-lime': 'rgb(var(--dh-pastel-lime-fg) / <alpha-value>)',
          aqua: 'rgb(var(--dh-pastel-aqua-bg) / <alpha-value>)',
          'on-aqua': 'rgb(var(--dh-pastel-aqua-fg) / <alpha-value>)',
          rose: 'rgb(var(--dh-pastel-rose-bg) / <alpha-value>)',
          'on-rose': 'rgb(var(--dh-pastel-rose-fg) / <alpha-value>)',
          lavender: 'rgb(var(--dh-pastel-lavender-bg) / <alpha-value>)',
          'on-lavender': 'rgb(var(--dh-pastel-lavender-fg) / <alpha-value>)',
        },
        accent: {
          primary: 'rgb(var(--dh-accent-primary) / <alpha-value>)',
          'primary-hover': 'rgb(var(--dh-accent-primary-hover) / <alpha-value>)',
          'primary-contrast': 'rgb(var(--dh-accent-primary-contrast) / <alpha-value>)',
          secondary: 'rgb(var(--dh-accent-secondary) / <alpha-value>)',
          'secondary-hover': 'rgb(var(--dh-accent-secondary-hover) / <alpha-value>)',
        },
        status: {
          info: 'rgb(var(--dh-status-info) / <alpha-value>)',
          warning: 'rgb(var(--dh-status-warning) / <alpha-value>)',
          danger: 'rgb(var(--dh-status-danger) / <alpha-value>)',
          success: 'rgb(var(--dh-accent-secondary) / <alpha-value>)',
        },
        /* Backwards-compatible aliases */
        background: {
          dark: '#111215',
          'dark-secondary': '#16171B',
          'dark-card': '#1C1D22',
          'dark-border': '#2A2C34',
          'dark-hover': '#25272E',
          light: '#F2F8F7',
          'light-secondary': '#EAF3F1',
          'light-card': '#FFFFFF',
          'light-border': '#D5E2E0',
          'light-hover': '#E2ECEA',
        },
        text: {
          'dark-primary': '#F2F3F5',
          'dark-muted': '#9A9CA6',
          'light-primary': '#132223',
          'light-muted': '#516667',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"Spline Sans Mono"', '"JetBrains Mono"', 'monospace'],
      },
      boxShadow: {
        card: 'var(--dh-shadow-card)',
        elevated: 'var(--dh-shadow-elevated)',
      },
      borderRadius: {
        control: 'var(--dh-radius-control)',
        card: 'var(--dh-radius-card)',
        dialog: 'var(--dh-radius-dialog)',
      },
      spacing: { page: 'var(--dh-space-page)' },
    },
  },
  plugins: [],
}
