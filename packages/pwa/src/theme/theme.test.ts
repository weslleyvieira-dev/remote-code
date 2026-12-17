import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { BRAND } from "./brand.js";
import {
  REQUIRED_THEME_TOKENS,
  THEME_COLOR_META,
  applyThemeToTarget,
  isThemeMode,
  resolveTheme,
} from "./theme.js";

describe("theme tokens and brand placeholders", () => {
  it("defines all required CSS tokens in light and dark themes", () => {
    const cssPath = path.resolve(import.meta.dirname, "tokens.css");
    const css = fs.readFileSync(cssPath, "utf8");

    const lightMatch = css.match(/\[data-theme="light"\]\s*\{([^}]*)\}/);
    const darkMatch = css.match(/\[data-theme="dark"\]\s*\{([^}]*)\}/);

    expect(lightMatch).not.toBeNull();
    expect(darkMatch).not.toBeNull();

    const lightBlock = lightMatch?.[1] ?? "";
    const darkBlock = darkMatch?.[1] ?? "";

    for (const token of REQUIRED_THEME_TOKENS) {
      expect(lightBlock).toContain(`${token}:`);
      expect(darkBlock).toContain(`${token}:`);
    }
  });

  it("resolves theme modes and applies data-theme and theme-color", () => {
    expect(isThemeMode("light")).toBe(true);
    expect(isThemeMode("dark")).toBe(true);
    expect(isThemeMode("system")).toBe(true);
    expect(isThemeMode("sepia")).toBe(false);

    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");

    let appliedTheme = "";
    let appliedColor = "";
    const resolved = applyThemeToTarget("system", true, {
      setThemeAttribute: (theme) => {
        appliedTheme = theme;
      },
      setThemeColorMeta: (color) => {
        appliedColor = color;
      },
    });

    expect(resolved).toBe("dark");
    expect(appliedTheme).toBe("dark");
    expect(appliedColor).toBe(THEME_COLOR_META.dark);
  });

  it("centralizes placeholder brand constants", () => {
    expect(BRAND.isPlaceholder).toBe(true);
    expect(BRAND.name).toBe("Remote Code");
  });
});
