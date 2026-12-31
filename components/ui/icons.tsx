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

export type IconSizeProps = {
  /** Override default 16×16 when a denser control needs a smaller glyph */
  size?: number;
  className?: string;
};

/** Build svg props from ICON_PROPS with an optional size / className override */
export function sizedIconProps({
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

/** Folder / explorer glyph for the IDE activity rail */
export function ExplorerIcon(props: IconSizeProps = {}) {
  return (
    <svg {...sizedIconProps(props)}>
      <path
        d="M3 7.5A1.5 1.5 0 0 1 4.5 6H9l2 2h8.5A1.5 1.5 0 0 1 21 9.5v8A1.5 1.5 0 0 1 19.5 19h-15A1.5 1.5 0 0 1 3 17.5v-10Z"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Simple file glyph for explorer leaves */
export function FileIcon(props: IconSizeProps = {}) {
  return (
    <svg {...sizedIconProps(props)}>
      <path
        d="M7 3.75h6.5L19 9.25V20.25H7V3.75Z"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <path
        d="M13.5 3.75V9.25H19"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Calendar / today glyph for the IDE activity rail */
export function TodayIcon(props: IconSizeProps = {}) {
  return (
    <svg {...sizedIconProps(props)}>
      <rect
        x="3.5"
        y="5"
        width="17"
        height="15.5"
        rx="1.5"
        stroke="currentColor"
        strokeWidth="1.75"
      />
      <path
        d="M3.5 10h17M8 3.5v3M16 3.5v3"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Pulse glyph for the Activity rail group */
export function ActivityIcon(props: IconSizeProps = {}) {
  return (
    <svg {...sizedIconProps(props)}>
      <path
        d="M3 12h4l2.5-6 5 12 2.5-6H21"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Flag / plan glyph for the Training rail group */
export function TrainingIcon(props: IconSizeProps = {}) {
  return (
    <svg {...sizedIconProps(props)}>
      <path
        d="M6 21V4.5M6 4.5h11l-2.2 4 2.2 4H6"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Heart glyph for the Health rail group */
export function HealthIcon(props: IconSizeProps = {}) {
  return (
    <svg {...sizedIconProps(props)}>
      <path
        d="M12 20s-7-4.4-7-9.2A3.8 3.8 0 0 1 12 8a3.8 3.8 0 0 1 7 2.8C19 15.6 12 20 12 20Z"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Chat glyph for the Coach rail group */
export function CoachIcon(props: IconSizeProps = {}) {
  return (
    <svg {...sizedIconProps(props)}>
      <path
        d="M5 18.5 3.5 21V6.5A2 2 0 0 1 5.5 4.5h13A2 2 0 0 1 20.5 6.5v8a2 2 0 0 1-2 2H8.2L5 18.5Z"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Gear glyph for Settings on the IDE activity rail and explorer */
export function SettingsIcon(props: IconSizeProps = {}) {
  return (
    <svg {...sizedIconProps(props)}>
      {/* Toothed ring so the mark reads as a gear at explorer size */}
      <path
        d="M10.2 3.6h3.6l.4 2.1 1.9.8 1.8-1.2 2.5 2.5-1.2 1.8.8 1.9 2.1.4v3.6l-2.1.4-.8 1.9 1.2 1.8-2.5 2.5-1.8-1.2-1.9.8-.4 2.1h-3.6l-.4-2.1-1.9-.8-1.8 1.2-2.5-2.5 1.2-1.8-.8-1.9-2.1-.4v-3.6l2.1-.4.8-1.9-1.2-1.8 2.5-2.5 1.8 1.2 1.9-.8.4-2.1Z"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="2.6" stroke="currentColor" strokeWidth="1.75" />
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
