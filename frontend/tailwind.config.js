/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Brand palette (from the brief)
        cream: "#FFF9F0",
        peach: "#FFDCCB",
        mint: "#D9F5E5",
        lavender: "#E8DEFF",
        butter: "#FFF0B8",
        ink: "#333333",
        // Slightly deeper tints of the same hues for buttons, borders and states
        "lavender-deep": "#CDB8FF",
        "peach-deep": "#FFC2A3",
        "mint-deep": "#A9E4C3",
        "butter-deep": "#FFE27A",
        muted: "#666666",
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', "Inter", "system-ui", "sans-serif"],
      },
      boxShadow: {
        soft: "0 8px 30px -12px rgba(51,51,51,0.18)",
        lift: "0 18px 40px -16px rgba(51,51,51,0.28)",
      },
    },
  },
  plugins: [],
};
