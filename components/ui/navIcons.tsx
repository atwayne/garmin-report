"use client";

import type { ReactNode } from "react";
import {
  ActivityIcon,
  CoachIcon,
  HealthIcon,
  SettingsIcon,
  TodayIcon,
  TrainingIcon,
  sizedIconProps,
  type IconSizeProps,
} from "@/components/ui/icons";
import type { HomeModuleId, HomeNavGroupId } from "@/lib/homeModule";

/** Shared stroke used by every explorer glyph so 14px rows stay even */
const STROKE = {
  stroke: "currentColor",
  strokeWidth: 1.75,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

/** Stopwatch glyph for the Workouts leaf */
export function WorkoutsIcon(props: IconSizeProps = {}) {
  return (
    <svg {...sizedIconProps(props)}>
      {/* Crown and side button */}
      <path d="M10 3.5h4M12 3.5V6" {...STROKE} />
      <path d="M17.2 6.2 18.6 4.8" {...STROKE} />
      <circle cx="12" cy="13.5" r="7" {...STROKE} />
      {/* Hands at a typical interval split */}
      <path d="M12 13.5V10.2M12 13.5l2.6 1.6" {...STROKE} />
    </svg>
  );
}

/** Bar-chart glyph for the Charts leaf */
export function ChartsIcon(props: IconSizeProps = {}) {
  return (
    <svg {...sizedIconProps(props)}>
      <path d="M4 19.5h16" {...STROKE} />
      <path d="M7 19.5V11M12 19.5V6.5M17 19.5v-5" {...STROKE} />
    </svg>
  );
}

/** Month-grid glyph for the Calendar leaf (distinct from the Today rail icon) */
export function CalendarIcon(props: IconSizeProps = {}) {
  return (
    <svg {...sizedIconProps(props)}>
      <rect x="3.5" y="5" width="17" height="15.5" rx="1.5" {...STROKE} />
      <path d="M3.5 10h17M8 3.5v3M16 3.5v3" {...STROKE} />
      {/* Internal grid so this reads as a month, not a single date */}
      <path d="M3.5 14.5h17M9.2 10v10.5M14.8 10v10.5" {...STROKE} />
    </svg>
  );
}

/** Clipboard glyph for the Plan leaf */
export function PlanIcon(props: IconSizeProps = {}) {
  return (
    <svg {...sizedIconProps(props)}>
      <rect x="6" y="5" width="12" height="15.5" rx="1.5" {...STROKE} />
      <path d="M9 5V3.75h6V5" {...STROKE} />
      <path d="M9 10.5h6M9 14h6M9 17.5h4" {...STROKE} />
    </svg>
  );
}

/** Bullseye glyph for the Goals leaf */
export function GoalsIcon(props: IconSizeProps = {}) {
  return (
    <svg {...sizedIconProps(props)}>
      <circle cx="12" cy="12" r="8" {...STROKE} />
      <circle cx="12" cy="12" r="4.5" {...STROKE} />
      <circle cx="12" cy="12" r="1.25" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** Trophy glyph for the Events leaf */
export function EventsIcon(props: IconSizeProps = {}) {
  return (
    <svg {...sizedIconProps(props)}>
      <path d="M8 4.5h8v4.2a4 4 0 0 1-8 0V4.5Z" {...STROKE} />
      <path d="M8 6.2H5.8A2.3 2.3 0 0 0 8 9.8M16 6.2h2.2A2.3 2.3 0 0 1 16 9.8" {...STROKE} />
      <path d="M12 12.7V16M9 19.5h6M10.2 16h3.6v3.5h-3.6z" {...STROKE} />
    </svg>
  );
}

/** Droplet glyph for the Fueling leaf */
export function FuelingIcon(props: IconSizeProps = {}) {
  return (
    <svg {...sizedIconProps(props)}>
      <path
        d="M12 3.5s6.5 7.1 6.5 11.1A6.5 6.5 0 0 1 5.5 14.6C5.5 10.6 12 3.5 12 3.5Z"
        {...STROKE}
      />
    </svg>
  );
}

/** Dual-beat waveform for the HRV leaf */
export function HrvIcon(props: IconSizeProps = {}) {
  return (
    <svg {...sizedIconProps(props)}>
      <path
        d="M2.5 12h3l1.6-4.2 2.2 8.4 1.8-6.4 1.5 4.4 1.4-2.2H21.5"
        {...STROKE}
      />
    </svg>
  );
}

/** Crescent-moon glyph for the Sleep leaf */
export function SleepIcon(props: IconSizeProps = {}) {
  return (
    <svg {...sizedIconProps(props)}>
      <path
        d="M16.8 14.8A7.2 7.2 0 0 1 9.2 5.4 7.4 7.4 0 1 0 18.8 16a7 7 0 0 1-2-1.2Z"
        {...STROKE}
      />
    </svg>
  );
}

/** Battery glyph for the Body Battery leaf */
export function BodyBatteryIcon(props: IconSizeProps = {}) {
  return (
    <svg {...sizedIconProps(props)}>
      <rect x="3" y="7.5" width="15.5" height="9" rx="1.5" {...STROKE} />
      <path d="M18.5 10.5h2v3h-2" {...STROKE} />
      {/* Charge bars */}
      <path d="M6.2 10.2v3.6M9.4 10.2v3.6M12.6 10.2v3.6" {...STROKE} />
    </svg>
  );
}

/** Heart-with-pulse glyph for the Resting HR leaf */
export function RestingHrIcon(props: IconSizeProps = {}) {
  return (
    <svg {...sizedIconProps(props)}>
      <path
        d="M12 19.5s-6.6-4.1-6.6-8.6A3.5 3.5 0 0 1 12 8.2a3.5 3.5 0 0 1 6.6 2.7c0 4.5-6.6 8.6-6.6 8.6Z"
        {...STROKE}
      />
      <path d="M8.2 12.2h1.6l.9-1.8 1.4 3.4.8-1.6H15.8" {...STROKE} />
    </svg>
  );
}

/** Gauge glyph for the VO₂ Max leaf — reads more clearly than lungs at 14px */
export function Vo2MaxIcon(props: IconSizeProps = {}) {
  return (
    <svg {...sizedIconProps(props)}>
      {/* Dial arc */}
      <path d="M5.2 16.2A7.6 7.6 0 1 1 18.8 16.2" {...STROKE} />
      {/* Needle pointing toward the high end */}
      <path d="M12 14.8 16.4 9.2" {...STROKE} />
      <circle cx="12" cy="14.8" r="1.15" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** Report glyph for the Period Reviews leaf */
export function PeriodReviewsIcon(props: IconSizeProps = {}) {
  return (
    <svg {...sizedIconProps(props)}>
      <path d="M7 3.75h6.5L19 9.25V20.25H7V3.75Z" {...STROKE} />
      <path d="M13.5 3.75V9.25H19" {...STROKE} />
      <path d="M9.5 13h5M9.5 16.2h3.4" {...STROKE} />
    </svg>
  );
}

/** Bookmark glyph for the Training Memories leaf */
export function TrainingMemoriesIcon(props: IconSizeProps = {}) {
  return (
    <svg {...sizedIconProps(props)}>
      <path d="M7 4.25h10v15.5L12 16.4 7 19.75V4.25Z" {...STROKE} />
    </svg>
  );
}

/** Clock-rewind glyph for the LLM History leaf */
export function LlmHistoryIcon(props: IconSizeProps = {}) {
  return (
    <svg {...sizedIconProps(props)}>
      <path d="M4.6 12a7.4 7.4 0 1 0 2.1-5.2" {...STROKE} />
      <path d="M4.5 4.8v3.6H8" {...STROKE} />
      <path d="M12 8.4V12l2.6 1.6" {...STROKE} />
    </svg>
  );
}

/** Icon component type shared by the home-nav dictionaries */
type NavIcon = (props: IconSizeProps) => ReactNode;

/**
 * Per-leaf explorer icons. Keys match HomeModuleId so a new module
 * cannot land in the nav without a glyph.
 */
export const HOME_NAV_MODULE_ICONS: Record<HomeModuleId, NavIcon> = {
  today: TodayIcon,
  workouts: WorkoutsIcon,
  charts: ChartsIcon,
  log: CalendarIcon,
  plan: PlanIcon,
  goals: GoalsIcon,
  events: EventsIcon,
  fueling: FuelingIcon,
  hrv: HrvIcon,
  sleep: SleepIcon,
  "body-battery": BodyBatteryIcon,
  "resting-hr": RestingHrIcon,
  "vo2-max": Vo2MaxIcon,
  "ask-coach": CoachIcon,
  "period-reviews": PeriodReviewsIcon,
  "training-memories": TrainingMemoriesIcon,
  "llm-history": LlmHistoryIcon,
  settings: SettingsIcon,
};

/** L1 folder icons reused from the activity rail */
export const HOME_NAV_GROUP_ICONS: Record<HomeNavGroupId, NavIcon> = {
  activity: ActivityIcon,
  training: TrainingIcon,
  health: HealthIcon,
  coach: CoachIcon,
};

type HomeNavModuleIconProps = IconSizeProps & {
  /** Leaf whose glyph should render */
  moduleId: HomeModuleId;
};

/** Render the explorer icon for a home-nav leaf */
export function HomeNavModuleIcon({
  moduleId,
  size = 14,
  className,
}: HomeNavModuleIconProps) {
  const Icon = HOME_NAV_MODULE_ICONS[moduleId];
  return <Icon size={size} className={className} />;
}

type HomeNavGroupIconProps = IconSizeProps & {
  /** L1 group whose glyph should render */
  groupId: HomeNavGroupId;
};

/** Render the explorer icon for a home-nav folder */
export function HomeNavGroupIcon({
  groupId,
  size = 14,
  className,
}: HomeNavGroupIconProps) {
  const Icon = HOME_NAV_GROUP_ICONS[groupId];
  return <Icon size={size} className={className} />;
}
