/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./app/**/*.{js,jsx,ts,tsx}", "./components/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      colors: {
        background: "#111827",
        card: "#1F2937",
        accent: "#10B981", // Emerald 500
      },
    },
  },
  plugins: [],
}
