import Link from "@/app/components/SiteLink";
import type { TalkItem } from "@/lib/search";
import Highlight from "./Highlight";
import SaveButton from "./SaveButton";
import TalkCardView, { talkLabel, WatchLink } from "./TalkCardView";

/** A keynote or tutorial as a video card, with speakers linked to their profiles. */
export function TalkCard({ item, terms = [], showYear = false, showFormat = true }: { item: TalkItem; terms?: string[]; showYear?: boolean; showFormat?: boolean }) {
  return <TalkCardView talk={item.talk} speakers={item.speakers} terms={terms} showYear={showYear} showFormat={showFormat}/>;
}

/**
 * A talk as one row of a list, in the same shape as a paper row: title, speakers, a quiet meta line,
 * and actions on the right. Contributed talks link to the paper they present.
 */
export default function TalkRow({ item, terms = [], showYear = false, showSession = false, showWatch = true }: {
  item: TalkItem; terms?: string[]; showYear?: boolean; showSession?: boolean; showWatch?: boolean;
}) {
  const { talk, speakers, paper } = item;
  const title = talk.title || `${talkLabel(talk)} lecture`;
  const meta = [talk.kind === "contributed" ? null : talkLabel(talk), showSession ? talk.session : null, showYear ? `CCN ${talk.year}` : null].filter(Boolean);
  return <li className="talk-row" id={`talk-${talk.id}`}>
    <div className="talk-row-text">
      {(meta.length > 0 || paper?.proceedings) && <p className="talk-row-meta">
        {paper?.proceedings && <span className="proceedings-tag">Proceedings</span>}{meta.join(" · ")}</p>}
      <h3>{paper
        ? <Link href={`/papers/${paper.id}`}><Highlight text={title} terms={terms}/></Link>
        : talk.page_url ? <a href={talk.page_url} target="_blank" rel="noreferrer"><Highlight text={title} terms={terms}/></a> : <Highlight text={title} terms={terms}/>}</h3>
      {speakers.length > 0 && <p className="talk-row-speakers">{speakers.map((speaker, index) => <span key={`${speaker.name}-${index}`}>
        {index > 0 && ", "}{speaker.id ? <Link href={`/researchers/${speaker.id}`}><Highlight text={speaker.name} terms={terms}/></Link> : <Highlight text={speaker.name} terms={terms}/>}
      </span>)}</p>}
    </div>
    <div className="talk-row-actions">
      {showWatch && <WatchLink talk={talk} label={talk.recording_scope === "session" ? "Session" : "Watch"}/>}
      {paper && <Link className="talk-paper" href={`/papers/${paper.id}`}>Paper</Link>}
      <SaveButton kind="talk" id={talk.id} title={title}/>
    </div>
  </li>;
}
