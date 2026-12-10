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
        forest: {
          DEFAULT: '#142D27',
          deep: '#0E201C',
          soft: '#1D3E36',
          muted: '#2A5248',
        },
        ivory: {
          DEFAULT: '#F6F3EB',
          warm: '#EFEAE0',
          pure: '#FCFBF8',
        },
        sand: {
          DEFAULT: '#CBB89E',
          light: '#E3D7C5',
          dark: '#A48F73',
        },
        terracotta: {
          DEFAULT: '#C7754E',
          hover: '#B2623D',
          light: '#E69F7D',
          soft: 'rgba(199, 117, 78, 0.14)',
        },
        charcoal: {
          DEFAULT: '#171A18',
          elevated: '#1F2421',
          soft: '#2B312D',
          muted: '#5A625D',
        },
      },
      fontFamily: {
        serif: ['"Cormorant Garamond"', '"Playfair Display"', 'Georgia', 'serif'],
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        'editorial': '0 18px 45px -15px rgba(20, 45, 39, 0.14)',
        'editorial-dark': '0 20px 50px -15px rgba(0, 0, 0, 0.55)',
        'card-hover': '0 24px 48px -18px rgba(20, 45, 39, 0.22)',
      },
      borderRadius: {
        '2xl': '1rem',
        '3xl': '1.5rem',
      },
    },
  },
  plugins: [],
};
