// Pipeline discipline keys mapped to the three CCN disciplines (colors echo the home Venn).
const disciplines = [
  { key: "Cognitive science", label: "Cognitive", tone: "cognitive" },
  { key: "Artificial intelligence", label: "Computational", tone: "computational" },
  { key: "Neuroscience", label: "Neuroscience", tone: "neuroscience" },
];

export default function DisciplineBar({ mix }: { mix: Record<string, number> }) {
  const total = disciplines.reduce((sum, { key }) => sum + (mix[key] || 0), 0);
  if (!total) return null;
  const segments = disciplines.map((discipline) => ({ ...discipline, share: (mix[discipline.key] || 0) / total }));
  const summary = segments.map(({ label, share }) => `${label} ${Math.round(share * 100)}%`).join(", ");
  return <div className="discipline">
    <div className="discipline-bar" role="img" aria-label={`Discipline signal: ${summary}`}>
      {segments.filter(({ share }) => share > 0).map(({ tone, share }) => <span key={tone} className={`discipline-segment ${tone}`} style={{ flexGrow: share }}/>)}
    </div>
    <ul className="discipline-legend" aria-hidden="true">
      {segments.map(({ tone, label, share }) => <li key={tone}><i className={tone}/>{label}<b>{Math.round(share * 100)}%</b></li>)}
    </ul>
  </div>;
}
