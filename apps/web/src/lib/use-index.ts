"use client";

import { useEffect, useState } from "react";
import type { PaperEntry, PersonEntry, SearchIndex, TalkItem, TopicEntry } from "@/lib/search";
import { withBase } from "@/lib/site";

/** The published index files (app/data/*), each fetched at most once per visit. */
type Parts = { papers: PaperEntry[]; topics: TopicEntry[]; people: PersonEntry[]; talks: TalkItem[]; abstracts: Record<string, string> };
export type Part = keyof Parts;
const requests = new Map<Part, Promise<unknown>>();

function load<K extends Part>(part: K): Promise<Parts[K]> {
  let request = requests.get(part);
  if (!request) {
    request = fetch(withBase(`/data/${part}.json`)).then((response) => {
      if (!response.ok) throw new Error(`${part}.json: ${response.status}`);
      return response.json();
    });
    // A failed request may be retried on the next call.
    request.catch(() => requests.delete(part));
    requests.set(part, request);
  }
  return request as Promise<Parts[K]>;
}

/**
 * The search index with the given parts (papers and topics always), or null while it loads or
 * when not `enabled`. Returns the same object until the set of parts changes.
 */
export function useSearchIndex(parts: Part[], enabled = true) {
  const [index, setIndex] = useState<{ key: string; value: SearchIndex } | null>(null);
  const [failed, setFailed] = useState(false);
  const wanted = [...new Set<Part>(["papers", "topics", ...parts])].sort();
  const key = wanted.join(",");
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    Promise.all(wanted.map((part) => load(part).then((value) => [part, value] as const)))
      .then((entries) => { if (live) { setIndex({ key, value: Object.fromEntries(entries) as unknown as SearchIndex }); setFailed(false); } })
      .catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [key, enabled]); // wanted is derived from key
  return { index: enabled && index?.key === key ? index.value : null, failed };
}
