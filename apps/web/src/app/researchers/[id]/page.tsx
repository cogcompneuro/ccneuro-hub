import type {CSSProperties} from "react";
import { correctionsUrl } from "@/lib/site";
import Link from "@/app/components/SiteLink";
import {notFound} from "next/navigation";
import {gacsFor, isOnResearcherMap, meetingsWithoutPapers, onPaperMap, researcherForCredit, researchers, talksFor, years as meetingYearsAll, type Paper} from "@/lib/data";
import {topicColor, topicHref} from "@/lib/discovery";
import DisciplineBar from "@/app/components/DisciplineBar";
import GlassPanel from "@/app/components/GlassPanel";
import ResearcherAvatar from "@/app/components/ResearcherAvatar";
import ResearcherChip from "@/app/components/ResearcherChip";
import SaveButton from "@/app/components/SaveButton";
import TagChip from "@/app/components/TagChip";
import NearbyMap from "@/app/components/NearbyMap";
import {personNeighbourhood} from "@/lib/map-data";
import {kindLabel} from "@/app/components/TalkCardView";

const MAX_AUTHORS = 6;

export const dynamicParams = false;
export function generateStaticParams() { return researchers.map((researcher) => ({ id: researcher.id })); }

export default async function Researcher({params}:{params:Promise<{id:string}>}){
  const {id}=await params;
  const researcher=researchers.find(x=>x.id===id);
  if(!researcher) notFound();
  const meetingYears=[...new Set(researcher.papers.map(p=>p.year))].sort((a,b)=>b-a);
  const coauthors=new Set(researcher.papers.flatMap(p=>p.authors.map(a=>researcherForCredit(a)?.id).filter(other=>other&&other!==researcher.id)));
  const focus=researcher.topicCounts.slice(0,3);
  const talks=talksFor(researcher);
  const gacs=gacsFor(researcher);
  const latestAffiliation=researcher.affiliations[0];
  const hasDisciplines=Object.values(researcher.disciplineMix).some(Boolean);
  const plural=(count:number, word:string)=>`${count} ${word}${count===1?"":"s"}`;
  const numbers=[[researcher.papers.length,"paper"],[meetingYears.length,"meeting"],[coauthors.size,"coauthor"],[talks.length,"talk"],[gacs.length,"GAC"]].filter(([count],index)=>index<3||Number(count)>0) as [number,string][];
  // One bar per CCN meeting, scaled to their busiest year; 2020-2021 had no paper track and show as gaps.
  const perYear=new Map<number,number>();
  researcher.papers.forEach(p=>perYear.set(p.year,(perYear.get(p.year)||0)+1));
  const timeline=Array.from({length:meetingYearsAll[meetingYearsAll.length-1]-meetingYearsAll[0]+1},(_,i)=>meetingYearsAll[0]+i);
  const busiest=Math.max(1,...perYear.values());
  // Similar researchers are their nearest people on the researcher map; anyone not on it falls back to inferred similarity.
  const hood=personNeighbourhood(researcher.id);
  const similar=hood?[]:researcher.similar.slice(0,5);
  const onResearchMap=isOnResearcherMap(researcher), onPapers=researcher.papers.some(paper=>onPaperMap(paper.id));
  // Author line with this person in bold, trimmed around them on long author lists.
  const authorLine=(paper:Paper)=>{
    const names=paper.authors.map(author=>({name:author.name, self:researcherForCredit(author)?.id===researcher.id}));
    const shown=names.length>MAX_AUTHORS?[...names.slice(0,MAX_AUTHORS-1).filter(n=>!n.self), ...names.filter(n=>n.self)].slice(0,MAX_AUTHORS):names;
    return <>{shown.map((n,i)=><span key={`${n.name}-${i}`}>{i>0&&", "}{n.self?<b>{n.name}</b>:n.name}</span>)}{names.length>shown.length&&` + ${names.length-shown.length} more`}</>;
  };
  return <div className="shell researcher-profile">
    <nav className="breadcrumbs" aria-label="Breadcrumb"><ol><li><Link href="/researchers">People</Link></li><li aria-current="page">{researcher.name}</li></ol></nav>

    <header className="profile-hero glass-panel">
      <ResearcherAvatar name={researcher.name} large/>
      <div className="profile-identity">
        <h1>{researcher.name}</h1>
        {latestAffiliation && <p className="profile-affiliation">{latestAffiliation.affiliation}</p>}
        {(onResearchMap||onPapers) && <nav className="profile-map-links" aria-label="Elsewhere">
          {onResearchMap && <Link href={`/map?view=people&focus=${researcher.id}`} title="Their place among researchers doing similar work"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><circle cx="5" cy="6" r="1.6"/><circle cx="19" cy="7" r="1.6"/><circle cx="17" cy="19" r="1.6"/><path d="m7 7 3 3m4-1 3.5-1.5M14 14l2 3.5"/></svg>Research map</Link>}
          {onPapers && <Link href={`/map?view=papers&author=${researcher.id}`} title="All their papers lit up on the paper map"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="7" r="1.6"/><circle cx="12" cy="5" r="1.6"/><circle cx="17" cy="10" r="1.6"/><circle cx="8" cy="14" r="1.6"/><circle cx="15" cy="17" r="1.6"/><circle cx="5" cy="19" r="1.6"/></svg>Paper map</Link>}        </nav>}
      </div>
      <div className="profile-hero-actions"><SaveButton kind="researcher" id={researcher.id} title={researcher.name}/></div>
      <div className="profile-hero-foot">
        <dl className="profile-numbers">{numbers.map(([count,word])=><div key={word}><dt>{count===1?word:`${word}s`}</dt><dd>{count}</dd></div>)}</dl>
        <figure className="profile-activity">
          <ol aria-label={`Papers per CCN meeting: ${meetingYears.slice().reverse().map(y=>`${y}: ${perYear.get(y)}`).join(", ")}`}>{timeline.map(year=>{const count=perYear.get(year)||0;const gap=year in meetingsWithoutPapers;
            return <li key={year} className={gap?"is-gap":count?"is-on":undefined} title={gap?`CCN ${year}: no paper track`:`CCN ${year}: ${plural(count,"paper")}`} aria-hidden="true">
              <i style={{"--h":gap||!count?undefined:`${Math.round(18+82*count/busiest)}%`} as CSSProperties}/><span>{String(year).slice(2)}</span></li>;})}</ol>
          <figcaption>Papers per meeting</figcaption>
        </figure>
      </div>
    </header>

    <GlassPanel className="profile-overview">
      <div className="overview-column">
        <h2 className="panel-title">Research focus</h2>
        <ol className="focus-list">{focus.map(item=>{const href=topicHref(item.topic);return <li key={item.topic} style={{"--chip-color":topicColor(item.topic)} as CSSProperties}>{href?<Link href={href}>{item.topic}</Link>:<span>{item.topic}</span>}<span className="focus-meter" aria-hidden="true"><i style={{width:`${Math.round(item.count/researcher.papers.length*100)}%`}}/></span><small>{item.count} of {researcher.papers.length}</small></li>;})}</ol>
      </div>
      {hasDisciplines && <div className="overview-column">
        <h2 className="panel-title">Discipline mix</h2>
        <DisciplineBar mix={researcher.disciplineMix}/>
      </div>}
    </GlassPanel>

    <div className="profile-layout page-block">
      <div className="profile-main">
        <section aria-labelledby="work-heading">
          <div className="section-head"><h2 id="work-heading">Papers</h2><span>{researcher.papers.length}</span></div>
          {/* Grouped by meeting: the year is said once, and each paper is just its title and authors. */}
          <ol className="profile-papers">{meetingYears.map(year=><li key={year}>
            <h3>{year}</h3>
            <ul>{researcher.papers.filter(p=>p.year===year).map(p=><li key={p.id}>
              <Link href={`/papers/${p.id}`}>{p.title}</Link>
              <p>{authorLine(p)}</p>
            </li>)}</ul>
          </li>)}</ol>
        </section>
      </div>
      {(talks.length > 0 || gacs.length > 0 || hood || similar.length > 0) && <aside className="profile-aside">
        {/* Talks and GACs are the standout moments, so they sit beside the papers rather than under them. */}
        {(talks.length > 0 || gacs.length > 0) && <GlassPanel title="Talks & GACs" level={2}>
          <ul className="profile-moments">
            {talks.map(talk=>{const href=talk.recording_url||talk.page_url;const title=talk.title||`${kindLabel[talk.kind]} lecture`;return <li key={talk.id}>
              {href?<a href={href} target="_blank" rel="noreferrer">{title}<span className="sr-only"> (new tab)</span></a>:<Link href={`/talks#ccn-${talk.year}`}>{title}</Link>}
              <small>{kindLabel[talk.kind]} · CCN {talk.year}{talk.recording_url?" · recorded":""}</small>
            </li>;})}
            {gacs.map(gac=><li key={gac.id}>
              {gac.page_url?<a href={gac.page_url} target="_blank" rel="noreferrer">{gac.title}<span className="sr-only"> (new tab)</span></a>:<Link href={`/gacs#gac-${gac.year}`}>{gac.title}</Link>}
              <small>GAC · {gac.year}</small>
            </li>)}
          </ul>
        </GlassPanel>}
        {hood && <GlassPanel title="Nearby on the map" level={2}>
          <NearbyMap hood={hood} linkedLabel="Coauthor" freshLabel="Not yet a coauthor" mapHref={`/map?view=people&focus=${researcher.id}`} mapLabel="Open the researcher map"
            items={hood.nearby.map(({node})=>({href:`/researchers/${node.id}`, title:node.name, meta:node.detail||undefined}))}/>
        </GlassPanel>}
        {similar.length > 0 && <GlassPanel title="Similar researchers" level={2}>
          <div className="person-list">{similar.map(item=><ResearcherChip key={item.id} id={item.id} name={item.name}/>)}</div>
          <p className="panel-note">By research, excluding coauthors.</p>
        </GlassPanel>}
      </aside>}
    </div>

    <details className="disclosure page-block">
      <summary>Profile details <span>Names, affiliations and grouping</span></summary>
      <div className="details-grid">
        <div>
          <h3 className="panel-title">Status</h3>
          <p className="panel-text">Unverified. Grouped from published author names.</p>
          <h3 className="panel-subtitle">Published names</h3>
          <ul className="plain-list">{researcher.nameVariants.map(name=><li key={name}>{name}</li>)}</ul>
          {researcher.affiliations.length > 0 && <><h3 className="panel-subtitle">Affiliations as published</h3><ul className="plain-list">{researcher.affiliations.map(item=><li key={item.affiliation}>{item.affiliation}<small>{item.years.join(", ")}</small></li>)}</ul></>}
        </div>
        <div>
          <h3 className="panel-title">How this profile is grouped</h3>
          {researcher.groupingEvidence.length ? <ul className="plain-list">{researcher.groupingEvidence.map(item=><li key={item}>{item}</li>)}</ul> : <p className="panel-text">All records use the same published name.</p>}
          <p className="panel-note">Name variants merge only with evidence such as a shared coauthor or affiliation.</p>
          <a className="text-link" href={correctionsUrl}>Report a mistaken grouping →</a>
        </div>
        <div>
          <h3 className="panel-title">All topics</h3>
          <div className="chip-row">{[...researcher.topicCounts, ...researcher.subtopicCounts.slice(0,8)].map(item=><TagChip key={item.topic} label={item.topic} count={item.count} size="sm"/>)}</div>
        </div>
      </div>
    </details>
  </div>;
}
