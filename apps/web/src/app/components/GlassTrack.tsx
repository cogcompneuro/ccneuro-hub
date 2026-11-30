"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

type Box = { x: number; y: number; width: number; height: number };
const ITEM = "a, button, summary";
const SELECTED = "[aria-current]:not([aria-current='false']), .active";
const same = (a: Box | null, b: Box | null) => a === b || Boolean(a && b && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height);

/**
 * A frosted-glass indicator that slides to the selected item ([aria-current] or .active)
 * and follows the pointer or keyboard focus. Used by every tab-like control so selection
 * looks and moves the same everywhere.
 */
export default function GlassTrack({ as: Tag = "div", className, label, children }: {
  as?: "div" | "nav" | "ul"; className?: string; label?: string; children: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  const [selected, setSelected] = useState<Box | null>(null);
  const [preview, setPreview] = useState<Box | null>(null);
  // Appear in place on first paint; only slide once positioned (e.g. between navigations).
  const [ready, setReady] = useState(false);

  const measure = useCallback((element: Element | null): Box | null => {
    const container = ref.current;
    if (!container || !element) return null;
    const outer = container.getBoundingClientRect();
    const inner = element.getBoundingClientRect();
    // Scroll offsets keep the indicator on its item when the track itself scrolls (e.g. a swipeable row).
    return { x: inner.left - outer.left + container.scrollLeft, y: inner.top - outer.top + container.scrollTop, width: inner.width, height: inner.height };
  }, []);

  // Re-measure after every render (selection changes with navigation) but only store real changes.
  const update = useCallback(() => {
    const next = measure(ref.current?.querySelector(SELECTED) ?? null);
    setSelected((current) => (same(current, next) ? current : next));
  }, [measure]);
  useLayoutEffect(update);
  // In a row that swipes sideways (phones), bring the selected item into view.
  const selectedX = selected?.x, selectedWidth = selected?.width;
  useLayoutEffect(() => {
    const container = ref.current;
    if (!container || selectedX === undefined || selectedWidth === undefined || container.scrollWidth <= container.clientWidth) return;
    const visible = selectedX >= container.scrollLeft && selectedX + selectedWidth <= container.scrollLeft + container.clientWidth;
    if (!visible) container.scrollLeft = Math.max(0, selectedX - (container.clientWidth - selectedWidth) / 2);
  }, [selectedX, selectedWidth]);
  useEffect(() => {
    if (ready || !selected) return;
    const frame = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(frame);
  }, [ready, selected]);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(update);
    if (ref.current) observer.observe(ref.current);
    window.addEventListener("resize", update);
    return () => { observer.disconnect(); window.removeEventListener("resize", update); };
  }, [update]);

  const follow = (target: EventTarget | null) => {
    const item = (target as Element | null)?.closest?.(ITEM);
    const next = item && ref.current?.contains(item) ? measure(item) : null;
    setPreview((current) => (same(current, next) ? current : next));
  };
  const box = preview || selected;

  return <Tag ref={ref as never} className={`glass-track${className ? ` ${className}` : ""}`} aria-label={label}
    onPointerOver={(event) => follow(event.target)} onPointerLeave={() => setPreview(null)}
    onFocus={(event) => { if ((event.target as Element).matches(":focus-visible")) follow(event.target); }}
    onBlur={() => setPreview(null)}>
    <span className={`glass-indicator${preview ? " is-preview" : ""}${ready ? " is-ready" : ""}`} aria-hidden="true"
      style={box ? { width: box.width, height: box.height, transform: `translate(${box.x}px, ${box.y}px)`, opacity: 1 } : { opacity: 0 }}/>
    {children}
  </Tag>;
}
