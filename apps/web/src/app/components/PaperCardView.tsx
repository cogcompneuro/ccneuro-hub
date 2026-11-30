import Link from "@/app/components/SiteLink";
import Chip from "./Chip";
import Highlight from "./Highlight";
import SaveButton from "./SaveButton";

export type CardTheme = { label: string; color: string; href: string | null; inferred: boolean };
export type PaperSummary = {
  id: string; title: string; year: number; poster_number?: string | null;
  authors: string[]; authorCount: number; themes: CardTheme[]; snippet?: string | null; source?: string | null;
};

/** Paper card markup from a resolved summary; usable from client pages such as the library. */
export default function PaperCardView({ paper, terms = [], compact = false, headingLevel = 3, actions = !compact }: {
  paper: PaperSummary; terms?: string[]; compact?: boolean; headingLevel?: 2 | 3; actions?: boolean;
}) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const authors = paper.authors.join(", ");
  return <article className={`paper-card${compact ? " paper-card-compact" : ""}`}>
    <p className="card-kicker"><span>CCN {paper.year}</span>{paper.poster_number && <span>Poster {paper.poster_number}</span>}</p>
    <Heading className="paper-card-title"><Link className="card-link" href={`/papers/${paper.id}`}><Highlight text={paper.title} terms={terms}/></Link></Heading>
    {authors && <p className="paper-card-authors">{authors}{paper.authorCount > paper.authors.length && ` + ${paper.authorCount - paper.authors.length} more`}</p>}
    {!compact && paper.snippet && <p className="paper-card-snippet"><Highlight text={paper.snippet} terms={terms}/></p>}
    <div className="card-foot">
      <div className="chip-row">{paper.themes.slice(0, compact ? 2 : 3).map((tag) => <Chip key={tag.label} label={tag.label} href={tag.href} color={tag.color} size="sm" inferred={tag.inferred}/>)}</div>
      {actions && <div className="card-actions">
        {paper.source && <a href={paper.source} target="_blank" rel="noreferrer" aria-label={`Open source for ${paper.title} (new tab)`}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h8l4 4v16H6z"/><path d="M14 2v5h5M8.5 16.5h7M8.5 13h7"/></svg><span>Source</span></a>}
        <SaveButton id={paper.id} title={paper.title}/>
      </div>}
    </div>
  </article>;
}
