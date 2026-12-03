/** Supported homepage activity display modes */
export type ViewModeId = "list" | "chart";

/** View mode metadata for the toggle UI */
export type ViewModeDefinition = {
  id: ViewModeId;
  label: string;
};

/** Extensible map of available view modes */
export const VIEW_MODES: Record<ViewModeId, ViewModeDefinition> = {
  list: { id: "list", label: "List" },
  chart: { id: "chart", label: "Chart" },
};

/** Ordered list for rendering the view mode toggle */
export const VIEW_MODE_OPTIONS: ViewModeDefinition[] = Object.values(VIEW_MODES);

/** Default homepage view when nothing is selected yet */
export const DEFAULT_VIEW_MODE: ViewModeId = "list";

/** Type guard for values read from URL or storage */
export function isViewModeId(value: string): value is ViewModeId {
  return value in VIEW_MODES;
}
