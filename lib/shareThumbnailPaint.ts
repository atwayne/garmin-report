/**
 * html-to-image deep-clones each thumbnail `<svg>` without walking its children,
 * so page CSS never reaches `.course` / `.mark`. The file's own
 * `prefers-color-scheme` stylesheet then paints every route the same gray.
 *
 * Bake the live computed paint onto inline styles before capture, then restore
 * so a later theme change can still recolor the on-screen mosaic.
 */

/** CSS selectors for painted nodes inside a course thumbnail SVG */
const COURSE_PAINT_SELECTOR = ".course, .mark, .start, .end";

/** Undo a bake so the live card returns to stylesheet-driven colors */
export type ShareThumbnailPaintRestore = () => void;

/** True when this SVG node is a start/end marker rather than a course stroke */
function isMarker(el: Element): boolean {
  return el.classList.contains("start") || el.classList.contains("end");
}

/**
 * Copy computed stroke/fill onto thumbnail SVG internals and drop the file
 * stylesheet so PNG export keeps category colors and the thicker course line.
 */
export function bakeShareThumbnailPaint(
  root: ParentNode,
): ShareThumbnailPaintRestore {
  const restorers: Array<() => void> = [];

  root
    .querySelectorAll<SVGSVGElement>(
      ".share-card__thumb-svg svg, .yearly-report__thumb-svg svg",
    )
    .forEach(
    (svg) => {
      svg.querySelectorAll<SVGElement>(COURSE_PAINT_SELECTOR).forEach((el) => {
        const previousStyle = el.getAttribute("style");
        restorers.push(() => {
          if (previousStyle == null) el.removeAttribute("style");
          else el.setAttribute("style", previousStyle);
        });

        const computed = getComputedStyle(el);
        if (isMarker(el)) {
          // Start/end dots are fills in the source SVG stylesheet
          el.style.fill = computed.fill;
          return;
        }

        // Inline paint beats both page CSS and the file's prefers-color-scheme rules
        el.style.fill = "none";
        el.style.stroke = computed.stroke;
        el.style.strokeWidth = computed.strokeWidth;
        el.style.strokeLinecap = computed.strokeLinecap;
        el.style.strokeLinejoin = computed.strokeLinejoin;
      });

      svg.querySelectorAll("style").forEach((styleEl) => {
        const parent = styleEl.parentNode;
        const next = styleEl.nextSibling;
        styleEl.remove();
        restorers.push(() => {
          if (!parent) return;
          parent.insertBefore(styleEl, next);
        });
      });
    },
  );

  return () => {
    for (let i = restorers.length - 1; i >= 0; i -= 1) {
      restorers[i]?.();
    }
  };
}

/**
 * Wait until force-loaded mosaic SVGs have mounted into the share card.
 * Export used to capture as soon as the fetch cache was warm, which could
 * race the React commit that actually inlines the markup.
 */
export async function waitForShareThumbnailSvgs(
  root: ParentNode,
  expectedCount: number,
  timeoutMs = 4000,
): Promise<void> {
  if (expectedCount <= 0) return;

  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const mounted = root.querySelectorAll(
      ".share-card__thumb-svg svg, .yearly-report__thumb-svg svg",
    ).length;
    if (mounted >= expectedCount) return;
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => resolve());
    });
  }
}
