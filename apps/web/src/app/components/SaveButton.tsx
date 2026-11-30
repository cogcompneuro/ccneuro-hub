"use client";

import { toggleSaved, useSaved, type SavedKind } from "@/lib/library";

const noun: Record<SavedKind, string> = { paper: "paper", talk: "talk", researcher: "person" };

export default function SaveButton({ kind = "paper", id, title }: { kind?: SavedKind; id: string; title: string }) {
  const saved = useSaved(kind, id);
  return <button className={`save-button${saved ? " saved" : ""}`} type="button" onClick={() => toggleSaved(kind, id)} aria-pressed={saved}
    aria-label={`${saved ? "Remove" : "Save"} ${title}${saved ? " from" : " to"} your library`} title={saved ? `Saved to your library` : `Save ${noun[kind]}`}>
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 3.5h11v17L12 17l-5.5 3.5z"/></svg><span>{saved ? "Saved" : "Save"}</span>
  </button>;
}
