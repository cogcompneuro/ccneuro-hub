import Link from "@/app/components/SiteLink";
import { openDeadlines, papers, researchers, upcomingMeeting, years } from "@/lib/data";
import { featuredPapers, featuredPeople, homeYear, NETWORK_SIZE, peopleSpan, recentTalks, risingSpan, risingTopics, searchHints, shortTheme, suggestedTopics, themeNetwork } from "@/lib/home";
import BrandName from "./components/BrandName";
import HeroDots from "./components/HeroDots";
import HomeSearch from "./components/HomeSearch";
import LibraryNote from "./components/LibraryNote";
import PaperCarousel from "./components/PaperCarousel";
import ResearcherAvatar from "./components/ResearcherAvatar";
import Sparkline from "./components/Sparkline";
import ThemeNetwork from "./components/ThemeNetwork";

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
  const nextDeadline = [...openDeadlines("paper"), ...openDeadlines("gac")].sort((a, b) => a.date.localeCompare(b.date))[0];
  return <>
    <section className="home-hero shell">
      <HeroDots/>
      <div className="home-top-copy">
        <div className="home-masthead">
          <p className="home-brand"><BrandName/></p>
          <p className="home-conference">Cognitive Computational Neuroscience</p>
        </div>
        <h1 className="home-headline">Where minds, brains and machines meet. <span>Search its papers and people.</span></h1>
        <p className="home-lede">{papers.length.toLocaleString()} papers and {researchers.length.toLocaleString()} researchers from CCN, {years[0]}–{years.at(-1)}.</p>
        <HomeSearch hints={searchHints}/>
        <div className="home-suggested">
          <span>Popular</span>
          {suggestedTopics.map((topic) => <Link key={topic.slug} href={`/topics/${topic.slug}`}>{topic.label}</Link>)}
        </div>
        <LibraryNote/>
      </div>
      <figure className="home-network">
        <ThemeNetwork nodes={themeNetwork.nodes} edges={themeNetwork.edges} width={NETWORK_SIZE.width} height={NETWORK_SIZE.height} total={papers.length}/>
      </figure>
    </section>

    <section className="home-section home-reveal shell" aria-labelledby="research-heading">
      <header className="home-section-head">
        <h2 id="research-heading">Explore research</h2>
        <Link href="/topics">All topics<span aria-hidden="true"> →</span></Link>
      </header>
      <div className="home-research">
        <div className="home-research-papers">
          <PaperCarousel kicker={`From CCN ${homeYear}`} papers={featuredPapers.map(({ paper, theme }) => ({
            id: paper.id, title: paper.title, authors: authorLine(paper.authors.map((author) => author.name)),
            theme: { slug: theme.slug, label: shortTheme(theme.label), color: theme.color },
          }))}/>
          <Link className="home-more" href={`/papers?year=${homeYear}`}>All CCN {homeYear} papers<span aria-hidden="true"> →</span></Link>
        </div>
        <aside className="home-rising" aria-labelledby="rising-heading">
          <h3 className="home-kicker" id="rising-heading">Rising in {risingSpan}</h3>
          <ul>{risingTopics.map(({ topic, recentCount, trend }) => <li key={topic.slug}>
            <div>
              <Link href={`/topics/${topic.slug}`}>{topic.label}</Link>
              <small>{recentCount} papers in {risingSpan}</small>
            </div>
            <Sparkline values={trend} color={topic.color} label={`${topic.label}, share of papers per meeting`} width={96} height={30}/>
          </li>)}</ul>
          <Link className="home-more" href="/trends">Field trends<span aria-hidden="true"> →</span></Link>
        </aside>
      </div>
    </section>

    <section className="home-section home-reveal shell" aria-labelledby="people-heading">
      <header className="home-section-head">
        <h2 id="people-heading">Discover researchers</h2>
        <Link href="/map">Open the research map<span aria-hidden="true"> →</span></Link>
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

    <section className="home-section home-community home-reveal shell" aria-labelledby="community-heading">
      <header className="home-section-head"><h2 id="community-heading">Community &amp; opportunities</h2></header>
      <div className="home-community-grid">
        {upcomingMeeting && <a className="home-meeting" href={upcomingMeeting.url} target="_blank" rel="noreferrer">
          <span className="home-kicker">Next meeting</span>
          <strong>{upcomingMeeting.name}</strong>
          <span>{upcomingMeeting.place} · {meetingDays(upcomingMeeting.start, upcomingMeeting.end)}</span>
          {nextDeadline && <small>Next deadline: {nextDeadline.label}, {shortDate.format(date(nextDeadline.date))}</small>}
          <span className="home-meeting-link">ccneuro.org<span aria-hidden="true"> ↗</span><span className="sr-only"> (new tab)</span></span>
        </a>}
        <div>
          <h3 className="home-kicker">Recent keynotes</h3>
          <ul className="home-list">{recentTalks.map(({ talk, speakers }) => <li key={talk.id}>
            <a href={talk.recording_url!} target="_blank" rel="noreferrer">{talk.title}<span className="sr-only"> (recording, new tab)</span></a>
            <small>{speakers.map((speaker, index) => <span key={`${speaker.name}-${index}`}>{index > 0 && ", "}{speaker.id ? <Link href={`/researchers/${speaker.id}`}>{speaker.name}</Link> : speaker.name}</span>)} · CCN {talk.year}</small>
          </li>)}</ul>
          <Link className="home-more" href="/talks">All talks<span aria-hidden="true"> →</span></Link>
        </div>
        <div>
          <h3 className="home-kicker">Opportunities</h3>
          <ul className="home-list home-links">
            <li><Link href="/careers#find">Find people by research interest</Link></li>
            <li><Link href="/resources?kind=apply">Grad school application guides</Link></li>
            <li><Link href="/resources?kind=learn">Courses and books</Link></li>
            <li><Link href="/gacs">Generative Adversarial Collaborations</Link></li>
          </ul>
        </div>
      </div>
    </section>
  </>;
}
