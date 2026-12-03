"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { withBase } from "@/lib/site";
import ResearchMap, { type MapKind, type MapNodeData, type MapTheme } from "./ResearchMap";

type MapData = { nodes: MapNodeData[]; intro: string } | null;
const requests = new Map<MapKind, Promise<MapData>>();
const load = (kind: MapKind) => {
  let request = requests.get(kind);
  if (!request) {
    request = fetch(withBase(`/data/map-${kind}.json`)).then((response) => { if (!response.ok) throw new Error(String(response.status)); return response.json(); });
    request.catch(() => requests.delete(kind));
    requests.set(kind, request);
  }
  return request;
};

function Placeholder({ message }: { message: string }) {
  return <div className="shell page-section map-page">
    <div className="page-head"><header className="page-intro"><h1>Research map</h1><p>{message}</p></header></div>
  </div>;
}

function Live({ themes }: { themes: MapTheme[] }) {
  const params = useSearchParams();
  // The paper map is the default; ?view=people opens the researcher map.
  const kind: MapKind = params.get("view") === "people" ? "people" : "papers";
  const [state, setState] = useState<{ kind: MapKind; data: MapData } | "failed" | null>(null);
  useEffect(() => {
    let live = true;
    load(kind).then((data) => { if (live) setState({ kind, data }); }).catch(() => { if (live) setState("failed"); });
    return () => { live = false; };
  }, [kind]);
  if (state === "failed") return <Placeholder message="The map could not be loaded. Check your connection and reload."/>;
  if (!state || state.kind !== kind) return <Placeholder message="Loading the map…"/>;
  if (!state.data) return <Placeholder message="No map data has been built yet."/>;
  // The URL picks the starting view; the map keeps it up to date as people explore.
  const { nodes, intro } = state.data;
  const focus = params.get("focus"), theme = params.get("theme"), year = params.get("year"), author = params.get("author");
  return <div className="shell page-section map-page">
    <ResearchMap key={kind} kind={kind} nodes={nodes} themes={themes} intro={intro}
      initialFocus={focus && nodes.some((node) => node.id === focus) ? focus : null}
      initialTheme={theme && themes.some((item) => item.slug === theme) ? theme : null}
      initialYear={year && nodes.some((node) => node.years.includes(Number(year))) ? Number(year) : null}
      initialAuthor={kind === "papers" && author ? author : null}/>
  </div>;
}

/** The research map: its data is fetched in the browser, since each map is too large to put in the page. */
export default function MapLoader({ themes }: { themes: MapTheme[] }) {
  return <Suspense fallback={<Placeholder message="Loading the map…"/>}><Live themes={themes}/></Suspense>;
}
