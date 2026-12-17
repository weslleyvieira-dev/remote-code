export type ThemeMode = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";

export const THEME_STORAGE_KEY = "remote-code:theme";

export const REQUIRED_THEME_TOKENS = [
  "--bg",
  "--surface",
  "--border",
  "--fg",
  "--muted",
  "--accent",
  "--accent-fg",
  "--success",
  "--warning",
  "--danger",
  "--info",
] as const;

export const THEME_COLOR_META: Record<ResolvedTheme, string> = {
  light: "#f8fafc",
  dark: "#0b1120",
};

export function isThemeMode(value: unknown): value is ThemeMode {
  return value === "light" || value === "dark" || value === "system";
}

export function resolveTheme(mode: ThemeMode, prefersDark: boolean): ResolvedTheme {
  if (mode === "system") {
    return prefersDark ? "dark" : "light";
  }
  return mode;
}

export interface ThemeDomTarget {
  setThemeAttribute(theme: ResolvedTheme): void;
  setThemeColorMeta(color: string): void;
}

export function applyThemeToTarget(
  mode: ThemeMode,
  prefersDark: boolean,
  target: ThemeDomTarget
): ResolvedTheme {
  const resolved = resolveTheme(mode, prefersDark);
  target.setThemeAttribute(resolved);
  target.setThemeColorMeta(THEME_COLOR_META[resolved]);
  return resolved;
}
