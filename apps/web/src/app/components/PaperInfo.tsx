"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";

/**
 * A paper's details (topics, related papers, its record) behind an info button in the bottom-right corner, so the
 * page itself is just the paper. The panel grows out of the button while its icon turns into a close mark; on
 * phones it slides up as a sheet. Escape, the close mark or a click outside closes it, and focus returns to the
 * button. The details are built ahead of time and stay in the page (hidden and inert while closed).
 */
export default function PaperInfo({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    panel.current?.focus({ preventScroll: true });
    const close = (refocus: boolean) => { setOpen(false); if (refocus) button.current?.focus(); };
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") close(true); };
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!panel.current?.contains(target) && !button.current?.contains(target)) close(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("pointerdown", onPointer); };
  }, [open]);

  return <>
    <div ref={panel} id={id} className="paper-info" role="dialog" aria-label={title} data-open={open || undefined} inert={!open} tabIndex={-1}>
      <div className="paper-info-head">
        <h2>{title}</h2>
        {/* Phones only: there the sheet covers the info button. */}
        <button type="button" className="paper-info-close" onClick={() => { setOpen(false); button.current?.focus(); }} aria-label={`Close ${title.toLowerCase()}`}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>
        </button>
      </div>
      <div className="paper-info-body">{children}</div>
    </div>
    <button ref={button} type="button" className="paper-info-toggle" onClick={() => setOpen(!open)}
      aria-expanded={open} aria-controls={id} aria-label={open ? `Hide ${title.toLowerCase()}` : `Show ${title.toLowerCase()}`} title={title}>
      <svg className="is-info" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5.5"/><circle cx="12" cy="7.75" r=".6" fill="currentColor"/></svg>
      <svg className="is-close" viewBox="0 0 24 24" aria-hidden="true"><path d="m6.5 6.5 11 11M17.5 6.5l-11 11"/></svg>
    </button>
  </>;
}
