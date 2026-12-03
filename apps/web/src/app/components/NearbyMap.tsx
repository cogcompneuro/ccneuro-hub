import Link from "@/app/components/SiteLink";
import type { Neighbourhood } from "@/lib/map-data";
import { spreadMarkers } from "@/lib/spread";

const WIDTH = 260, HEIGHT = 170, PAD = 12, MARKER = 9;

/**
 * A paper's or person's corner of the research map: it in the middle, its nearest dots numbered by closeness (filled
 * when they already share authors or have coauthored, a ring when they have not), and the other dots in that window
 * faint behind them. The numbered list underneath names each one in full. Drawn at build time; no script.
 *
 * Each dot keeps its true direction from the centre, but distance is compressed (square root of its share of the
 * farthest neighbour's), so one far neighbour does not squeeze the near ones together and their order is kept.
 */
export default function NearbyMap({ hood, items, linkedLabel, freshLabel, mapHref, mapLabel }: {
  hood: Neighbourhood;
  /** One per nearby dot, in the same order. */
  items: { href: string; title: string; meta?: string }[];
  linkedLabel: string; freshLabel: string; mapHref: string; mapLabel: string;
}) {
  const { center, nearby, around } = hood;
  const farthest = Math.max(1e-6, ...nearby.map(({ node }) => Math.hypot(node.x - center.x, node.y - center.y)));
  const radiusX = WIDTH / 2 - PAD - MARKER, radiusY = HEIGHT / 2 - PAD - MARKER;
  const place = (point: { x: number; y: number }) => {
    const dx = point.x - center.x, dy = point.y - center.y, distance = Math.hypot(dx, dy);
    const reach = distance < 1e-9 ? 0 : Math.sqrt(distance / farthest) / distance;
    return { x: WIDTH / 2 + dx * reach * radiusX, y: HEIGHT / 2 + dy * reach * radiusY };
  };
  const middle = place(center);
  const dots = nearby.map(({ node }) => place(node));
  const markers = spreadMarkers(dots, [middle], MARKER * 2 + 3, WIDTH, HEIGHT);
  const background = around.map(place).filter(({ x, y }) => x >= 0 && x <= WIDTH && y >= 0 && y <= HEIGHT);
  return <figure className="nearby-map">
    <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={`${mapLabel}: the ${nearby.length} nearest dots, numbered by closeness, as listed below`}>
      {background.map((dot, index) => <circle key={index} className="nearby-faint" cx={dot.x} cy={dot.y} r={2.5}/>)}
      {dots.map((dot, index) => <line key={index} className="nearby-line" x1={middle.x} y1={middle.y} x2={dot.x} y2={dot.y}/>)}
      {dots.map((dot, index) => Math.hypot(markers[index].x - dot.x, markers[index].y - dot.y) > MARKER - 2 &&
        <g key={index}><line className="nearby-leader" x1={dot.x} y1={dot.y} x2={markers[index].x} y2={markers[index].y}/><circle className="nearby-dot" cx={dot.x} cy={dot.y} r={2.5}/></g>)}
      <circle className="nearby-self-ring" cx={middle.x} cy={middle.y} r={9}/>
      <circle className="nearby-self" cx={middle.x} cy={middle.y} r={5}/>
      {markers.map((at, index) => <Link key={items[index].href} href={items[index].href} className={`nearby-marker${nearby[index].linked ? " is-linked" : ""}`} aria-label={`${index + 1}. ${items[index].title}`}>
        <circle cx={at.x} cy={at.y} r={MARKER}/><text x={at.x} y={at.y} dy=".35em">{index + 1}</text>
      </Link>)}
    </svg>
    <ol className="nearby-list">{items.map((item, index) => <li key={item.href}>
      <b className={`nearby-rank${nearby[index].linked ? " is-linked" : ""}`} aria-hidden="true">{index + 1}</b>
      <span><Link href={item.href}>{item.title}</Link>
        <small>{[item.meta, nearby[index].linked ? linkedLabel : ""].filter(Boolean).join(" · ")}</small></span>
    </li>)}</ol>
    <figcaption>
      <span><i className="nearby-rank is-linked" aria-hidden="true"/>{linkedLabel}</span>
      <span><i className="nearby-rank" aria-hidden="true"/>{freshLabel}</span>
      <Link href={mapHref}>{mapLabel} →</Link>
    </figcaption>
  </figure>;
}
