"use client";

import type { CourseThumbnailCategory } from "@/lib/courseThumbnail";
import { useCourseThumbnail } from "@/lib/useCourseThumbnail";

type CourseThumbnailProps = {
  activityId: number;
  category: CourseThumbnailCategory;
  /** Extra class names (e.g. mobile-course-thumb) */
  className?: string;
};

/**
 * Loads the course-shape SVG and inlines it so app theme tokens can override
 * the file's prefers-color-scheme strokes. Category modifier selects the stroke.
 */
export function CourseThumbnail({
  activityId,
  category,
  className,
}: CourseThumbnailProps) {
  const svgMarkup = useCourseThumbnail(activityId);

  if (!svgMarkup) return null;

  const classes = [
    "course-thumb",
    `course-thumb--${category}`,
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      className={classes}
      role="img"
      aria-label="Course shape"
      // Trusted SVG generated locally by garmin-data from FIT GPS points
      dangerouslySetInnerHTML={{ __html: svgMarkup }}
    />
  );
}
