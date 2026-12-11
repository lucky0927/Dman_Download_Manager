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
        background: {
          dark: '#0B1326',
          'dark-secondary': '#111C32',
          'dark-card': '#16243A',
          'dark-border': '#1F2E4A',
          'dark-hover': '#1C2C47',
          light: '#F8FAFC',
          'light-secondary': '#F1F5F9',
          'light-card': '#FFFFFF',
          'light-border': '#E2E8F0',
          'light-hover': '#F1F5F9'
        },
        accent: {
          primary: '#63A4FF',
          'primary-hover': '#4A90F5',
          secondary: '#8AD7A5',
          'secondary-hover': '#74C591',
        },
        text: {
          'dark-primary': '#F3F6FC',
          'dark-muted': '#91A0B8',
          'light-primary': '#0F172A',
          'light-muted': '#64748B',
        }
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
    },
  },
  plugins: [],
}
