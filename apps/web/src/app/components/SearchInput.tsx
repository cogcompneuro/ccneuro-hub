"use client";

import { useEffect, useRef, useState } from "react";

/** Milliseconds of quiet after typing before the list updates. */
const WAIT = 250;

/**
 * The search field of a list page (People, Papers): a magnifier inside the field, and the list filters as the
 * reader types. After a short pause it submits its QueryForm, which updates the URL in place; Enter applies it at
 * once. It takes up the URL's query when that changes from elsewhere (a "clear filters" link), but never while
 * the reader is typing in it.
 */
export default function SearchInput({ id, value, label, placeholder, name = "q" }: {
  id: string; value: string; label: string; placeholder: string; name?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const [text, setText] = useState(value);
  useEffect(() => { if (document.activeElement !== ref.current) setText(value); }, [value]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const apply = () => {
    window.clearTimeout(timer.current);
    const form = ref.current?.form;
    if (!form) return;
    form.dataset.typing = "true";
    form.requestSubmit();
  };

  return <span className="search-input">
    <label className="sr-only" htmlFor={id}>{label}</label>
    <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/></svg>
    <input ref={ref} id={id} type="search" name={name} value={text} placeholder={placeholder} autoComplete="off"
      onChange={(event) => { setText(event.target.value); window.clearTimeout(timer.current); timer.current = window.setTimeout(apply, WAIT); }}
      onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); apply(); } }}/>
  </span>;
}
