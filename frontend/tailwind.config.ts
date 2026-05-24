import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#17201b",
        surface: "#f6f7f2",
        panel: "#ffffff",
        accent: "#0f766e"
      }
    }
  },
  plugins: []
};

export default config;
