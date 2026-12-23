import { useContext } from "react";
import { ThemeContext } from "./theme-context";

export function useTheme() {
  const context = useContext(ThemeContext);
  return (
    context ?? {
      preference: "system",
      resolvedTheme: "light",
      setPreference: () => undefined,
    }
  );
}
