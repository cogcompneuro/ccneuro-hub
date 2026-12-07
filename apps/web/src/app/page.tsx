import Link from "@/app/components/SiteLink";
import { openDeadlines, papers, pastMeetings, pastMeetingsArchiveUrl, researchers, upcomingMeeting, years } from "@/lib/data";
import { FEATURED_SHOWN, featuredPapers, featuredPeople, homeYear, peopleSpan, recentTalks, risingSpan, risingTopics, searchHints, shortTheme } from "@/lib/home";
import CityIcon from "./components/CityIcon";
import FieldVenn from "./components/FieldVenn";
import HeroDots from "./components/HeroDots";
import HomeSearch from "./components/HomeSearch";
import LibraryNote from "./components/LibraryNote";
import PaperCarousel from "./components/PaperCarousel";
import ResearcherAvatar from "./components/ResearcherAvatar";
import Sparkline from "./components/Sparkline";

const monthDay = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", timeZone: "UTC" });
const shortDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const date = (iso: string) => new Date(`${iso}T12:00:00Z`);

/** "July 26–29", or "July 30 – August 2" when the meeting crosses a month. */
function meetingDays(start: string, end: string) {
  const [from, to] = [monthDay.format(date(start)), monthDay.format(date(end))];
  return start.slice(0, 7) === end.slice(0, 7) ? `${from}–${to.split(" ")[1]}` : `${from} – ${to}`;
}

function authorLine(names: string[]) {
  return names.length > 3 ? `${names.slice(0, 3).join(", ")} et al.` : names.join(", ");
}

const chip = (color: string) => ({ "--chip-color": color }) as React.CSSProperties;

export default function Home() {
  // Every open deadline of the next meeting, papers and GACs together, soonest first.
  const deadlines = [...openDeadlines("paper"), ...openDeadlines("gac")].sort((a, b) => a.date.localeCompare(b.date));
  return <>
    <section className="home-hero shell">
      {/* One compact centred column: the promise and the search, over ccneuro.org's dotted net. */}
      <HeroDots/>
      <h1 className="home-headline">Where minds, brains and machines meet.</h1>
      <p className="home-lede">Search {papers.length.toLocaleString()} papers and {researchers.length.toLocaleString()} researchers from<br/><strong><a href="https://ccneuro.org" target="_blank" rel="noreferrer">Cognitive Computational Neuroscience (CCN)<span className="sr-only"> (new tab)</span></a>, {years[0]}–{years.at(-1)}.</strong></p>
      <HomeSearch hints={searchHints}/>
      <LibraryNote/>
    </section>

    <section className="home-section home-reveal shell" aria-labelledby="research-heading">
      <header className="home-section-head">
        <h2 id="research-heading">Explore research</h2>
        <Link href="/topics">All topics<span aria-hidden="true"> →</span></Link>
      </header>
      <div className="home-research">
        <div className="home-research-papers">
          <PaperCarousel kicker={`From CCN ${homeYear}`} shown={FEATURED_SHOWN} papers={featuredPapers.map(({ paper, theme }) => ({
            id: paper.id, title: paper.title, authors: authorLine(paper.authors.map((author) => author.name)),
            theme: { slug: theme.slug, label: shortTheme(theme.label), color: theme.color },
          }))}/>
          <Link className="home-more" href={`/papers?year=${homeYear}`}>All CCN {homeYear} papers<span aria-hidden="true"> →</span></Link>
        </div>
        <aside className="home-aside">
          <section className="home-field" aria-labelledby="field-heading">
            <h3 className="home-kicker" id="field-heading">Papers by field</h3>
            <FieldVenn/>
          </section>
          <section className="home-rising" aria-labelledby="rising-heading">
          <h3 className="home-kicker" id="rising-heading">Rising in {risingSpan}</h3>
          <ul>{risingTopics.map(({ topic, recentCount, trend }) => <li key={topic.slug}>
            <div>
              <Link href={`/topics/${topic.slug}`}>{topic.label}</Link>
              <small>{recentCount} papers in {risingSpan}</small>
            </div>
            <Sparkline values={trend} color={topic.color} label={`${topic.label}, share of papers per meeting`} width={96} height={30}/>
          </li>)}</ul>
          <Link className="home-more" href="/trends">Field trends<span aria-hidden="true"> →</span></Link>
          </section>
        </aside>
      </div>
    </section>

    <section className="home-section home-community home-reveal shell" aria-labelledby="community-heading">
      <header className="home-section-head"><h2 id="community-heading">Meeting &amp; talks</h2></header>
      <div className="home-community-grid">
        <div>
          <h3 className="home-kicker">Recent keynotes</h3>
          <ul className="home-list">{recentTalks.map(({ talk, speakers }) => <li key={talk.id}>
            {/* As on the talks page: the title opens CCN's page for the talk, Watch opens the recording. */}
            <a href={talk.page_url || talk.recording_url!} target="_blank" rel="noreferrer">{talk.title}<span className="sr-only"> (CCN page, new tab)</span></a>
            <small>{speakers.map((speaker, index) => <span key={`${speaker.name}-${index}`}>{index > 0 && ", "}{speaker.id ? <Link href={`/researchers/${speaker.id}`}>{speaker.name}</Link> : speaker.name}</span>)} · CCN {talk.year} · <a href={talk.recording_url!} target="_blank" rel="noreferrer">Watch<span className="sr-only"> {talk.title} (new tab)</span></a></small>
          </li>)}</ul>
          <Link className="home-more" href="/talks">All talks<span aria-hidden="true"> →</span></Link>
        </div>
        {upcomingMeeting && <a className="home-meeting" href={upcomingMeeting.url} target="_blank" rel="noreferrer">
          <span className="home-kicker">Next meeting</span>
          <strong>{upcomingMeeting.name}</strong>
          <span>{upcomingMeeting.place} · {meetingDays(upcomingMeeting.start, upcomingMeeting.end)}</span>
          {deadlines.length > 0 && <ol className="home-meeting-deadlines" aria-label="Deadlines, end of day anywhere on Earth">{deadlines.map((item) => <li key={`${item.date}-${item.label}`}>
            <time dateTime={item.date}>{shortDate.format(date(item.date))}</time><span>{item.label}</span>
          </li>)}</ol>}
          <span className="home-meeting-link">ccneuro.org<span aria-hidden="true"> ↗</span><span className="sr-only"> (new tab)</span></span>
        </a>}
      </div>
    </section>

    <section className="home-section home-reveal shell" aria-labelledby="people-heading">
      <header className="home-section-head">
        <h2 id="people-heading">Discover researchers</h2>
        <Link href="/map?view=people">Open the research map<span aria-hidden="true"> →</span></Link>
      </header>
      <p className="home-section-note">Most papers in each leading theme, CCN {peopleSpan}.</p>
      <ul className="home-people">{featuredPeople.map(({ researcher, theme, count }) => <li key={researcher.id}>
        <ResearcherAvatar name={researcher.name}/>
        <div>
          <Link href={`/researchers/${researcher.id}`}>{researcher.name}</Link>
          {researcher.affiliations[0] && <small>{researcher.affiliations[0].affiliation}</small>}
          <p><i className="chip-dot" style={chip(theme.color)} aria-hidden="true"/>{count} in {shortTheme(theme.label)}</p>
        </div>
      </li>)}</ul>
      <Link className="home-more" href="/researchers">All {researchers.length.toLocaleString()} researchers<span aria-hidden="true"> →</span></Link>
    </section>

    {/* Every past meeting's own site, newest first, each with a landmark of its city. */}
    <section className="home-section home-past home-reveal shell" aria-labelledby="past-heading">
      <header className="home-section-head">
        <h2 id="past-heading">Past meetings</h2>
        <a href={pastMeetingsArchiveUrl} target="_blank" rel="noreferrer">All past CCN sites<span aria-hidden="true"> ↗</span><span className="sr-only"> (ccneuro.org, new tab)</span></a>
      </header>
      <ul className="home-past-list">{pastMeetings.map((meeting) => <li key={meeting.year}>
        <a href={meeting.url} target="_blank" rel="noreferrer" title={`CCN ${meeting.year}: ${meeting.city === "Online" ? "" : `${meeting.city}, `}${meeting.detail}`}>
          <CityIcon icon={meeting.icon}/>
          <strong>CCN {meeting.year}</strong><small>{meeting.city}</small>
          <span className="sr-only">, {meeting.detail} (meeting website, new tab)</span>
        </a>
      </li>)}</ul>
    </section>
  </>;
}
