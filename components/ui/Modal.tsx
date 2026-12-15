"use client";

import type { ReactNode, RefObject } from "react";
import { useModalBehavior } from "@/components/ui/useModalBehavior";

type ModalProps = {
  open: boolean;
  onClose: () => void;
  /** Heading id wired to aria-labelledby on the dialog panel */
  labelledBy: string;
  /** Backdrop class (e.g. plan-settings-overlay, filter-overlay) */
  overlayClassName: string;
  /** Dialog panel class (e.g. plan-settings, filter-drawer) */
  panelClassName: string;
  /** Use aside for slide-in drawers; default div for centered dialogs */
  panelAs?: "div" | "aside";
  children: ReactNode;
  /** Element to focus when opened (typically the close control) */
  initialFocusRef?: RefObject<HTMLElement | null>;
  /** Restore focus to the previously focused element on close */
  restoreFocus?: boolean;
};

/**
 * Overlay + dialog/drawer shell with Escape, scroll lock, and backdrop close.
 * Domain chrome (header/body/footer) stays in the caller as children.
 */
export function Modal({
  open,
  onClose,
  labelledBy,
  overlayClassName,
  panelClassName,
  panelAs = "div",
  children,
  initialFocusRef,
  restoreFocus,
}: ModalProps) {
  useModalBehavior({ open, onClose, initialFocusRef, restoreFocus });

  if (!open) return null;

  const PanelTag = panelAs;

  return (
    <div
      className={overlayClassName}
      role="presentation"
      onClick={(event) => {
        // Only dismiss when clicking the dimmed backdrop
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <PanelTag
        className={panelClassName}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
      >
        {children}
      </PanelTag>
    </div>
  );
}
