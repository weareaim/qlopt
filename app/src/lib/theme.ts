// Light and dark theme. The choice is kept on this device; without a choice the app follows the system setting.
import * as React from "react";

export type Theme = "light" | "dark";

const STORAGE_KEY = "qlopt-theme";
const THEME_COLOR: Record<Theme, string> = { light: "#f6f7f8", dark: "#0d1214" };

/** Runs in <head> before the page paints, so a dark page never flashes light. */
export const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem("${STORAGE_KEY}");if(t!=="light"&&t!=="dark")t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";var d=document.documentElement;d.classList.toggle("dark",t==="dark");var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute("content",t==="dark"?"${THEME_COLOR.dark}":"${THEME_COLOR.light}")}catch(e){}})();`;

const listeners = new Set<() => void>();

function stored(): Theme | null {
  try {
    const t = window.localStorage.getItem(STORAGE_KEY);
    return t === "light" || t === "dark" ? t : null;
  } catch {
    return null;
  }
}

function systemTheme(): Theme {
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function getTheme(): Theme {
  if (typeof window === "undefined") return "light";
  return stored() ?? systemTheme();
}

function apply(theme: Theme) {
  document.documentElement.classList.toggle("dark", theme === "dark");
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME_COLOR[theme]);
  listeners.forEach((l) => l());
}

export function setTheme(theme: Theme) {
  try {
    window.localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    /* ignore */
  }
  apply(theme);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  // Follow the system setting live, as long as nobody chose a theme on this device.
  const media = window.matchMedia?.("(prefers-color-scheme: dark)");
  const onSystem = () => {
    if (!stored()) apply(systemTheme());
  };
  media?.addEventListener("change", onSystem);
  return () => {
    listeners.delete(listener);
    media?.removeEventListener("change", onSystem);
  };
}

export function useTheme(): [Theme, (theme: Theme) => void] {
  const theme = React.useSyncExternalStore(subscribe, getTheme, () => "light" as Theme);
  return [theme, setTheme];
}
