import { createTheme, darken, type CSSVariablesResolver } from "@mantine/core";

export const theme = createTheme({
  primaryColor: "indigo",
  // Shade 7 keeps white button text above WCAG AA contrast (shade 6 is just below).
  primaryShade: { light: 7, dark: 8 },
  defaultRadius: "md",
  fontFamily: "Inter, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
  fontFamilyMonospace: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
});

/** Colors used as light badges and alerts; their text must stay readable on the pale background. */
const LIGHT_VARIANT_COLORS = ["red", "yellow", "teal", "gray", "blue", "indigo", "green", "orange"] as const;

/**
 * WCAG AA contrast fixes for the light scheme: Mantine's "dimmed" text (gray 6) and the text
 * of light variants (shade 6 on a 10% tint) fall below 4.5:1, so they get darker shades.
 */
export const cssVariablesResolver: CSSVariablesResolver = (t) => ({
  variables: {},
  light: {
    "--mantine-color-dimmed": "var(--mantine-color-gray-7)",
    ...Object.fromEntries(
      LIGHT_VARIANT_COLORS.map((c) => [
        `--mantine-color-${c}-light-color`,
        darken(t.colors[c]?.[9] ?? "#000", c === "yellow" ? 0.4 : 0.15),
      ]),
    ),
  },
  dark: {},
});
