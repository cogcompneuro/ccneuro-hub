import type { Metadata } from "next";
import ParamTabs from "@/app/components/ParamTabs";
import { resourceCount, resourceSections, type ResourceGroup } from "@/lib/resources";
import { correctionsUrl } from "@/lib/site";

export const metadata: Metadata = { title: "Resources · CCN Hub" };

const HEADINGS: Record<string, string> = { learn: "Learn the fields", apply: "Apply to grad school" };

/** One group (a field, or a step of applying) as a panel of rows: type, title, what it is, where it lives. */
function GroupPanel({ group }: { group: ResourceGroup }) {
  return <section className="resource-group" aria-labelledby={`${group.id}-heading`}>
    <h3 id={`${group.id}-heading`}>{group.title}</h3>
    <ul>{group.items.map((item) => <li key={item.url}>
      <a href={item.url} target="_blank" rel="noreferrer">
        <span className="resource-kind">{item.kind}</span>
        <strong>{item.title}<span className="sr-only"> (new tab)</span></strong>
        <span className="resource-description">{item.description}</span>
        <span className="resource-host">{item.host}<span aria-hidden="true"> ↗</span></span>
      </a>
    </li>)}</ul>
  </section>;
}

export default function Resources() {
  const total = resourceSections.reduce((sum, section) => sum + resourceCount(section.groups), 0);

  return <div className="shell page-section resources-page">
    <header className="page-intro">
      <h1>Resources</h1>
      <p>Courses, books and application guides for working between brains, minds and machines.</p>
    </header>
    <ParamTabs param="kind" path="/resources" label="Resource type" className="segmented resources-tabs"
      tabs={[{ value: "", label: "All", count: total }, ...resourceSections.map((section) => ({ value: section.id, label: section.label, count: resourceCount(section.groups) }))]}
      sections={resourceSections.map((section) => ({ value: section.id, node: <section className="resources-section" aria-labelledby={`${section.id}-section`}>
        <div className="section-head"><h2 id={`${section.id}-section`}>{HEADINGS[section.id]}</h2><span>{resourceCount(section.groups)}</span></div>
        <div className="resource-groups">{section.groups.map((group) => <GroupPanel key={group.id} group={group}/>)}</div>
      </section> }))}/>

    <p className="talks-note">Gathered from BCOM, a student-run guide to neuroscience, cognitive science and AI. Labs’ own pages on joining appear on researcher profiles. <a href={correctionsUrl}>Suggest a resource</a></p>
  </div>;
}
