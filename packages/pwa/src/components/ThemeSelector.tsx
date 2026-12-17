import { isThemeMode, type ThemeMode } from "../theme/theme.js";

export interface ThemeSelectorProps {
  id?: string;
  value: ThemeMode;
  onChange: (mode: ThemeMode) => void;
}

export function ThemeSelector({ id = "theme-select", value, onChange }: ThemeSelectorProps) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium">
        Tema
      </label>
      <select
        id={id}
        value={value}
        onChange={(event) => {
          const next = event.target.value;
          if (isThemeMode(next)) {
            onChange(next);
          }
        }}
        className="mt-2 min-h-11 w-full rounded-xl border px-3 text-sm"
        style={{
          backgroundColor: "var(--bg)",
          borderColor: "var(--border)",
          color: "var(--fg)",
        }}
      >
        <option value="system">Sistema</option>
        <option value="light">Claro</option>
        <option value="dark">Escuro</option>
      </select>
    </div>
  );
}
