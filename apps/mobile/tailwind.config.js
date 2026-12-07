// Parts set B's colour names (gluestack-ui), each set to TeamPit's own colour from src/ui/theme.ts
// LIGHT (Palette A Racing Red), not the set's grey-black. src/ui/styleHelper.test.ts keeps them equal.
/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        primary: "#FF6A0C",
        "primary-foreground": "#FFFFFF",
        background: "#F5F5F5",
        foreground: "#2B2B2B",
        card: "#FFFFFF",
        border: "#E5E5E5",
        input: "#FFDCC2",
        secondary: "#FFDCC2",
        "secondary-foreground": "#2B2B2B",
        muted: "#FFDCC2",
        "muted-foreground": "#6B6B6B",
        destructive: "#B3121A",
      },
    },
  },
};
