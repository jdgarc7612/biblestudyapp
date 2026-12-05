/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./app/**/*.{js,jsx,ts,tsx}", "./components/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  // Light or dark follows the Appearance choice in the app (lib/appearance.ts), not only the phone.
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        brand: {
          blue: "#4A6FA5",
          earth: "#C19A6B",
          ai: "#8B5CF6",
        },
      },
    },
  },
  plugins: [],
};