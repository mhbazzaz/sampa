/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#f3f6f4',
          100: '#e4eee8',
          200: '#c5ddd0',
          300: '#8fbfa6',
          400: '#4f946f',
          500: '#1f6b4a',
          600: '#18563c',
          700: '#243029',
          800: '#161c18',
          900: '#101412',
        },
        accent: {
          teal: '#087e8b',
          green: '#29965b',
          amber: '#e59b32',
          red: '#c0392b',
          gold: '#d99a24',
          purple: '#7a3fc0',
        },
        status: {
          scheduled: '#3b82f6',
          processing: '#f59e0b',
          processed: '#10b981',
          dead: '#ef4444',
        },
      },
      fontFamily: {
        sans: ['IBM Plex Sans', 'system-ui', 'sans-serif'],
        mono: ['IBM Plex Mono', 'ui-monospace', 'monospace'],
      },
      animation: {
        'fade-in': 'fadeIn 0.3s ease-out',
        'slide-up': 'slideUp 0.4s ease-out',
        'pulse-soft': 'pulseSoft 2s ease-in-out infinite',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { transform: 'translateY(10px)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
        pulseSoft: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.6' },
        },
      },
    },
  },
  plugins: [],
};
