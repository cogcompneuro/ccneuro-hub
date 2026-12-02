import Link from "@/app/components/SiteLink";
import GlassTrack from "@/app/components/GlassTrack";
import TalkRow, { TalkCard } from "@/app/components/TalkRow";
import { talkItem } from "@/lib/search-index";
import { WatchLink } from "@/app/components/TalkCardView";
import { talks, type Talk } from "@/lib/data";

/** Contributed talks were given in sessions; each session is one block, in programme order. */
function sessionsOf(items: Talk[]) {
  const sessions: { name: string; talks: Talk[] }[] = [];
  for (const talk of items) {
    const name = talk.session || "Contributed talks";
    const last = sessions.at(-1);
    if (last?.name === name) last.talks.push(talk); else sessions.push({ name, talks: [talk] });
  }
  return sessions;
}

/** Grid span (of 12) for the card at `index`: rows of 4 or 3, the last row stretched to fill. */
function spanFor(index: number, count: number) {
  const perRow = count % 4 !== 1 || count % 3 === 1 ? (count === 3 || count === 5 || count === 6 || count === 9 ? 3 : 4) : 3;
  const remainder = count % perRow;
  return remainder && index >= count - remainder ? 12 / remainder : 12 / perRow;
}

/**
 * Talks read like each meeting's programme: pick a meeting, then see its keynotes and tutorials as
 * video cards and its contributed talks session by session, each talk tied to its paper.
 */
export const meetings = [...new Set(talks.map((talk) => talk.year))].sort((a, b) => b - a);

/** One meeting's talks; /talks shows the latest meeting and /talks/<year> each one. */
export function TalksMeeting({ year }: { year: number }) {
  const items = talks.filter((talk) => talk.year === year);
  const plenary = items.filter((talk) => talk.kind !== "contributed");
  const sessions = sessionsOf(items.filter((talk) => talk.kind === "contributed"));
  const contributedCount = sessions.reduce((sum, session) => sum + session.talks.length, 0);

  if (!talks.length) return <div className="shell page-section talks-page">
    <header className="page-intro"><h1>Talks</h1></header>
    <div className="empty-state"><h2>No talks loaded</h2><p>Run <code>python -m pipeline.talks</code> to collect talks from the official CCN meeting sites.</p></div>
  </div>;

  return <div className="shell page-section talks-page">
    <div className="page-head">
      <header className="page-intro"><h1>Talks</h1></header>
      <GlassTrack as="nav" className="segmented page-tabs" label="Meeting">
        {meetings.map((option) => <Link key={option} href={`/talks/${option}`} aria-current={option === year ? "page" : undefined}>
          {option}<small>{talks.filter((talk) => talk.year === option).length}</small>
        </Link>)}
      </GlassTrack>
    </div>

    {plenary.length > 0 && <section className="talks-section" aria-labelledby="plenary-heading">
      <div className="section-head"><h2 id="plenary-heading">Keynotes &amp; tutorials</h2><span>{plenary.length}</span></div>
      {/* Rows of 4 or 3 on a 12-column grid, whichever avoids a lone last card; the last row's cards widen to fill it. */}
      <ul className="talk-cards">{plenary.map((talk, index) => <li key={talk.id} className={spanFor(index, plenary.length) > spanFor(0, plenary.length) ? "is-wide" : undefined} style={{ "--span": spanFor(index, plenary.length) } as React.CSSProperties}><TalkCard item={talkItem(talk)}/></li>)}</ul>
    </section>}

    {sessions.length > 0 && <section className="talks-section" aria-labelledby="contributed-heading">
      <div className="section-head"><h2 id="contributed-heading">Contributed talks</h2><span>{contributedCount}</span></div>
      <div className="talk-sessions">{sessions.map((session) => {
        // A session recorded as one video gets one Watch button in its header instead of one per talk.
        const shared = session.talks.every((talk) => talk.recording_scope === "session" && talk.recording_url === session.talks[0].recording_url) ? session.talks[0] : null;
        const playlistOnly = session.talks.every((talk) => !talk.recording_url && talk.playlist_url) ? session.talks[0] : null;
        return <section key={session.name} className="talk-session" aria-label={session.name}>
          <header className="talk-session-head">
            <div><h3>{session.name}</h3><span>{session.talks.length} {session.talks.length === 1 ? "talk" : "talks"}</span></div>
            {(shared || playlistOnly) && <WatchLink talk={(shared || playlistOnly)!} label={shared ? "Watch session" : undefined}/>}
          </header>
          <ul>{session.talks.map((talk) => <TalkRow key={talk.id} item={talkItem(talk)} showWatch={!shared && !playlistOnly}/>)}</ul>
        </section>;
      })}</div>
    </section>}

    <p className="talks-note">Recordings as CCN published them. GAC workshops are on the <Link href="/gacs">GACs page</Link>.</p>
  </div>;
}
