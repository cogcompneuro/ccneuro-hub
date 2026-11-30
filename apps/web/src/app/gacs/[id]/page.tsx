import type { Metadata } from "next";
import { correctionsUrl } from "@/lib/site";
import Link from "@/app/components/SiteLink";
import { notFound } from "next/navigation";
import BackLink from "@/app/components/BackLink";
import GlassPanel from "@/app/components/GlassPanel";
import ResearcherAvatar from "@/app/components/ResearcherAvatar";
import { findGac, gacs, proposalPreview, researcherForCredit, type Gac } from "@/lib/data";

const hostLabel: Record<string, string> = { youtube: "YouTube", panopto: "Panopto" };
const paperLabel: Record<Gac["paper_status"], string> = { published: "Published", preprint: "Preprint", awaiting: "In progress" };

export const dynamicParams = false;
export function generateStaticParams() { return gacs.map((gac) => ({ id: gac.id })); }

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const gac = findGac((await params).id);
  return { title: gac ? `${gac.title} · GACs` : "GAC" };
}

/** One GAC in full: its question and summary, the whole team, the proposal itself and what came of it. */
export default async function GacPage({ params }: { params: Promise<{ id: string }> }) {
  const gac = findGac((await params).id);
  if (!gac) notFound();
  const team = gac.team.map((member) => ({ name: member.name, affiliation: member.affiliation, id: researcherForCredit(member)?.id || null }));
  const preview = proposalPreview(gac.proposal_url);
  const kickoff = gac.kickoff?.split(" · ")[0];
  const when = Date.parse(kickoff || "");
  const held = Boolean(gac.recording_url) || gac.paper_status !== "awaiting" || (!Number.isNaN(when) && when < Date.now());
  const stages = [
    { label: "Proposal", done: Boolean(gac.proposal_url), note: gac.proposal_url ? "Accepted" : "Not posted" },
    { label: "Workshop", done: held, note: kickoff ? `${held ? "" : "Planned for "}${kickoff}` : gac.year <= 2021 ? "Online" : `CCN ${gac.year}` },
    { label: "Position paper", done: gac.paper_status !== "awaiting", note: paperLabel[gac.paper_status] },
  ];

  return <div className="shell detail gac-detail">
    <article className="detail-main">
      <BackLink href="/gacs" label="GACs"/>
      <p className="card-kicker"><span>{gac.year <= 2021 ? `GAC ${gac.year} · online` : `GAC · CCN ${gac.year}`}</span></p>
      <h1>{gac.title}</h1>
      <div className="detail-actions">
        {gac.recording_url && <a className="button-primary" href={gac.recording_url} target="_blank" rel="noreferrer">
          <svg className="gac-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg>Watch the workshop<span className="sr-only"> on {hostLabel[gac.recording_host || ""] || "video"} (new tab)</span></a>}
        {gac.paper_url && <a className="talk-paper" href={gac.paper_url} target="_blank" rel="noreferrer">{gac.paper_status === "preprint" ? "Preprint" : "Position paper"}<span aria-hidden="true"> ↗</span></a>}
        {gac.commentary_url && <a className="talk-paper" href={gac.commentary_url} target="_blank" rel="noreferrer">Commentary<span aria-hidden="true"> ↗</span></a>}
      </div>
      {gac.summary && <p className="detail-deck">{gac.summary}</p>}

      <section className="content-block" aria-labelledby="team-heading">
        <div className="section-head"><h2 id="team-heading">Team</h2><span>{team.length} {team.length === 1 ? "researcher" : "researchers"}</span></div>
        <ul className="gac-team">{team.map((person, index) => <li key={`${person.name}-${index}`}>
          <ResearcherAvatar name={person.name}/>
          <div>{person.id ? <Link href={`/researchers/${person.id}`}>{person.name}</Link> : <strong>{person.name}</strong>}
            {person.affiliation && <small>{person.affiliation}</small>}</div>
        </li>)}</ul>
      </section>

      {gac.proposal_url && <section className="content-block" aria-labelledby="proposal-heading">
        <div className="section-head"><h2 id="proposal-heading">Proposal</h2>
          <a href={gac.proposal_url} target="_blank" rel="noreferrer">Open in a new tab<span aria-hidden="true"> ↗</span></a></div>
        {preview
          ? <div className="gac-proposal"><iframe src={preview} title={`Proposal: ${gac.title}`} loading="lazy" allow="autoplay"/></div>
          : <a className="gac-proposal-link" href={gac.proposal_url} target="_blank" rel="noreferrer">
              <strong>Read the proposal</strong><span>{gac.proposal_url.includes("openreview") ? "Posted on OpenReview" : "On the official GAC site"} · opens in a new tab</span>
            </a>}
      </section>}
    </article>

    <aside className="detail-aside">
      <GlassPanel title="Progress" level={2}>
        <ol className="gac-progress">{stages.map((stage) => <li key={stage.label} className={stage.done ? "is-done" : undefined}>
          <i aria-hidden="true"/><div><strong>{stage.label}</strong><small>{stage.note}</small></div>
        </li>)}</ol>
      </GlassPanel>
      <GlassPanel title="Source" level={2}>
        <p className="panel-text">From the official CCN GAC site{gac.page_url && <>: <a href={gac.page_url} target="_blank" rel="noreferrer">this GAC’s page ↗</a></>}.</p>
        <a className="text-link" href={correctionsUrl}>Request a correction →</a>
      </GlassPanel>
    </aside>
  </div>;
}
