"use client";

import dynamic from "next/dynamic";

/**
 * Lazy react-markdown wrapper so Coach / analyse surfaces do not pull
 * the markdown parser into the initial desktop home bundle.
 */
export const Markdown = dynamic(() => import("react-markdown"), {
  loading: () => <p className="muted">Loading…</p>,
});
