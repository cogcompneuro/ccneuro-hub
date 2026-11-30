import { useSyncExternalStore } from "react";

/**
 * The reader's library: papers, talks and people they saved. It lives in this browser
 * (localStorage) until accounts exist; the versioned shape is what a signed-in account
 * will import, so nothing saved now is lost later.
 */
export type SavedKind = "paper" | "talk" | "researcher";
export type SavedItem = { kind: SavedKind; id: string; savedAt: string };

const KEY = "ccn-library";
const LEGACY_KEY = "ccn-saved-papers";
const EVENT = "ccn-library-change";
const KINDS: SavedKind[] = ["paper", "talk", "researcher"];
const EMPTY: SavedItem[] = [];
// useSyncExternalStore needs a stable snapshot, so reads are cached until the next write.
let cache: SavedItem[] | null = null;

const valid = (item: unknown): item is SavedItem => {
  const value = item as SavedItem;
  return Boolean(value) && KINDS.includes(value.kind) && typeof value.id === "string" && typeof value.savedAt === "string";
};

function read(): SavedItem[] {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) || "null");
    if (stored?.version === 1 && Array.isArray(stored.items)) return stored.items.filter(valid);
    // Papers saved before the library existed.
    const legacy: unknown = JSON.parse(localStorage.getItem(LEGACY_KEY) || "[]");
    if (Array.isArray(legacy)) return legacy.filter((id): id is string => typeof id === "string").map((id) => ({ kind: "paper", id, savedAt: "" }));
  } catch { /* storage blocked or corrupt: start empty */ }
  return [];
}

function snapshot() { return cache ??= read(); }

function write(items: SavedItem[]) {
  cache = items;
  try {
    localStorage.setItem(KEY, JSON.stringify({ version: 1, items }));
    localStorage.removeItem(LEGACY_KEY);
  } catch { /* still updates this tab */ }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(callback: () => void) {
  const onStorage = (event: StorageEvent) => { if (event.key === KEY || event.key === null) { cache = null; callback(); } };
  window.addEventListener(EVENT, callback);
  window.addEventListener("storage", onStorage);
  return () => { window.removeEventListener(EVENT, callback); window.removeEventListener("storage", onStorage); };
}

/** Saved items, newest first. Empty during server rendering and the first client render. */
export function useLibrary() { return useSyncExternalStore(subscribe, snapshot, () => EMPTY); }

export function useSaved(kind: SavedKind, id: string) { return useLibrary().some((item) => item.kind === kind && item.id === id); }

export function toggleSaved(kind: SavedKind, id: string) {
  const items = snapshot();
  const saved = items.some((item) => item.kind === kind && item.id === id);
  write(saved ? items.filter((item) => !(item.kind === kind && item.id === id)) : [{ kind, id, savedAt: new Date().toISOString() }, ...items]);
  return !saved;
}

/** Puts back an item removed by mistake, at its original position in time. */
export function restoreSaved(item: SavedItem) {
  const items = snapshot().filter((other) => !(other.kind === item.kind && other.id === item.id));
  write([...items, item].sort((a, b) => b.savedAt.localeCompare(a.savedAt)));
}
