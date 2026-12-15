import type { Config } from "tailwindcss";

export default {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontSize: {
        sm: ["0.8125rem", { lineHeight: "1.25rem" }],
      },
    },
  },
  plugins: [],
} satisfies Config;
