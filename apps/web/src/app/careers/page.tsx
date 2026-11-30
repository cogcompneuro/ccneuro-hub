import type { Metadata } from "next";
import Link from "@/app/components/SiteLink";
import HomeSearch from "@/app/components/HomeSearch";
import { joiningLabs } from "@/lib/resources";

export const metadata: Metadata = { title: "Careers · CCN Hub" };

const EXAMPLES = ["representational geometry", "reinforcement learning", "language models", "memory consolidation", "visual cortex"];
const HINTS = EXAMPLES.map((text) => ({ kind: "Interest", text }));
const POSITIONS = ["Research assistant", "Lab manager", "PhD", "Postdoc"];

export default function Careers() {
  const universities = [...new Set(joiningLabs.map((lab) => lab.university))];
  return <div className="shell page-section careers-page">
    <header className="page-intro"><h1>Careers</h1></header>

    <section className="glass-panel careers-find" aria-labelledby="find-heading">
      <h2 id="find-heading">Find people who work on what you want to work on</h2>
      <p>Researchers are ranked by how closely their CCN papers match.</p>
      <div className="careers-search"><HomeSearch scope="people" hints={HINTS} placeholder="Research interests, e.g. memory consolidation"/></div>
      <ul className="search-topics careers-try">{EXAMPLES.map((example) => <li key={example}>
        <Link href={`/search?type=people&q=${encodeURIComponent(example)}`}>{example}</Link>
      </li>)}</ul>
    </section>

    {joiningLabs.length > 0 && <section className="resources-section" aria-labelledby="joining-heading">
      <div className="section-head"><h2 id="joining-heading">Lab pages about joining</h2><span>{joiningLabs.length}</span></div>
      <p className="careers-lede">CCN researchers whose labs publish a page on how to join. A page is not a sign that a lab is hiring now.</p>
      <div className="resource-groups">{universities.map((university) => <section key={university} className="resource-group" aria-label={university}>
        <h3>{university}</h3>
        <ul>{joiningLabs.filter((lab) => lab.university === university).map((lab) => <li key={lab.researcher.id} className="careers-lab">
          <Link href={`/researchers/${lab.researcher.id}`}>{lab.researcher.name}</Link>
          <a href={lab.url} target="_blank" rel="noreferrer">How to join<span aria-hidden="true"> ↗</span><span className="sr-only"> {lab.researcher.name}’s lab (new tab)</span></a>
        </li>)}</ul>
      </section>)}</div>
    </section>}

    <section className="careers-soon" aria-labelledby="soon-heading">
      <div>
        <h2 id="soon-heading">Position listings</h2>
        <p>Open positions will be listed here once labs can post them.</p>
      </div>
      <ul>{POSITIONS.map((item) => <li key={item}>{item}</li>)}</ul>
    </section>

    <p className="talks-note">Applying to graduate school? See the <Link href="/resources?kind=apply">application guides</Link>. Lab pages are gathered by BCOM and matched to CCN researchers by name and affiliation; matching never infers who is a PI or supervisor.</p>
  </div>;
}
