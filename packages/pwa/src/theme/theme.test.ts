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

  it("meets WCAG AA (>= 4.5:1) contrast for text tokens in both themes", () => {
    const parseHex = (hex: string): [number, number, number] => {
      const clean = hex.replace("#", "");
      return [
        Number.parseInt(clean.slice(0, 2), 16),
        Number.parseInt(clean.slice(2, 4), 16),
        Number.parseInt(clean.slice(4, 6), 16),
      ];
    };

    const relativeLuminance = (hex: string): number => {
      const channels = parseHex(hex).map((v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      });
      return (
        0.2126 * (channels[0] ?? 0) + 0.7152 * (channels[1] ?? 0) + 0.0722 * (channels[2] ?? 0)
      );
    };

    const contrastRatio = (fg: string, bg: string): number => {
      const l1 = relativeLuminance(fg);
      const l2 = relativeLuminance(bg);
      const lighter = Math.max(l1, l2);
      const darker = Math.min(l1, l2);
      return (lighter + 0.05) / (darker + 0.05);
    };

    const parseBlock = (block: string): Record<string, string> => {
      const map: Record<string, string> = {};
      for (const match of block.matchAll(/(--[a-z-]+):\s*(#[0-9a-fA-F]{6})/g)) {
        if (match[1] && match[2]) {
          map[match[1]] = match[2];
        }
      }
      return map;
    };

    const css = fs.readFileSync(path.resolve(import.meta.dirname, "tokens.css"), "utf8");
    const lightBlock = css.match(/\[data-theme="light"\]\s*\{([^}]*)\}/)?.[1] ?? "";
    const darkBlock = css.match(/\[data-theme="dark"\]\s*\{([^}]*)\}/)?.[1] ?? "";

    const getToken = (tokens: Record<string, string>, name: string): string => {
      const value = tokens[name];
      expect(value).toBeDefined();
      return value ?? "#000000";
    };

    for (const tokens of [parseBlock(lightBlock), parseBlock(darkBlock)]) {
      expect(
        contrastRatio(getToken(tokens, "--fg"), getToken(tokens, "--bg"))
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(getToken(tokens, "--fg"), getToken(tokens, "--surface"))
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(getToken(tokens, "--muted"), getToken(tokens, "--bg"))
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(getToken(tokens, "--muted"), getToken(tokens, "--surface"))
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(getToken(tokens, "--accent-fg"), getToken(tokens, "--accent"))
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(getToken(tokens, "--danger"), getToken(tokens, "--surface"))
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(getToken(tokens, "--success"), getToken(tokens, "--surface"))
      ).toBeGreaterThanOrEqual(4.5);
    }
  });
});
