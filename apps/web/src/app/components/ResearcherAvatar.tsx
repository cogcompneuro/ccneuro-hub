/**
 * Placeholder portrait until real photos exist: the CCN Venn mark drawn as a person. The head is one
 * circle and the shoulders are two overlapping circles that blend where they meet, like the logo.
 * The colour order is picked from the name, so people look distinct but stable across visits.
 */
const PALETTES = [
  ["var(--venn-blue)", "var(--venn-red)", "var(--venn-green)"],
  ["var(--venn-red)", "var(--venn-green)", "var(--venn-blue)"],
  ["var(--venn-green)", "var(--venn-blue)", "var(--venn-red)"],
  ["var(--venn-blue)", "var(--venn-green)", "var(--venn-red)"],
  ["var(--venn-red)", "var(--venn-blue)", "var(--venn-green)"],
  ["var(--venn-green)", "var(--venn-red)", "var(--venn-blue)"],
];

export default function ResearcherAvatar({ name, large = false }: { name: string; large?: boolean }) {
  let hash = 0;
  for (const character of name) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  const [head, left, right] = PALETTES[hash % PALETTES.length];
  return <span className={`researcher-avatar avatar-${hash % 6}${large ? " avatar-large" : ""}`} role="img" aria-label={`Placeholder portrait for ${name}`}>
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <circle className="venn-part" cx="23" cy="64" r="20" fill={left}/>
      <circle className="venn-part" cx="41" cy="64" r="20" fill={right}/>
      <circle className="venn-part" cx="32" cy="27" r="12.5" fill={head}/>
    </svg>
  </span>;
}
