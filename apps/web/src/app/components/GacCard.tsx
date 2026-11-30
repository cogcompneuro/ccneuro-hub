import Link from "@/app/components/SiteLink";
import { researcherForCredit, type Gac } from "@/lib/data";

/**
 * One GAC as a card on the GACs page: its question, a short summary and the whole team. The card
 * opens the GAC's own page, which has the proposal, workshop and paper.
 */
export default function GacCard({ gac }: { gac: Gac }) {
  const team = gac.team.map((member) => ({ name: member.name, id: researcherForCredit(member)?.id || null }));
  // Kickoffs read like "August 6, 2024 · CCN 2024"; the workshop has happened once that date passes.
  const kickoff = Date.parse(gac.kickoff?.split(" · ")[0] || "");
  const upcoming = !gac.recording_url && gac.paper_status === "awaiting" && !Number.isNaN(kickoff) && kickoff > Date.now();
  const status = [gac.recording_url ? "Workshop recorded" : upcoming ? "Workshop upcoming" : null,
    gac.paper_status === "published" ? "Paper published" : gac.paper_status === "preprint" ? "Preprint" : null].filter(Boolean);
  return <article className="gac-card">
    <h3><Link className="card-link" href={`/gacs/${gac.id}`}>{gac.title}</Link></h3>
    {gac.summary && <p className="gac-card-summary">{gac.summary}</p>}
    {team.length > 0 && <p className="gac-card-team"><span className="gac-card-count">{team.length} researchers</span>{team.map((person, index) => <span key={`${person.name}-${index}`}>
      {index > 0 && ", "}{person.id ? <Link href={`/researchers/${person.id}`}>{person.name}</Link> : person.name}
    </span>)}</p>}
    {status.length > 0 && <p className="gac-card-status">{status.map((item) => <span key={item}>{item}</span>)}</p>}
  </article>;
}
