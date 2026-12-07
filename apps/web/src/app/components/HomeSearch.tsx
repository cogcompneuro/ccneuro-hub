"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { queryHref } from "@/app/components/QueryForm";
import { suggestions } from "@/lib/search";
import { groupBy, interleave, shuffled } from "@/lib/shuffle";
import { withBase } from "@/lib/site";
import { useSearchIndex } from "@/lib/use-index";

type Hint = { kind: string; text: string };
type Suggestion = { href: string; label: string; detail: string; color?: string };
type Suggestions = { topics: Suggestion[]; people: Suggestion[]; talks: Suggestion[]; papers: Suggestion[] };
const GROUPS: { key: keyof Suggestions; label: string }[] = [
  { key: "topics", label: "Topics" }, { key: "people", label: "People" }, { key: "talks", label: "Talks" }, { key: "papers", label: "Papers" },
];
const EMPTY: Suggestions = { topics: [], people: [], talks: [], papers: [] };
// Milliseconds: per character typed, per character erased, reading time, pause between hints.
const TYPE = 45, ERASE = 20, HOLD = 2200, GAP = 350, STILL = 3200;

/**
 * Types example searches into the empty field, one after another: a topic, a researcher, a paper.
 * With reduced motion each hint appears whole and is swapped after a few seconds.
 */
function useTypedHint(pool: Hint[], idle: boolean) {
  // The pool shuffled within each kind on every visit, still taking the kinds in turn.
  const [hints, setHints] = useState(pool);
  useEffect(() => setHints(interleave(groupBy(pool, (hint) => hint.kind).map(shuffled))), [pool]);
  const [index, setIndex] = useState(0);
  const [shown, setShown] = useState(0);
  const [erasing, setErasing] = useState(false);
  const [still, setStill] = useState(false);
  useEffect(() => { setStill(window.matchMedia("(prefers-reduced-motion: reduce)").matches); }, []);
  useEffect(() => {
    if (!hints.length || !idle) return;
    const length = hints[index].text.length;
    const next = () => { setErasing(false); setShown(0); setIndex((index + 1) % hints.length); };
    const timer = still ? setTimeout(next, STILL)
      : !erasing && shown < length ? setTimeout(() => setShown(shown + 1), TYPE)
      : !erasing ? setTimeout(() => setErasing(true), HOLD)
      : shown > 0 ? setTimeout(() => setShown(shown - 1), ERASE)
      : setTimeout(next, GAP);
    return () => clearTimeout(timer);
  }, [hints, idle, index, shown, erasing, still]);
  if (!hints.length) return null;
  const hint = hints[index];
  return { kind: hint.kind, text: still ? hint.text : hint.text.slice(0, shown) };
}

/**
 * The home search as a combobox: suggestions grouped by kind while typing, arrow keys to move,
 * Enter to open. Suggestions come from the published search index, fetched on first use.
 */
export default function HomeSearch({ hints = [], defaultQuery = "", scope, placeholder = "Papers, people, topics…" }: {
  hints?: Hint[];
  /** The query already searched for, on the search page. */
  defaultQuery?: string;
  /** A result type to keep when searching again (the search page's tabs). */
  scope?: string;
  placeholder?: string;
}) {
  const router = useRouter();
  const id = useId();
  const [query, setQuery] = useState(defaultQuery);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const box = useRef<HTMLFormElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  // Hints type out only while the field waits untouched; focusing it leaves one caret and the plain placeholder.
  const [focused, setFocused] = useState(false);
  const ghost = useTypedHint(hints, !query && !focused);
  const showGhost = ready && ghost && !query && !focused;

  // The index loads the first time the box is used; until the abstracts arrive, papers match on everything else.
  const [used, setUsed] = useState(false);
  const { index: quick } = useSearchIndex(["people", "talks"], used);
  const { index: full } = useSearchIndex(["people", "talks", "abstracts"], used);
  const typed = query.trim();
  const results: Suggestions = useMemo(() => {
    const source = full || quick;
    return source && typed.length >= 2 ? suggestions(source, typed) : EMPTY;
  }, [full, quick, typed]);
  useEffect(() => setActive(-1), [results]);

  const q = query.trim();
  const searchAll: Suggestion = { href: queryHref("/search", { q, type: scope }), label: `Search everything for “${q}”`, detail: "" };
  const options = q.length >= 2 ? [...GROUPS.flatMap(({ key }) => results[key]), searchAll] : [];
  const expanded = open && options.length > 0;
  const optionId = (index: number) => `${id}-option-${index}`;

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (!options.length) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      setActive((current) => event.key === "ArrowDown" ? (current + 1) % options.length : (current <= 0 ? options.length : current) - 1);
    } else if (event.key === "Enter" && expanded && active >= 0) {
      event.preventDefault();
      router.push(options[active].href);
    } else if (event.key === "Escape") {
      setOpen(false); setActive(-1);
    }
  }

  let index = -1;
  return <form ref={box} className="home-search-box" role="search" action={withBase("/search")}
    onSubmit={(event) => { event.preventDefault(); router.push(searchAll.href); }}
    onBlur={(event) => { if (!box.current?.contains(event.relatedTarget as Node)) setOpen(false); }}>
    <label className="sr-only" htmlFor={`${id}-input`}>Search papers, people, topics and talks</label>
    <div className="home-search-field">
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg>
      <span className="home-search-input">
        <input id={`${id}-input`} type="search" name="q" value={query} placeholder={showGhost ? "" : placeholder} autoComplete="off"
          role="combobox" aria-expanded={expanded} aria-controls={`${id}-list`} aria-autocomplete="list"
          aria-activedescendant={expanded && active >= 0 ? optionId(active) : undefined}
          onChange={(event) => { setQuery(event.target.value); setOpen(true); setUsed(true); }} onFocus={() => { setOpen(true); setUsed(true); setFocused(true); }} onBlur={() => setFocused(false)} onKeyDown={onKeyDown}/>
        {showGhost && <span className="home-search-ghost" aria-hidden="true">
          {ghost.text && <small>{ghost.kind}</small>}<span>{ghost.text}</span><i/>
        </span>}
      </span>
      {scope && <input type="hidden" name="type" value={scope}/>}
      <button type="submit">Search</button>
    </div>
    <div className="home-suggest" id={`${id}-list`} role="listbox" aria-label="Suggestions" hidden={!expanded}>
      {GROUPS.map(({ key, label }) => results[key].length > 0 && <div key={key} role="group" aria-label={label} className="home-suggest-group">
        <p aria-hidden="true">{label}</p>
        {results[key].map((item) => { index += 1; const mine = index; return <a key={item.href} id={optionId(mine)} role="option" aria-selected={active === mine} href={withBase(item.href)} tabIndex={-1}
          onMouseEnter={() => setActive(mine)}>
          {item.color && <i className="chip-dot" style={{ "--chip-color": item.color } as React.CSSProperties} aria-hidden="true"/>}
          <span>{item.label}</span>{item.detail && <small>{item.detail}</small>}
        </a>; })}
      </div>)}
      {options.length > 0 && (() => { index += 1; const mine = index; return <a id={optionId(mine)} role="option" aria-selected={active === mine} href={withBase(searchAll.href)} tabIndex={-1}
        className="home-suggest-all" onMouseEnter={() => setActive(mine)}><span>{searchAll.label}</span><small aria-hidden="true">↵</small></a>; })()}
    </div>
  </form>;
}
