/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: '#060709',
        carbon: '#0C0E13',
        surface: '#12161F',
        elevated: '#171C27',
        azure: '#00D4FF',
        cobalt: '#007CF0',
        emerald: '#10E588',
        amber: '#FFB020',
        crimson: '#FF4560',
      },
      fontFamily: {
        display: ['"Space Grotesk"', '"Inter"', '"Segoe UI Variable Display"', '"Segoe UI"', 'sans-serif'],
        sans: ['"Inter"', '"Segoe UI Variable Text"', '"Segoe UI"', 'sans-serif'],
        mono: ['"JetBrains Mono"', '"Cascadia Code"', 'Consolas', 'monospace'],
      },
      boxShadow: {
        glass: '0 18px 50px -24px rgba(0,0,0,0.85)',
        azure: '0 0 0 1px rgba(0,212,255,0.28), 0 12px 36px -14px rgba(0,212,255,0.45)',
        emerald: '0 0 0 1px rgba(16,229,136,0.28), 0 10px 28px -14px rgba(16,229,136,0.35)',
      },
    },
  },
  plugins: [],
};
