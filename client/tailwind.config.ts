import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        navora: {
          bg: '#080d1a',
          surface: '#0f172a',
          elevated: '#162033',
          border: '#1e293b',
          teal: '#14b8a6',
          cyan: '#06b6d4',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        'teal-glow': '0 0 24px -6px rgba(20, 184, 166, 0.25)',
      },
    },
  },
  plugins: [],
};

export default config;
