import Link from "@/app/components/SiteLink";
import { correctionsUrl } from "@/lib/site";
import {notFound} from "next/navigation";
import DisciplineBar from "@/app/components/DisciplineBar";
import GlassPanel from "@/app/components/GlassPanel";
import SaveButton from "@/app/components/SaveButton";
import CiteButton from "@/app/components/CiteButton";
import BackLink from "@/app/components/BackLink";
import PaperRow from "@/app/components/PaperRow";
import TagChip from "@/app/components/TagChip";
import {onPaperMap, papers, researcherForCredit, topicAreas, type Tag} from "@/lib/data";
import {findPaper, relatedPapers} from "@/lib/discovery";
import {paperRow} from "@/lib/search-index";
import {cite, citationKey} from "@/lib/cite";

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
  return <GlassPanel title="Topics" level={2} className="descriptor-panel">
    {primary && <div className="descriptor-primary"><span className="field-label">Primary theme</span><TagFor tag={primary} size="lg"/><small>{primary.source === "ccn_topic_area" && area ? `CCN topic area: ${area}` : primarySource[primary.source] || "Inferred"}</small></div>}
    {secondary.length > 0 && <div className="descriptor-group"><span className="field-label">Also about</span><div className="chip-row">{secondary.map(tag=><TagFor tag={tag} key={tag.label}/>)}</div></div>}
    {tertiary.length > 0 && <div className="descriptor-group"><span className="field-label">Fine-grained topics</span><div className="chip-row">{tertiary.map(tag=><TagFor tag={tag} key={tag.label}/>)}</div></div>}
    {mix && <div className="descriptor-group"><span className="field-label">Discipline signal</span><DisciplineBar mix={mix}/></div>}
    <p className="descriptor-key"><span><i/>Official topic area</span><span><i className="is-inferred"/>Inferred discovery aid</span></p>
  </GlassPanel>;
}

export const dynamicParams = false;
export function generateStaticParams() { return papers.map((paper) => ({ id: paper.id })); }

export default async function PaperPage({params}:{params:Promise<{id:string}>}){
  const {id}=await params;
  const paper=findPaper(id);
  if(!paper) notFound();
  const areas=topicAreas(paper);
  const keywords=(paper.keywords||[]).filter(keyword=>!areas.some(area=>area.toLocaleLowerCase()===keyword.toLocaleLowerCase()));
  const related=relatedPapers(paper);
  const source=paper.pdf_url||paper.canonical_url;
  // Journal-style byline: names in order, each pointing to a numbered affiliation listed once.
  const affiliations=[...new Set(paper.authors.map(a=>a.affiliation).filter((x):x is string=>Boolean(x)))];
  const numbered=affiliations.length>1;
  return <div className="shell detail">
    <article className="detail-main">
      <BackLink href="/papers" label="Papers"/>
      <p className="card-kicker">{paper.paper_format === "proceedings" && <span className="proceedings-tag">Proceedings</span>}<span>CCN {paper.year}</span>{paper.poster_number && <span>Poster {paper.poster_number}</span>}</p>
      <h1>{paper.title}</h1>
      <p className="detail-byline">{paper.authors.map((a,i)=>{const r=researcherForCredit(a);const n=a.affiliation?affiliations.indexOf(a.affiliation)+1:0;return <span key={`${a.name}-${i}`}>{i>0&&", "}{r?<Link href={`/researchers/${r.id}`}>{a.name}</Link>:a.name}{numbered&&n>0&&<sup>{n}</sup>}</span>;})}</p>
      {affiliations.length>0 && <ol className={`detail-affiliations${numbered?"":" is-single"}`}>{affiliations.map((item,i)=><li key={item}>{numbered&&<sup>{i+1}</sup>}{item}</li>)}</ol>}
      <div className="detail-actions">
        {paper.full_text_url && <a className="button-primary" href={paper.full_text_url} target="_blank" rel="noreferrer">Full text <span aria-hidden="true">↗</span><span className="sr-only">(OpenReview, new tab)</span></a>}
        {source && <a className={paper.full_text_url ? "button-secondary" : "button-primary"} href={source} target="_blank" rel="noreferrer">{paper.full_text_url ? "CCN page" : "Original source"} <span aria-hidden="true">↗</span><span className="sr-only">(new tab)</span></a>}
        <SaveButton id={paper.id} title={paper.title}/>
        <CiteButton citations={{apa: cite(paper, "apa"), bibtex: cite(paper, "bibtex"), ris: cite(paper, "ris")}} fileName={citationKey(paper)}/>
      </div>
      <p className="detail-deck">{paper.abstract || "No abstract was collected for this paper. The full record is on the original CCN page."}</p>
      {keywords.length > 0 && <section className="content-block"><h2>Keywords</h2><div className="chip-row">{keywords.slice(0,10).map(t=><TagChip key={t} label={t} kind="keyword"/>)}</div></section>}
      {related.length > 0 && <section className="content-block"><div className="section-head"><h2>Related papers</h2>{onPaperMap(paper.id)&&<Link href={`/map?view=papers&focus=${paper.id}`}>On the paper map →</Link>}</div><ul className="paper-rows">{related.map(item=><PaperRow key={item.id} paper={paperRow(item)} showYear/>)}</ul></section>}
    </article>
    <aside className="detail-aside">
      {paper.tags?.length ? <ResearchDescriptors tags={paper.tags} mix={paper.discipline_mix} area={areas[0]}/> : paper.inferred_topics?.length ? <GlassPanel title="Inferred themes" level={2}><div className="chip-row">{paper.inferred_topics.map(t=><TagChip key={t} label={t} size="sm" inferred/>)}</div></GlassPanel> : null}
      {/* Where the record came from, its identifiers and licence, and how to fix it: one panel. */}
      <GlassPanel title="Record" level={2}>
        <dl className="meta-list">
          {paper.track !== "unknown" && <div><dt>Track</dt><dd>{paper.track}</dd></div>}
          {paper.doi && <div><dt>DOI</dt><dd><a href={`https://doi.org/${paper.doi}`}>{paper.doi}</a></dd></div>}
          {paper.sources.map(s=><div key={`${s.name}-${s.record_id}`}><dt>Source</dt><dd><a href={s.url}>{sourceLabel(s.name)}</a><small>Retrieved {s.retrieved_at.slice(0,10)}. {s.license_notes}</small></dd></div>)}
        </dl>
        <a className="text-link" href={correctionsUrl}>Request a correction →</a>
      </GlassPanel>
    </aside>
  </div>;
}
