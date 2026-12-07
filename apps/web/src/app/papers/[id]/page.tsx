import Link from "@/app/components/SiteLink";
import { correctionsUrl, withBase } from "@/lib/site";
import {notFound} from "next/navigation";
import DisciplineBar from "@/app/components/DisciplineBar";
import SaveButton from "@/app/components/SaveButton";
import CiteButton from "@/app/components/CiteButton";
import BackLink from "@/app/components/BackLink";
import PaperInfo from "@/app/components/PaperInfo";
import NearbyMap from "@/app/components/NearbyMap";
import TagChip from "@/app/components/TagChip";
import {papers, researcherForCredit, talkForPaper, topicAreas, type Paper, type Tag} from "@/lib/data";
import {talkAnchor} from "@/lib/search";
import {findPaper, relatedPapers} from "@/lib/discovery";
import {cite, citationKey} from "@/lib/cite";
import {paperNeighbourhood} from "@/lib/map-data";

function sourceLabel(name: string) {
  if (name === "ccn_archive") return "Official CCN archive";
  return name.replaceAll("_", " ");
}

const primarySource: Record<string, string> = {
  ccn_topic_area: "From the official CCN topic area",
  similar_papers: "Matched to similar CCN-labeled papers",
  author_keywords: "Inferred from author keywords",
  text_rules: "Inferred from title and abstract",
};

function TagFor({tag, size = "sm"}:{tag:Tag; size?: "sm" | "lg"}) {
  return <TagChip label={tag.label} size={size} inferred={tag.source !== "ccn_topic_area"} title={tag.evidence?.length ? `Evidence: ${tag.evidence.join(", ")}` : undefined}/>;
}

function ResearchDescriptors({tags, mix, area}:{tags:Tag[]; mix?: Record<string, number>; area?: string}) {
  const primary = tags.find(tag=>tag.rank==="primary" && tag.label!=="Unclassified");
  const secondary = tags.filter(tag=>tag.rank==="secondary");
  const tertiary = tags.filter(tag=>tag.rank==="tertiary");
  return <section className="info-section" aria-labelledby="info-topics">
    <h3 className="panel-title" id="info-topics">Topics</h3>
    {primary && <div className="descriptor-primary"><span className="field-label">Primary theme</span><TagFor tag={primary} size="lg"/><small>{primary.source === "ccn_topic_area" && area ? `CCN topic area: ${area}` : primarySource[primary.source] || "Inferred"}</small></div>}
    {secondary.length > 0 && <div className="descriptor-group"><span className="field-label">Also about</span><div className="chip-row">{secondary.map(tag=><TagFor tag={tag} key={tag.label}/>)}</div></div>}
    {tertiary.length > 0 && <div className="descriptor-group"><span className="field-label">Fine-grained topics</span><div className="chip-row">{tertiary.map(tag=><TagFor tag={tag} key={tag.label}/>)}</div></div>}
    {mix && <div className="descriptor-group"><span className="field-label">Discipline signal</span><DisciplineBar mix={mix}/></div>}
    <p className="descriptor-key"><span><i/>Official topic area</span><span><i className="is-inferred"/>Inferred discovery aid</span></p>
  </section>;
}

/** "Ada Lovelace, Grace Hopper et al." */
function shortAuthors(paper: Paper) {
  const names = paper.authors.map((author) => author.name);
  return names.length > 2 ? `${names.slice(0, 2).join(", ")} et al.` : names.join(", ");
}

export const dynamicParams = false;
export function generateStaticParams() { return papers.map((paper) => ({ id: paper.id })); }

export default async function PaperPage({params}:{params:Promise<{id:string}>}){
  const {id}=await params;
  const paper=findPaper(id);
  if(!paper) notFound();
  const areas=topicAreas(paper);
  const keywords=(paper.keywords||[]).filter(keyword=>!areas.some(area=>area.toLocaleLowerCase()===keyword.toLocaleLowerCase()));
  // Related papers are its nearest papers on the paper map; papers not on the map fall back to shared themes.
  const hood=paperNeighbourhood(paper.id);
  const related=hood?[]:relatedPapers(paper);
  const source=paper.pdf_url||paper.canonical_url;
  // Journal-style byline: names in order, each pointing to a numbered affiliation listed once.
  const affiliations=[...new Set(paper.authors.map(a=>a.affiliation).filter((x):x is string=>Boolean(x)))];
  const numbered=affiliations.length>1;
  // The contributed talk the paper was presented as, if any: its session on the talks page, and the recording.
  const talk=talkForPaper(paper.id);
  // The paper on one centred column; its topics, related papers and record wait behind the info button.
  return <div className="shell paper-page">
    <article className="paper-main">
      <BackLink href="/papers" label="Papers"/>
      <header className="paper-head">
        <p className="card-kicker">{paper.paper_format === "proceedings" && <span className="proceedings-tag">Proceedings</span>}{paper.spotlight && <span className="proceedings-tag is-spotlight">Spotlight</span>}{talk && <a className="proceedings-tag is-talk" href={withBase(talkAnchor(talk))}>Talk<span className="sr-only">: see this paper’s contributed talk</span></a>}<span>CCN {paper.year}</span>{paper.poster_number && <span>Poster {paper.poster_number}</span>}</p>
        <h1>{paper.title}</h1>
        <p className="detail-byline">{paper.authors.map((a,i)=>{const r=researcherForCredit(a);const n=a.affiliation?affiliations.indexOf(a.affiliation)+1:0;return <span key={`${a.name}-${i}`}>{i>0&&", "}{r?<Link href={`/researchers/${r.id}`}>{a.name}</Link>:a.name}{numbered&&n>0&&<sup>{n}</sup>}</span>;})}</p>
        {affiliations.length>0 && <ol className={`detail-affiliations${numbered?"":" is-single"}`}>{affiliations.map((item,i)=><li key={item}>{numbered&&<sup>{i+1}</sup>}{item}</li>)}</ol>}
        <div className="detail-actions">
          {paper.full_text_url && <a className="button-primary" href={paper.full_text_url} target="_blank" rel="noreferrer">Full text <span aria-hidden="true">↗</span><span className="sr-only">(OpenReview, new tab)</span></a>}
          {source && <a className={paper.full_text_url ? "button-secondary" : "button-primary"} href={source} target="_blank" rel="noreferrer">{paper.full_text_url ? "CCN page" : "Original source"} <span aria-hidden="true">↗</span><span className="sr-only">(new tab)</span></a>}
          <SaveButton id={paper.id} title={paper.title}/>
          <CiteButton citations={{apa: cite(paper, "apa"), bibtex: cite(paper, "bibtex"), ris: cite(paper, "ris")}} fileName={citationKey(paper)}/>
        </div>
        {talk && <p className="paper-talk">
          <span>Presented as a contributed talk{talk.session ? <> in <a href={withBase(talkAnchor(talk))}>{talk.session}</a></> : <> at <a href={withBase(talkAnchor(talk))}>CCN {talk.year}</a></>}.</span>
          {talk.recording_url && <a className="talk-watch" href={talk.recording_url} target="_blank" rel="noreferrer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg>{talk.recording_scope === "session" ? "Watch session" : "Watch talk"}<span className="sr-only"> (new tab)</span></a>}
        </p>}
      </header>
      <section className="paper-abstract" aria-labelledby="abstract-heading">
        <h2 className="panel-title" id="abstract-heading">Abstract</h2>
        <p className="detail-deck">{paper.abstract || "No abstract was collected for this paper. The full record is on the original CCN page."}</p>
      </section>
    </article>

    <PaperInfo title="Paper details">
      {paper.tags?.length ? <ResearchDescriptors tags={paper.tags} mix={paper.discipline_mix} area={areas[0]}/>
        : paper.inferred_topics?.length ? <section className="info-section" aria-labelledby="info-topics"><h3 className="panel-title" id="info-topics">Inferred themes</h3><div className="chip-row">{paper.inferred_topics.map(t=><TagChip key={t} label={t} size="sm" inferred/>)}</div></section> : null}
      {keywords.length > 0 && <section className="info-section" aria-labelledby="info-keywords"><h3 className="panel-title" id="info-keywords">Keywords</h3><div className="chip-row">{keywords.slice(0,10).map(t=><TagChip key={t} label={t} kind="keyword" size="sm"/>)}</div></section>}
      {hood && <section className="info-section" aria-labelledby="info-related">
        <h3 className="panel-title" id="info-related">Nearby on the paper map</h3>
        <NearbyMap hood={hood} linkedLabel="Shares authors" freshLabel="No shared authors yet" mapHref={`/map?view=papers&focus=${paper.id}`} mapLabel="Open the paper map"
          items={hood.nearby.map(({node})=>{const other=findPaper(node.id);return {href:`/papers/${node.id}`, title:node.name, meta:other?`${shortAuthors(other)} · CCN ${other.year}`:`CCN ${node.years[0]}`};})}/>
      </section>}
      {related.length > 0 && <section className="info-section" aria-labelledby="info-related">
        <h3 className="panel-title" id="info-related">Related papers</h3>
        <ul className="info-related">{related.map(item=><li key={item.id}><Link href={`/papers/${item.id}`}>{item.title}</Link><small>{shortAuthors(item)} · CCN {item.year}</small></li>)}</ul>
      </section>}
      {/* Where the record came from, its identifiers and licence, and how to fix it. */}
      <section className="info-section" aria-labelledby="info-record">
        <h3 className="panel-title" id="info-record">Record</h3>
        <dl className="meta-list">
          {paper.track !== "unknown" && <div><dt>Track</dt><dd>{paper.track}</dd></div>}
          {paper.doi && <div><dt>DOI</dt><dd><a href={`https://doi.org/${paper.doi}`}>{paper.doi}</a></dd></div>}
          {paper.sources.map(s=><div key={`${s.name}-${s.record_id}`}><dt>Source</dt><dd><a href={s.url}>{sourceLabel(s.name)}</a><small>Retrieved {s.retrieved_at.slice(0,10)}. {s.license_notes}</small></dd></div>)}
        </dl>
        <a className="text-link" href={correctionsUrl}>Request a correction →</a>
      </section>
    </PaperInfo>
  </div>;
}
