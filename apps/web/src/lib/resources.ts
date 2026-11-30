import bcom from "@/data/bcom-resources.json";
import { researcherForCredit, researchers } from "./data";

/**
 * Learning and graduate-application resources, and labs' own "joining the lab" pages, gathered by
 * BCOM (Brain COgnition Machine). Copied from BCOM's public Notion page into data/bcom-resources.json.
 */
export type Resource = { title: string; url: string; kind: string; host: string; description: string };
export type ResourceGroup = { id: string; title: string; items: Resource[] };
export type ResourceSection = { id: "learn" | "apply"; label: string; groups: ResourceGroup[] };

export const resourceSections: ResourceSection[] = [
  { id: "learn", label: "Learn", groups: bcom.learn as ResourceGroup[] },
  { id: "apply", label: "Grad school", groups: bcom.apply as ResourceGroup[] },
];
export const resourceCount = (groups: ResourceGroup[]) => groups.reduce((sum, group) => sum + group.items.length, 0);

// Short and common names a published CCN affiliation may use for each university.
const ALIASES: Record<string, string[]> = {
  "California Institute of Technology": ["caltech"],
  "Massachusetts Institute of Technology": ["mit", "massachusetts inst"],
  "New York University": ["nyu"],
  "University of Pennsylvania": ["upenn", "penn "],
};

function namesUniversity(affiliation: string, university: string) {
  const text = ` ${affiliation.toLocaleLowerCase().replace(/[^\p{L}\s]/gu, " ")} `;
  return [university, ...(ALIASES[university] || [])].some((name) => text.includes(` ${name.toLocaleLowerCase()}`));
}

/**
 * Researcher id -> their lab's page about joining. A link is attached only when the name matches
 * a profile AND one of its published CCN affiliations names the same university, never on name alone.
 */
const joiningByResearcher = new Map(bcom.joining.flatMap(({ name, university, url }) => {
  const researcher = researcherForCredit(name);
  return researcher?.affiliations.some(({ affiliation }) => namesUniversity(affiliation, university)) ? [[researcher.id, { url, university }] as const] : [];
}));
export function joiningPage(researcherId: string) { return joiningByResearcher.get(researcherId) || null; }
/** Every matched lab joining page with its researcher, by university then name. */
export const joiningLabs = [...joiningByResearcher].map(([id, page]) => ({ researcher: researchers.find((item) => item.id === id)!, ...page }))
  .sort((a, b) => a.university.localeCompare(b.university) || a.researcher.name.localeCompare(b.researcher.name));
