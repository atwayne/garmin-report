"use client";

import { useEffect, useRef, type RefObject } from "react";

type UseModalBehaviorOptions = {
  open: boolean;
  onClose: () => void;
  /** Element to focus when the overlay opens (e.g. close button) */
  initialFocusRef?: RefObject<HTMLElement | null>;
  /** Restore focus to the previously focused element on close (default true) */
  restoreFocus?: boolean;
};

/**
 * Shared Escape / body-scroll-lock / focus behavior for modal overlays.
 * Callers that render custom shells can use this without the Modal wrapper.
 */
export function useModalBehavior({
  open,
  onClose,
  initialFocusRef,
  restoreFocus = true,
}: UseModalBehaviorOptions): void {
  // Keep Escape/backdrop close current without re-binding every parent render
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    const previouslyFocused =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    document.body.style.overflow = "hidden";

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCloseRef.current();
    };

    window.addEventListener("keydown", onKeyDown);
    // Defer focus until after the dialog mounts into the tree
    initialFocusRef?.current?.focus();

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
      if (restoreFocus) {
        previouslyFocused?.focus();
      }
    };
  }, [open, initialFocusRef, restoreFocus]);
}
