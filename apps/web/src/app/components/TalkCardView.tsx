import Link from "@/app/components/SiteLink";
import type { Talk } from "@/lib/data";
import type { TalkSpeaker } from "@/lib/search";
import Highlight from "./Highlight";
import SaveButton from "./SaveButton";


export const kindLabel: Record<Talk["kind"], string> = {
  keynote: "Keynote", tutorial: "Tutorial", contributed: "Contributed talk", panel: "Panel", talk: "Talk", other: "Session",
};
const hostLabel: Record<string, string> = { youtube: "YouTube", panopto: "Panopto" };
const YOUTUBE_ID = /(?:[?&]v=|youtu\.be\/|embed\/)([\w-]{11})/;

function PlayIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg>;
}

/** "Watch" for a recording CCN published; for a meeting that only published a playlist, the playlist. */
export function WatchLink({ talk, label = "Watch" }: { talk: Pick<Talk, "recording_url" | "recording_host" | "playlist_url" | "year">; label?: string }) {
  if (talk.recording_url) {
    return <a className="talk-watch" href={talk.recording_url} target="_blank" rel="noreferrer">
      <PlayIcon/>{label}<span className="sr-only"> on {hostLabel[talk.recording_host || ""] || "the recording site"} (new tab)</span>
    </a>;
  }
  if (talk.playlist_url) {
    return <a className="talk-playlist" href={talk.playlist_url} target="_blank" rel="noreferrer">CCN {talk.year} playlist<span aria-hidden="true"> ↗</span><span className="sr-only"> (YouTube, new tab)</span></a>;
  }
  return <span className="talk-none">No recording</span>;
}

/**
 * A keynote or tutorial as a video card: the recording's thumbnail on top (or a quiet tile when CCN
 * published none), then title, speakers and actions. Speakers arrive already linked to profiles, so
 * client pages (Saved) can use it too.
 */
export default function TalkCardView({ talk, speakers, terms = [], showYear = false }: {
  talk: Talk; speakers: TalkSpeaker[]; terms?: string[]; showYear?: boolean;
}) {
  // An untitled talk (CCN published only the speaker) is headed by its speaker instead.
  const names = speakers.map((speaker) => speaker.name).join(", ");
  const title = talk.title || names || `${kindLabel[talk.kind]} lecture`;
  const video = talk.recording_url?.match(YOUTUBE_ID)?.[1];
  // Keynotes are the usual case; other kinds, and the meeting where it isn't obvious, are labelled.
  const meta = [showYear ? `CCN ${talk.year}` : null, talk.kind === "keynote" && !showYear && talk.title ? null : kindLabel[talk.kind]].filter(Boolean);
  // Without a YouTube thumbnail, a title card in CCN's dark grey: the speaker, and where the recording is.
  const media = video
    // eslint-disable-next-line @next/next/no-img-element -- CCN's own YouTube thumbnail, linked as published
    ? <img src={`https://i.ytimg.com/vi/${video}/hqdefault.jpg`} alt="" loading="lazy"/>
    : <span className="talk-thumb-title">
        <strong>{speakers.map((speaker) => speaker.name).join(", ") || kindLabel[talk.kind]}</strong>
        <small>{talk.recording_url ? `${kindLabel[talk.kind]} · on ${hostLabel[talk.recording_host || ""] || "video"}` : talk.playlist_url ? `In the CCN ${talk.year} playlist` : "No recording published"}</small>
      </span>;
  const href = talk.recording_url || talk.playlist_url;
  return <article className="talk-card">
    {href
      ? <a className={`talk-thumb${video ? "" : " is-title"}`} href={href} target="_blank" rel="noreferrer" tabIndex={-1} aria-hidden="true">{media}{talk.recording_url && <i><PlayIcon/></i>}</a>
      : <span className="talk-thumb is-title is-empty" aria-hidden="true">{media}</span>}
    <div className="talk-card-body">
      {meta.length > 0 && <p className="talk-card-meta">{meta.join(" · ")}</p>}
      <h3 className={talk.title ? undefined : "is-untitled"}>{talk.page_url
        ? <a href={talk.page_url} target="_blank" rel="noreferrer"><Highlight text={title} terms={terms}/></a>
        : <Highlight text={title} terms={terms}/>}</h3>
      {talk.title && speakers.length > 0 && <p className="talk-card-speakers">{speakers.map((speaker, index) =>
        <span key={`${speaker.name}-${index}`}>{index > 0 && ", "}{speaker.id ? <Link href={`/researchers/${speaker.id}`}><Highlight text={speaker.name} terms={terms}/></Link> : <Highlight text={speaker.name} terms={terms}/>}</span>)}</p>}
      <div className="talk-card-actions">
        <WatchLink talk={talk}/>
        {talk.paper_id && <Link className="talk-paper" href={`/papers/${talk.paper_id}`}>Paper</Link>}
        <SaveButton kind="talk" id={talk.id} title={title}/>
      </div>
    </div>
  </article>;
}
