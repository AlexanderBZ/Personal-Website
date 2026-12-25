"use client";

import { type RefObject, useEffect, useRef } from "react";

/**
 * Calls `onEscape` when the Escape key is pressed while `active` is true.
 * Uses a ref for the latest callback so listeners don't churn on re-renders.
 */
export function useEscapeKey(
  active: boolean,
  onEscape: () => void,
  options?: { preventDefault?: boolean },
): void {
  const onEscapeRef = useRef(onEscape);
  useEffect(() => {
    onEscapeRef.current = onEscape;
  });

  const preventDefault = options?.preventDefault ?? false;

  useEffect(() => {
    if (!active) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (preventDefault) event.preventDefault();
        onEscapeRef.current();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [active, preventDefault]);
}

/**
 * Dismisses a popover/menu when clicking outside `ref` or pressing Escape.
 */
export function useDismissOnOutsideOrEscape(
  open: boolean,
  ref: RefObject<HTMLElement | null>,
  onClose: () => void,
): void {
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEscapeKey(open, onClose);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        onCloseRef.current();
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open, ref]);
}
