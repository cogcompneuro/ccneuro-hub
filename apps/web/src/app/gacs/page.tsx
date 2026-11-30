import GacCard from "@/app/components/GacCard";
import ParamTabs from "@/app/components/ParamTabs";
import { gacs, openDeadlines, upcomingMeeting } from "@/lib/data";

const dayMonth = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

const STEPS = [
  { title: "Propose", text: "Researchers who disagree on an open question form a team and propose a GAC." },
  { title: "Debate", text: "Accepted teams hold a workshop at CCN, where the community joins the argument." },
  { title: "Resolve", text: "The team writes a position paper on what evidence would settle the question." },
];

export default function Gacs() {
  const allYears = [...new Set(gacs.map((gac) => gac.year))].sort((a, b) => b - a);
  const call = openDeadlines("gac")[0];

  if (!gacs.length) return <div className="shell page-section gacs-page">
    <header className="page-intro"><h1>GACs</h1></header>
    <div className="empty-state"><h2>No GACs loaded</h2><p>Run <code>python -m pipeline.gacs</code> to collect GACs from the official CCN GAC site.</p></div>
  </div>;

  return <div className="shell page-section gacs-page">
    <div className="papers-head">
      <header className="page-intro">
        <h1>GACs</h1>
        <p>Generative Adversarial Collaborations</p>
      </header>
      {call && upcomingMeeting && <a className="deadline-card gac-call-card" href={upcomingMeeting.gacCallUrl} target="_blank" rel="noreferrer">
        <span className="deadline-card-head">Propose a GAC for {upcomingMeeting.name}<span aria-hidden="true"> ↗</span><span className="sr-only"> (call for proposals, new tab)</span></span>
        <strong>{dayMonth(call.date)}</strong>
        <small>Proposals due, end of day anywhere on Earth</small>
      </a>}
    </div>

    {/* What a GAC is, before the list: three steps every GAC goes through. */}
    <section className="glass-panel gac-explainer" aria-labelledby="gac-what">
      <h2 id="gac-what">What is a GAC?</h2>
      <ol>{STEPS.map((step, index) => <li key={step.title}>
        <span aria-hidden="true">{index + 1}</span><strong>{step.title}</strong><p>{step.text}</p>
      </li>)}</ol>
    </section>

    <ParamTabs param="year" path="/gacs" label="Year" className="segmented papers-years"
      tabs={[{ value: "", label: "All", count: gacs.length }, ...allYears.map((option) => ({ value: String(option), label: String(option), count: gacs.filter((gac) => gac.year === option).length }))]}
      sections={allYears.map((option) => {
        const items = gacs.filter((gac) => gac.year === option);
        return { value: String(option), node: <section className="gac-year" aria-labelledby={`gac-${option}`}>
          <div className="section-head"><h2 id={`gac-${option}`}>{option}</h2><span>{option <= 2021 ? "Online" : `At CCN ${option}`} · {items.length} {items.length === 1 ? "GAC" : "GACs"}</span></div>
          <ul className="gac-cards">{items.map((gac) => <li key={gac.id}><GacCard gac={gac}/></li>)}</ul>
        </section> };
      })}/>
    <p className="talks-note">From the official <a href="https://sites.google.com/ccneuro.org/gac2020/gacs-by-year" target="_blank" rel="noreferrer">CCN GAC site</a>.</p>
  </div>;
}
