import path from 'node:path';
import type { Config } from 'tailwindcss';

const contentGlob = path
  .join(import.meta.dirname, 'src/**/*.{js,ts,jsx,tsx,mdx}')
  .replace(/\\/g, '/');

const config: Config = {
  darkMode: 'class',
  content: [contentGlob],
  theme: {
    extend: {
      keyframes: {
        'fade-slide-up': {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
      },
      animation: {
        'fade-slide-up': 'fade-slide-up 0.25s ease-out forwards',
        shimmer: 'shimmer 1.8s infinite linear',
      },
    },
  },
  plugins: [],
};

export default config;
