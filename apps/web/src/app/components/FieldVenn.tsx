import { FIELDS, fieldVenn } from "@/lib/home";

/**
 * The field as CCN's own three circles: minds (cognitive science), brains (neuroscience) and machines (AI).
 * It is painted the way the official logo is, each overlap in its own lighter colour (clipped circles), so
 * the centre is the palest. Each region shows how many papers draw on exactly those disciplines.
 */
const R = 105;
const CIRCLE: Record<string, { x: number; y: number; fill: string }> = {
  c: { x: 210, y: 130, fill: "#b2c6de" },
  a: { x: 310, y: 130, fill: "#efc6bf" },
  n: { x: 260, y: 217, fill: "#add8c0" },
};
/** The logo's overlap colours: minds and machines, minds and brains, machines and brains, and all three. */
const OVERLAP = { ca: "#f6e6ef", cn: "#ceeeef", na: "#f5eee0", cna: "#faf8f8" };
/** Where each region's count sits, inside that region only. */
const SPOT: Record<string, [number, number]> = {
  c: [163, 112], a: [357, 112], n: [260, 278],
  ca: [260, 86], cn: [204, 200], na: [316, 200], cna: [260, 163],
};
/** Field labels sit outside their circle: left, right and below. */
const LABEL: Record<string, { x: number; y: number; anchor: "end" | "start" | "middle" }> = {
  c: { x: 96, y: 124, anchor: "end" }, a: { x: 424, y: 124, anchor: "start" }, n: { x: 260, y: 344, anchor: "middle" },
};

const list = (names: string[]) => names.length < 3 ? names.join(" and ") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

export default function FieldVenn() {
  const describe = (key: string) => {
    const fields = FIELDS.filter((field) => key.includes(field.key)).map((field) => field.discipline.toLowerCase());
    const count = (fieldVenn.regions[key] ?? 0).toLocaleString();
    return key.length === 1 ? `${count} papers draw mainly on ${fields[0]}` : `${count} papers draw on ${list(fields)}`;
  };
  return <figure className="field-venn">
    <svg viewBox="-50 0 620 372" role="img" aria-labelledby="field-venn-title">
      <title id="field-venn-title">{`${fieldVenn.placed.toLocaleString()} CCN papers by the fields they draw on: ${Object.keys(SPOT).map(describe).join("; ")}.`}</title>
      <defs>
        <clipPath id="field-venn-c"><circle cx={CIRCLE.c.x} cy={CIRCLE.c.y} r={R}/></clipPath>
        <clipPath id="field-venn-a"><circle cx={CIRCLE.a.x} cy={CIRCLE.a.y} r={R}/></clipPath>
      </defs>
      <g className="field-venn-circles" aria-hidden="true">
        {FIELDS.map(({ key }) => <circle key={key} cx={CIRCLE[key].x} cy={CIRCLE[key].y} r={R} fill={CIRCLE[key].fill}/>)}
        <g clipPath="url(#field-venn-c)">
          <circle cx={CIRCLE.a.x} cy={CIRCLE.a.y} r={R} fill={OVERLAP.ca}/>
          <circle cx={CIRCLE.n.x} cy={CIRCLE.n.y} r={R} fill={OVERLAP.cn}/>
        </g>
        <g clipPath="url(#field-venn-a)"><circle cx={CIRCLE.n.x} cy={CIRCLE.n.y} r={R} fill={OVERLAP.na}/></g>
        <g clipPath="url(#field-venn-c)"><g clipPath="url(#field-venn-a)"><circle cx={CIRCLE.n.x} cy={CIRCLE.n.y} r={R} fill={OVERLAP.cna}/></g></g>
      </g>
      {FIELDS.map(({ key, name, discipline }) => <text key={key} className="field-venn-label" x={LABEL[key].x} y={LABEL[key].y} textAnchor={LABEL[key].anchor} aria-hidden="true">
        <tspan className="field-venn-name">{name}</tspan>
        <tspan className="field-venn-discipline" x={LABEL[key].x} dy="1.35em">{discipline === "Artificial intelligence" ? "AI" : discipline}</tspan>
      </text>)}
      {Object.entries(SPOT).map(([key, [x, y]]) => <text key={key} className={`field-venn-count${key === "cna" ? " is-centre" : ""}`} x={x} y={y} textAnchor="middle" dominantBaseline="central" aria-hidden="true">
        <title>{describe(key)}</title>
        {(fieldVenn.regions[key] ?? 0).toLocaleString()}
      </text>)}
    </svg>
  </figure>;
}
