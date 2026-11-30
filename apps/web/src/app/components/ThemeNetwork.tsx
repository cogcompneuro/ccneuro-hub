"use client";

import { useState } from "react";
import Link from "@/app/components/SiteLink";
import type { NetworkEdge, NetworkNode } from "@/lib/home";

function labelPosition({ x, y, r, labelAt }: NetworkNode): { x: number; y: number; textAnchor: "start" | "middle" | "end" } {
  if (labelAt === "right") return { x: x + r + 6, y: y + 4, textAnchor: "start" };
  if (labelAt === "left") return { x: x - r - 6, y: y + 4, textAnchor: "end" };
  return { x, y: labelAt === "above" ? y - r - 6 : y + r + 14, textAnchor: "middle" };
}

/**
 * The research themes as a network: circles sized by papers, lines where themes share papers.
 * Pointing at (or tabbing to) a theme lights its links and dims the rest; selecting it opens the theme.
 */
export default function ThemeNetwork({ nodes, edges, width, height, total }: {
  nodes: NetworkNode[]; edges: NetworkEdge[]; width: number; height: number; total: number;
}) {
  const [active, setActive] = useState<string | null>(null);
  const bySlug = new Map(nodes.map((node) => [node.slug, node]));
  const linked = (slug: string) => edges.filter((edge) => edge.a === slug || edge.b === slug);
  const neighbours = new Set(active ? linked(active).flatMap((edge) => [edge.a, edge.b]) : []);
  const strongest = Math.max(...edges.map((edge) => edge.strength));

  return <div className={`theme-network${active ? " has-active" : ""}`}>
    <svg viewBox={`0 0 ${width} ${height}`} role="group" aria-label="Research themes and how they connect">
      <g className="theme-network-edges" aria-hidden="true">
        {edges.map((edge, index) => {
          const [a, b] = [bySlug.get(edge.a)!, bySlug.get(edge.b)!];
          const lit = active && (edge.a === active || edge.b === active);
          // A slight bow, so links read as connections rather than a wireframe.
          const mx = (a.x + b.x) / 2 + (b.y - a.y) * 0.12, my = (a.y + b.y) / 2 - (b.x - a.x) * 0.12;
          return <path key={`${edge.a}-${edge.b}`} className={lit ? "is-lit" : undefined} d={`M${a.x},${a.y} Q${mx.toFixed(1)},${my.toFixed(1)} ${b.x},${b.y}`}
            pathLength={1} style={{ strokeWidth: 0.8 + 3.2 * (edge.strength / strongest), animationDelay: `${index * 35}ms` } as React.CSSProperties}/>;
        })}
      </g>
      {nodes.map((node) => {
        const state = !active ? "" : node.slug === active ? " is-active" : neighbours.has(node.slug) ? " is-near" : " is-far";
        return <Link key={node.slug} href={`/topics/${node.slug}`} className={`theme-node${state}${node.labelled ? " is-labelled" : ""}`}
          aria-label={`${node.label}: ${node.papers.toLocaleString()} papers`} style={{ "--node": node.color } as React.CSSProperties}
          onMouseEnter={() => setActive(node.slug)} onMouseLeave={() => setActive(null)} onFocus={() => setActive(node.slug)} onBlur={() => setActive(null)}>
          <title>{`${node.label} · ${node.papers.toLocaleString()} papers`}</title>
          <circle className="theme-node-halo" cx={node.x} cy={node.y} r={node.r + 7}/>
          <circle className="theme-node-disc" cx={node.x} cy={node.y} r={node.r}/>
          <circle className="theme-node-core" cx={node.x} cy={node.y} r={Math.max(2.5, node.r * 0.16)}/>
          <text {...labelPosition(node)}>{node.short}</text>
        </Link>;
      })}
    </svg>
  </div>;
}
