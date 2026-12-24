"use client";

import type { SVGProps } from "react";

/** Shared 16×16 stroke icon props for toolbar / row action buttons */
export const ICON_PROPS = {
  width: 16,
  height: 16,
  viewBox: "0 0 24 24",
  fill: "none",
  "aria-hidden": true as const,
};

type IconSizeProps = {
  /** Override default 16×16 when a denser control needs a smaller glyph */
  size?: number;
  className?: string;
};

/** Build svg props from ICON_PROPS with an optional size / className override */
function sizedIconProps({
  size = 16,
  className,
}: IconSizeProps = {}): SVGProps<SVGSVGElement> {
  return {
    ...ICON_PROPS,
    width: size,
    height: size,
    className,
  };
}

/** Plus glyph for create actions */
export function AddIcon(props: IconSizeProps = {}) {
  return (
    <svg {...sizedIconProps(props)}>
      <path
        d="M12 5v14M5 12h14"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Pencil glyph for edit / compose actions */
export function EditIcon(props: IconSizeProps = {}) {
  return (
    <svg {...sizedIconProps(props)}>
      <path
        d="M12 20h9"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
      <path
        d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5Z"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Trash glyph for delete actions */
export function DeleteIcon(props: IconSizeProps = {}) {
  return (
    <svg {...sizedIconProps(props)}>
      <path
        d="M3 6h18M9 6V4h6v2M8 6l1 14h6l1-14"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

type ChevronIconProps = IconSizeProps & {
  /** Pointing direction; CSS can still rotate for expand/collapse */
  direction?: "down" | "up" | "left" | "right";
};

/** Simple chevron for expanders and navigation steppers */
export function ChevronIcon({
  direction = "down",
  size = 16,
  className,
}: ChevronIconProps) {
  // Path points down; rotate via transform for the other directions
  const rotation =
    direction === "down"
      ? undefined
      : direction === "up"
        ? "rotate(180 12 12)"
        : direction === "left"
          ? "rotate(90 12 12)"
          : "rotate(-90 12 12)";

  return (
    <svg {...sizedIconProps({ size, className })}>
      <path
        d="M6 9l6 6 6-6"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        transform={rotation}
      />
    </svg>
  );
}

/** Calendar / .ics export glyph */
export function ExportIcon(props: IconSizeProps = {}) {
  return (
    <svg {...sizedIconProps(props)}>
      <rect
        x="3"
        y="5"
        width="18"
        height="16"
        rx="2"
        stroke="currentColor"
        strokeWidth="1.75"
      />
      <path
        d="M3 10h18M8 3v4M16 3v4"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Circular-arrow glyph for refresh / regenerate actions */
export function RefreshIcon(props: IconSizeProps = {}) {
  return (
    <svg {...sizedIconProps(props)}>
      <path
        d="M20 11a8 8 0 1 0-2.34 5.66M20 4v7h-7"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
