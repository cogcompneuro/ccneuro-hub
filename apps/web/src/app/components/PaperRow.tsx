import type { CSSProperties } from "react";
import Link from "@/app/components/SiteLink";
import type { PaperItem } from "@/lib/search";
import { withBase } from "@/lib/site";
import { shortTheme } from "@/lib/taxonomy";
import Highlight from "./Highlight";
import SaveButton from "./SaveButton";

/**
 * A paper as one row of a list: title, then the people (linked to their profiles), then a quiet
 * meta line (themes, poster, meeting). The abstract excerpt appears only for a search, where it
 * shows why the paper matched.
 */
export default function PaperRow({ paper, terms = [], showYear = false }: { paper: PaperItem; terms?: string[]; showYear?: boolean }) {
  const extra = paper.authorCount - paper.authors.length;
  return <li className="paper-row">
    <div>
      <h3 className="paper-row-title"><Link href={`/papers/${paper.id}`}><Highlight text={paper.title} terms={terms}/></Link></h3>
      {paper.authors.length > 0 && <p className="paper-row-authors">
        {paper.authors.map((author, index) => <span key={`${author.name}-${index}`}>{index > 0 && ", "}{author.id
          ? <Link href={`/researchers/${author.id}`}><Highlight text={author.name} terms={terms}/></Link>
          : <Highlight text={author.name} terms={terms}/>}</span>)}
        {extra > 0 && <span className="paper-row-more"> + {extra} more</span>}
      </p>}
      {terms.length > 0 && paper.snippet && <p className="paper-row-snippet"><Highlight text={paper.snippet} terms={terms}/></p>}
      <p className="paper-row-meta">
        {paper.proceedings && <span className="proceedings-tag">Proceedings</span>}
        {paper.spotlight && <span className="proceedings-tag is-spotlight">Spotlight</span>}
        {/* A plain link: a full load lets the talks page mark the talk (:target), which client navigation does not. */}
        {paper.talk && <a className="proceedings-tag is-talk" href={withBase(paper.talk)}>Talk<span className="sr-only">: see this paper’s contributed talk</span></a>}
        {paper.themes.slice(0, 2).map((theme) => <span key={theme.label} style={{ "--chip-color": theme.color } as CSSProperties}>
          <i className="chip-dot" aria-hidden="true"/>{theme.href ? <Link href={theme.href}>{shortTheme(theme.label)}</Link> : shortTheme(theme.label)}
        </span>)}
        {paper.poster && <span>Poster {paper.poster}</span>}
        {showYear && <span>CCN {paper.year}</span>}
        {paper.fullText && <a className="paper-row-fulltext" href={paper.fullText} target="_blank" rel="noreferrer">Full text<span aria-hidden="true"> ↗</span><span className="sr-only"> (OpenReview, new tab)</span></a>}
      </p>
    </div>
    <SaveButton id={paper.id} title={paper.title}/>
  </li>;
}
