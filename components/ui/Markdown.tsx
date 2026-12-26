"use client";

import dynamic from "next/dynamic";
import remarkGfm from "remark-gfm";

/** Lazy react-markdown so Coach surfaces do not pull the parser into the initial bundle */
const ReactMarkdown = dynamic(() => import("react-markdown"), {
  loading: () => <p className="muted">Loading…</p>,
});

type MarkdownProps = {
  /** Markdown source string from the coach / analyse APIs */
  source: string;
  /** Optional wrapper class (e.g. coach-response__body) */
  className?: string;
};

/**
 * Shared Markdown renderer for Coach analyse / Ask Coach replies.
 * Lazy-loads react-markdown behind a thin className wrapper.
 * remark-gfm turns pipe tables and other GitHub markdown into real elements.
 */
export function Markdown({ source, className }: MarkdownProps) {
  return (
    <div className={className}>
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{source}</ReactMarkdown>
    </div>
  );
}
