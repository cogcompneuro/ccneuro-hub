import Link from "@/app/components/SiteLink";
import GlassTrack from "@/app/components/GlassTrack";
import TalkRow, { TalkCard } from "@/app/components/TalkRow";
import { talkItem } from "@/lib/search-index";
import { talkLabel, WatchLink } from "@/app/components/TalkCardView";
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

/**
 * Keynotes, then each other format as CCN named it that year (K&Ts, community events, a fireside chat or a debate),
 * each its own section, in the order the pipeline lists them (keynotes, tutorials and K&Ts, other events).
 */
function formatsOf(items: Talk[]) {
  const formats: { name: string; talks: Talk[] }[] = [];
  for (const talk of items) {
    const name = talkLabel(talk);
    const found = formats.find((format) => format.name === name);
    if (found) found.talks.push(talk); else formats.push({ name, talks: [talk] });
  }
  return formats;
}

/** Section headings: CCN's format names, in the plural where the name is a single kind of talk. */
const PLURAL: Record<string, string> = {
  Keynote: "Keynotes", Tutorial: "Tutorials", "Tutorial Keynote": "Tutorial Keynotes", "K&T Keynote": "K&T Keynotes",
  "K&T Tutorial": "K&T Tutorials", "Community Event": "Community Events", "Keynote & Tutorial": "Keynotes & Tutorials", Panel: "Panels",
};

/**
 * The CCN YouTube channel's playlist for meetings whose site does not link one (2022-2024 link theirs, and the
 * pipeline records it on each talk). Linked as the place to find recordings CCN published but did not link per talk.
 */
const CHANNEL_PLAYLISTS: Record<number, string> = {
  2018: "https://www.youtube.com/playlist?list=PLNWftEg2R4s6WdpnZDzCCRn7XaGcEPFv0",
};
const CCN_CHANNEL = "https://www.youtube.com/channel/UCZwtjjrWElSq1uvuygVRj6Q";

/** Grid span (of 12) for the card at `index`: rows of 4 or 3, the last row stretched to fill. */
function spanFor(index: number, count: number) {
  const perRow = count % 4 !== 1 || count % 3 === 1 ? (count === 3 || count === 5 || count === 6 || count === 9 ? 3 : 4) : 3;
  const remainder = count % perRow;
  return remainder && index >= count - remainder ? 12 / remainder : 12 / perRow;
}

/**
 * Talks read like each meeting's programme: pick a meeting, then see its keynotes and every other format as
 * video cards, a section each, and its contributed talks session by session, each talk tied to its paper.
 */
export const meetings = [...new Set(talks.map((talk) => talk.year))].sort((a, b) => b - a);

/** One meeting's talks; /talks shows the latest meeting and /talks/<year> each one. */
export function TalksMeeting({ year }: { year: number }) {
  const items = talks.filter((talk) => talk.year === year);
  const formats = formatsOf(items.filter((talk) => talk.kind !== "contributed"));
  const playlist = CHANNEL_PLAYLISTS[year] || items.find((talk) => talk.playlist_url)?.playlist_url;
  const sessions = sessionsOf(items.filter((talk) => talk.kind === "contributed"));
  const contributedCount = sessions.reduce((sum, session) => sum + session.talks.length, 0);

  if (!talks.length) return <div className="shell page-section talks-page">
    <header className="page-intro"><h1>Talks &amp; Events</h1></header>
    <div className="empty-state"><h2>No talks loaded</h2><p>Run <code>python -m pipeline.talks</code> to collect talks from the official CCN meeting sites.</p></div>
  </div>;

  return <div className="shell page-section talks-page">
    <div className="page-head">
      <header className="page-intro"><h1>Talks &amp; Events</h1>
        <p>All talks and events from CCN {year}.{" "}
          <a href={playlist || CCN_CHANNEL} target="_blank" rel="noreferrer">{playlist ? "Recordings on YouTube" : "CCN on YouTube"}<span aria-hidden="true"> ↗</span><span className="sr-only"> (new tab)</span></a></p>
      </header>
      <GlassTrack as="nav" className="segmented page-tabs" label="Meeting">
        {meetings.map((option) => <Link key={option} href={`/talks/${option}`} aria-current={option === year ? "page" : undefined}>
          {option}<small>{talks.filter((talk) => talk.year === option).length}</small>
        </Link>)}
      </GlassTrack>
    </div>

    {formats.map(({ name, talks: group }, order) => <section key={name} className="talks-section" aria-labelledby={`format-${order}`}>
      {/* In the plural for several talks, or for one session that is itself several (2026's "K&T Keynotes"). */}
      <div className="section-head"><h2 id={`format-${order}`}>{(group.length > 1 || group[0].title === PLURAL[name]) && PLURAL[name] || name}</h2><span>{group.length}</span></div>
      {/* Rows of 4 or 3 on a 12-column grid, whichever avoids a lone last card; the last row's cards widen to fill it, and
          a card wider than a third (one or two in a row) lies on its side so its thumbnail stays card-sized. */}
      <ul className="talk-cards">{group.map((talk, index) => <li key={talk.id} id={`talk-${talk.id}`} className={group.length <= 2 || spanFor(index, group.length) > spanFor(0, group.length) ? "is-wide" : undefined} style={{ "--span": spanFor(index, group.length) } as React.CSSProperties}><TalkCard item={talkItem(talk)} showFormat={false}/></li>)}</ul>
    </section>)}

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
