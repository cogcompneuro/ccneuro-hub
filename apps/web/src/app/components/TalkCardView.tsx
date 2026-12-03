import Link from "@/app/components/SiteLink";
import type { Talk } from "@/lib/data";
import type { TalkSpeaker } from "@/lib/search";
import Highlight from "./Highlight";
import SaveButton from "./SaveButton";


export const kindLabel: Record<Talk["kind"], string> = {
  keynote: "Keynote", tutorial: "Tutorial", event: "Event", contributed: "Contributed talk", panel: "Panel", talk: "Talk", other: "Session",
};
/** What CCN called the talk's format that year ("Keynote & Fireside Chat", "Community Event"), else its kind. */
export const talkLabel = (talk: Pick<Talk, "kind" | "format">) => talk.format || kindLabel[talk.kind];
/** "ccn": the event's page on the meeting site, which shows the recording with the session's details. */
const hostLabel: Record<string, string> = { youtube: "YouTube", panopto: "Panopto", ccn: "the CCN site" };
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
export default function TalkCardView({ talk, speakers, terms = [], showYear = false, showFormat = true }: {
  talk: Talk; speakers: TalkSpeaker[]; terms?: string[]; showYear?: boolean;
  /** Off where the card already sits under its format's heading (a meeting's talks page). */
  showFormat?: boolean;
}) {
  // An untitled talk (CCN published only the speaker) is headed by its speaker instead.
  const names = speakers.map((speaker) => speaker.name).join(", ");
  const title = talk.title || names || `${talkLabel(talk)} lecture`;
  // The YouTube thumbnail, also for a recording linked through its CCN event page; the card still links that page.
  const video = (talk.video_url || talk.recording_url)?.match(YOUTUBE_ID)?.[1];
  // The meeting and format where the page doesn't already say them. The part of a session it was ("Perspective 1")
  // goes under the speakers, so titles in a row of cards start level.
  const meta = [showYear ? `CCN ${talk.year}` : null, showFormat ? talkLabel(talk) : null].filter(Boolean);
  // Without a YouTube thumbnail, a title card in CCN's dark grey: the format, and where the recording is (the
  // title and speakers are right below it).
  const media = video
    // eslint-disable-next-line @next/next/no-img-element -- CCN's own YouTube thumbnail, linked as published
    ? <img src={`https://i.ytimg.com/vi/${video}/hqdefault.jpg`} alt="" loading="lazy"/>
    : <span className="talk-thumb-title">
        <strong>{talkLabel(talk)}</strong>
        <small>{talk.recording_url ? `On ${hostLabel[talk.recording_host || ""] || "video"}` : talk.playlist_url ? `In the CCN ${talk.year} playlist` : "No recording published"}</small>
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
      {talk.session && <p className="talk-card-session">{talk.session}</p>}
      <div className="talk-card-actions">
        <WatchLink talk={talk}/>
        {talk.paper_id && <Link className="talk-paper" href={`/papers/${talk.paper_id}`}>Paper</Link>}
        <SaveButton kind="talk" id={talk.id} title={title}/>
      </div>
    </div>
  </article>;
}
