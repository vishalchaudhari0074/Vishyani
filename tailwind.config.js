/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: {
          DEFAULT: "rgb(var(--brand-primary) / <alpha-value>)",
          2: "rgb(var(--brand-primary-2) / <alpha-value>)",
        },
        paper: "rgb(var(--brand-paper) / <alpha-value>)",
        gold: "rgb(var(--brand-highlight) / <alpha-value>)",
        blueink: "rgb(var(--brand-accent) / <alpha-value>)",
        veg: "#2e7d32",
      },
      fontFamily: {
        display: ["Oswald", "sans-serif"],
        body: ["Inter", "sans-serif"],
      },
      borderRadius: {
        card: "14px",
      },
    },
  },
  plugins: [],
};
