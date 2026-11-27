/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        green: { 900: '#01411C', 800: '#05552A', 700: '#0B6B3A', 500: '#1F9D55', 100: '#E6F4EA', 50: '#F3FAF5' },
        ink: { DEFAULT: '#12261A', soft: '#4A5F52' },
        line: '#D7E5DB',
        gold: { DEFAULT: '#C9A227', soft: '#F6EFD6', dark: '#8A6D12' },
        danger: '#C0392B',
        warn: '#E08E0B',
        slateblue: '#5B6B7F',
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        urdu: ['"Noto Naskh Arabic"', 'serif'],
      },
      borderRadius: { '2xl': '1rem', '3xl': '1.5rem' },
      boxShadow: { soft: '0 1px 2px rgba(1,65,28,.06), 0 8px 24px rgba(1,65,28,.06)' },
    },
  },
  plugins: [],
}
