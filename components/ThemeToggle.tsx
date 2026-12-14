"use client";

import { useEffect } from "react";

/**
 * Light/dark theme toggle persisted to localStorage (`az-theme`).
 * Defaults to the OS preference until toggled.
 */
export default function ThemeToggle() {
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("az-theme");
      if (saved === "dark" || saved === "light") {
        document.documentElement.dataset.theme = saved;
      }
    } catch {
      // Ignore storage errors in private browsing.
    }
  }, []);
  function handleToggle() {
    const root = document.documentElement;
    const isDark = root.dataset.theme
      ? root.dataset.theme === "dark"
      : window.matchMedia("(prefers-color-scheme: dark)").matches;
    const next = isDark ? "light" : "dark";
    root.dataset.theme = next;
    try {
      window.localStorage.setItem("az-theme", next);
    } catch {
      // Ignore storage errors in private browsing.
    }
  }

  return (
    <button
      className="icon-btn"
      type="button"
      aria-label="Toggle theme"
      onClick={handleToggle}
    >
      <svg
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
        aria-hidden="true"
      >
        <circle cx="8" cy="8" r="6.25" />
        <path
          d="M8 1.75a6.25 6.25 0 0 1 0 12.5z"
          fill="currentColor"
          stroke="none"
        />
      </svg>
      <span className="tip">Theme</span>
    </button>
  );
}
