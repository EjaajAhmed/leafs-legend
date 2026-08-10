import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        paper: "#faf6ec",
        rink: "#f0ead9",
        navy: {
          DEFAULT: "#0b2350",
          950: "#061532",
          900: "#0b2350",
          700: "#173a7a",
          500: "#2a5bb0",
          300: "#7ea3d8",
        },
        penalty: "#a5262c",
        gold: "#c69b3f",
      },
      fontFamily: {
        numeral: ["Georgia", "Cambria", "Times New Roman", "serif"],
      },
    },
  },
  plugins: [],
};

export default config;
