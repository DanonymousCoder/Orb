import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: '#075E57',
          primary: '#075E57',
          hover: '#054843',
          light: '#EDF6F4',
          surface: '#F8FAF9',
          accent: '#0A7970',
        },
        status: {
          clear: {
            bg: '#ecfdf5',
            text: '#065f46',
            border: '#a7f3d0',
            dot: '#10b981',
          },
          needs_fix: {
            bg: '#fffbeb',
            text: '#92400e',
            border: '#fde68a',
            dot: '#f59e0b',
          },
          rejected: {
            bg: '#fef2f2',
            text: '#991b1b',
            border: '#fecaca',
            dot: '#ef4444',
          },
          in_review: {
            bg: '#eff6ff',
            text: '#1e40af',
            border: '#bfdbfe',
            dot: '#3b82f6',
          },
          not_started: {
            bg: '#f1f5f9',
            text: '#64748b',
            border: '#e2e8f0',
            dot: '#94a3b8',
          },
        },
      },
      borderRadius: {
        xl: '12px',
      },
    },
  },
  plugins: [],
};

export default config;
