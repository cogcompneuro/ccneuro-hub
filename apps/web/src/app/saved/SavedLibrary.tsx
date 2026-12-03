"use client";

import Link from "@/app/components/SiteLink";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import GlassTrack from "@/app/components/GlassTrack";
import Chip from "@/app/components/Chip";
import type { CardTheme } from "@/app/components/PaperCardView";
import PaperRow from "@/app/components/PaperRow";
import ResearcherChip from "@/app/components/ResearcherChip";
import SaveButton from "@/app/components/SaveButton";
import TalkCardView from "@/app/components/TalkCardView";
import type { Talk } from "@/lib/data";
import { paperItem, topicColorIn, topicHrefIn, type PaperItem, type SearchIndex, type TalkSpeaker } from "@/lib/search";
import { useSearchIndex } from "@/lib/use-index";
import { restoreSaved, toggleSaved, useLibrary, type SavedItem, type SavedKind } from "@/lib/library";

type SavedPerson = { id: string; name: string; affiliation: string | null; papers: number; topics: CardTheme[] };
type Resolved =
  | { kind: "paper"; data: PaperItem }
  | { kind: "talk"; data: { talk: Talk; speakers: TalkSpeaker[] } }
  | { kind: "researcher"; data: SavedPerson }
  | { kind: "missing" };

const sections: { kind: SavedKind; label: string }[] = [
  { kind: "paper", label: "Papers" }, { kind: "talk", label: "Talks" }, { kind: "researcher", label: "People" },
];
const keyOf = (item: Pick<SavedItem, "kind" | "id">) => `${item.kind}:${item.id}`;
const noop = () => () => {};

function resolve(index: SearchIndex, item: SavedItem): Resolved {
  const theme = (label: string, inferred: boolean): CardTheme => ({ label, color: topicColorIn(index.topics, label), href: topicHrefIn(index.topics, label), inferred });
  if (item.kind === "paper") {
    // The same row as every other paper list.
    const entry = index.papers.find((paper) => paper.id === item.id);
    return entry ? { kind: "paper", data: paperItem(index, entry) } : { kind: "missing" };
  }
  if (item.kind === "talk") {
    const found = index.talks?.find(({ talk }) => talk.id === item.id);
    return found ? { kind: "talk", data: { talk: found.talk, speakers: found.speakers } } : { kind: "missing" };
  }
  const person = index.people?.find((entry) => entry.id === item.id);
  return person ? { kind: "researcher", data: {
    id: person.id, name: person.name, affiliation: person.affiliations[0] ?? null, papers: person.papers.length,
    topics: person.themes.slice(0, 2).map(([label]) => theme(label, true)),
  } } : { kind: "missing" };
}

function titleOf(entry: Resolved | undefined) {
  if (!entry || entry.kind === "missing") return "item";
  if (entry.kind === "paper") return entry.data.title;
  if (entry.kind === "talk") return entry.data.talk.title || "Untitled talk";
  return entry.data.name;
}

/** The saved page below its title: `intro` heads it, with the type tabs under it once something is saved. */
export default function SavedLibrary({ intro }: { intro: ReactNode }) {
  const items = useLibrary();
  const hydrated = useSyncExternalStore(noop, () => true, () => false);
  const [filter, setFilter] = useState<SavedKind | "all">("all");
  const [undo, setUndo] = useState<{ item: SavedItem; title: string } | null>(null);
  const previous = useRef<SavedItem[]>(items);
  // Saved items are ids; their cards come from the published index, loaded once something is saved.
  const { index, failed } = useSearchIndex(["people", "talks"], items.length > 0);
  const resolved = useMemo(() => new Map(index ? items.map((item) => [keyOf(item), resolve(index, item)] as const) : []), [index, items]);

  // Offer undo when something disappears from the library while this page is open; its title
  // comes from the cards as they were before it went.
  const previousCards = useRef(resolved);
  useEffect(() => {
    const current = new Set(items.map(keyOf));
    const removed = previous.current.find((item) => !current.has(keyOf(item)));
    previous.current = items;
    if (removed) setUndo({ item: removed, title: titleOf(previousCards.current.get(keyOf(removed))) });
    previousCards.current = resolved;
  }, [items, resolved]);
  useEffect(() => {
    if (!undo) return;
    const timer = window.setTimeout(() => setUndo(null), 8000);
    return () => window.clearTimeout(timer);
  }, [undo]);

  const missing = items.filter((item) => resolved.get(keyOf(item))?.kind === "missing");
  const shown = useMemo(() => items.filter((item) => resolved.get(keyOf(item))?.kind !== "missing"), [items, resolved]);
  const counts = useMemo(() => Object.fromEntries(sections.map(({ kind }) => [kind, shown.filter((item) => item.kind === kind).length])) as Record<SavedKind, number>, [shown]);

  if (!hydrated) return <><div className="page-head">{intro}</div><div className="saved-loading" aria-busy="true"/></>;
  if (!items.length) return <>
    <div className="page-head">{intro}</div>
    <div className="empty-state saved-empty">
      <h2>Nothing saved yet</h2>
      <p>Use <strong>Save</strong> on any paper, talk or researcher profile to keep it here.</p>
      <p><Link href="/search">Search the archive</Link> · <Link href="/talks">Browse talks</Link></p>
    </div>
    <UndoBar undo={undo} onUndo={() => { if (undo) restoreSaved(undo.item); setUndo(null); }}/>
  </>;

  return <div className="saved-library">
    <div className="page-head">
      {intro}
      <GlassTrack className="segmented page-tabs saved-filter" label="Show">
        <button type="button" className={filter === "all" ? "active" : undefined} aria-pressed={filter === "all"} onClick={() => setFilter("all")}>All <small>{shown.length}</small></button>
        {sections.map(({ kind, label }) => <button key={kind} type="button" className={filter === kind ? "active" : undefined} aria-pressed={filter === kind}
          disabled={!counts[kind]} onClick={() => setFilter(kind)}>{label} <small>{counts[kind]}</small></button>)}
      </GlassTrack>
    </div>

    {failed && <p className="saved-missing">Saved items could not be loaded. Check your connection and reload.</p>}
    {missing.length > 0 && <p className="saved-missing">
      {missing.length === 1 ? "One saved item is" : `${missing.length} saved items are`} no longer in the archive.
      <button type="button" onClick={() => missing.forEach((item) => toggleSaved(item.kind, item.id))}>Remove {missing.length === 1 ? "it" : "them"}</button>
    </p>}

    {sections.filter(({ kind }) => counts[kind] && (filter === "all" || filter === kind)).map(({ kind, label }) => {
      const entries = shown.filter((item) => item.kind === kind);
      return <section key={kind} className="saved-section" aria-labelledby={`saved-${kind}`}>
        <div className="section-head"><h2 id={`saved-${kind}`}>{label}</h2><span>{entries.length}</span></div>
        {kind === "paper"
          ? <ul className="paper-rows">{entries.map((item) => { const entry = resolved.get(keyOf(item));
              return entry?.kind === "paper" ? <PaperRow key={keyOf(item)} paper={entry.data} showYear/> : <li key={keyOf(item)} className="saved-placeholder" aria-hidden="true"/>; })}</ul>
          : <div className={kind === "talk" ? "talk-grid" : "saved-people"}>
              {entries.map((item) => <SavedEntry key={keyOf(item)} entry={resolved.get(keyOf(item))}/>)}
            </div>}
      </section>;
    })}
    <UndoBar undo={undo} onUndo={() => { if (undo) restoreSaved(undo.item); setUndo(null); }}/>
  </div>;
}

function SavedEntry({ entry }: { entry: Resolved | undefined }) {
  if (!entry) return <div className="saved-placeholder" aria-hidden="true"/>;
  if (entry.kind === "missing" || entry.kind === "paper") return null;
  if (entry.kind === "talk") return <TalkCardView talk={entry.data.talk} speakers={entry.data.speakers} showYear/>;
  const person = entry.data;
  return <div className="saved-person">
    <ResearcherChip id={person.id} name={person.name} meta={person.affiliation || `${person.papers} CCN paper${person.papers === 1 ? "" : "s"}`}/>
    <SaveButton kind="researcher" id={person.id} title={person.name}/>
    {person.topics.length > 0 && <div className="chip-row">{person.topics.map((topic) => <Chip key={topic.label} label={topic.label} href={topic.href} color={topic.color} size="sm"/>)}</div>}
  </div>;
}

function UndoBar({ undo, onUndo }: { undo: { title: string } | null; onUndo: () => void }) {
  return <div className="undo-bar" role="status" aria-live="polite">
    {undo && <><span>Removed <strong>{undo.title}</strong></span><button type="button" onClick={onUndo}>Undo</button></>}
  </div>;
}
