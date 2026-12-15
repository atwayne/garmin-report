"use client";

type AsyncStatusProps = {
  loading?: boolean;
  error?: string | null;
  empty?: boolean;
  /** Copy while loading (default "Loading…") */
  loadingText?: string;
  /** Copy when empty and not loading/errored */
  emptyText?: string;
  /** Extra class on the muted loading/empty paragraph */
  className?: string;
  /** Extra class on the error paragraph (defaults include "error") */
  errorClassName?: string;
};

/**
 * Shared loading / error / empty copy for list and detail surfaces.
 * Priority: loading → error → empty → null.
 */
export function AsyncStatus({
  loading = false,
  error = null,
  empty = false,
  loadingText = "Loading…",
  emptyText,
  className,
  errorClassName,
}: AsyncStatusProps) {
  if (loading) {
    return (
      <p className={["muted", className].filter(Boolean).join(" ")}>
        {loadingText}
      </p>
    );
  }

  if (error) {
    return (
      <p className={["error", errorClassName].filter(Boolean).join(" ")}>
        {error}
      </p>
    );
  }

  if (empty && emptyText) {
    return (
      <p className={["muted", className].filter(Boolean).join(" ")}>
        {emptyText}
      </p>
    );
  }

  return null;
}
