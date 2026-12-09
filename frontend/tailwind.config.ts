/** @type {import('tailwindcss').Config} */
const config = {
  darkMode: ['class'],
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/features/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        nexora: {
          bg: '#02050E',
          secondary: '#050D22',
          elevated: '#091636',
          card: '#0C1E4A',
          blue: '#4B7BF5',
          brightBlue: '#6E9BFF',
          royal: '#2753D8',
          cyan: '#4F8BFF',
          brightCyan: '#7EB2FF',
          teal: '#1D4ED8',
          text: '#FFFFFF',
          textSecondary: '#98AFD6',
          textMuted: '#637CA6',
          emerald: '#2AD88B',
        },
      },
      borderRadius: {
        nexora: '18px',
        'nexora-lg': '22px',
      },
      boxShadow: {
        'nexora-card':
          '0 22px 48px -18px rgba(1, 4, 16, 0.9), 0 0 28px -12px rgba(37, 99, 235, 0.22), inset 0 1px 0 rgba(147, 197, 253, 0.2)',
        'nexora-glow':
          '0 0 38px -8px rgba(75, 123, 245, 0.38), inset 0 1px 0 rgba(147, 197, 253, 0.24)',
        'nexora-cta': '0 10px 28px -6px rgba(59, 130, 246, 0.58)',
      },
      backgroundImage: {
        'nexora-cta': 'linear-gradient(135deg, #5484FF 0%, #3964F2 100%)',
        'nexora-ambient':
          'radial-gradient(65% 55% at 60% 10%, rgba(37, 99, 235, 0.2) 0%, rgba(12, 30, 74, 0.14) 55%, transparent 100%)',
      },
    },
  },
  plugins: [],
};

export default config;
