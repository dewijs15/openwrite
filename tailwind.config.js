/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: ['class', '[data-theme="dark"]'],
  theme: {
    extend: {
      fontFamily: {
        ui: ['"Segoe UI Variable"', '"Segoe UI"', 'Aptos', 'Calibri', 'system-ui', 'sans-serif'],
        doc: ['Calibri', 'Carlito', '"Segoe UI"', 'Arial', 'sans-serif'],
      },
      colors: {
        brand: {
          50: '#eef4ff',
          100: '#dbe7ff',
          200: '#bdd2ff',
          300: '#90b3ff',
          400: '#5d8bfb',
          500: '#3766f0',
          600: '#2549d8',
          700: '#1f3ab0',
          800: '#1e338b',
          900: '#1d2e6e',
        },
      },
      boxShadow: {
        page: '0 1px 3px rgba(15,23,42,.10), 0 10px 28px rgba(15,23,42,.10)',
        ribbon: '0 14px 34px rgba(15,23,42,.16)',
        panel: '0 18px 50px rgba(15,23,42,.22)',
      },
      keyframes: {
        fadeIn: { from: { opacity: '0' }, to: { opacity: '1' } },
        slideUp: { from: { opacity: '0', transform: 'translateY(8px) scale(.985)' }, to: { opacity: '1', transform: 'translateY(0) scale(1)' } },
        slideInRight: { from: { opacity: '0', transform: 'translateX(16px)' }, to: { opacity: '1', transform: 'translateX(0)' } },
        shimmer: { '0%': { backgroundPosition: '-400px 0' }, '100%': { backgroundPosition: '400px 0' } },
      },
      animation: {
        fadeIn: 'fadeIn .16s ease-out',
        slideUp: 'slideUp .2s cubic-bezier(.2,.8,.2,1)',
        slideInRight: 'slideInRight .22s cubic-bezier(.2,.8,.2,1)',
      },
    },
  },
  plugins: [],
};
