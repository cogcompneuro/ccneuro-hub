import type { Paper } from "./data";

// No imports beyond types, so this is safe in client components.

export type CiteFormat = "apa" | "bibtex" | "ris";
export const VENUE = "Conference on Cognitive Computational Neuroscience";

// Same surname particles as pipeline/identity.py, so "Eric Di Tomasso" files under "Di Tomasso".
const PARTICLES = new Set(["van", "von", "der", "den", "de", "del", "della", "di", "da", "dos", "das", "du", "la", "le", "ten", "ter", "bin", "al", "el", "st"]);
const SUFFIX = /^(jr|sr|ii|iii|iv)\.?$/i;
const TITLE_STOPWORDS = new Set(["a", "an", "the", "of", "on", "in", "for", "to", "and", "with", "from", "by", "is", "are", "do", "does", "how", "what", "why", "when"]);
const APA_MAX_AUTHORS = 20;

export function splitName(name: string): { given: string[]; family: string } {
  const tokens = name.trim().split(/\s+/).filter((token) => !SUFFIX.test(token));
  if (tokens.length < 2) return { given: [], family: tokens[0] || name };
  let start = tokens.length - 1;
  while (start > 1 && PARTICLES.has(tokens[start - 1].toLowerCase())) start -= 1;
  return { given: tokens.slice(0, start), family: tokens.slice(start).join(" ") };
}

/** "Jean-Paul M." -> "J.-P. M."; run-together initials count separately: "A.F." and "AK" -> "A. F.", "A. K." */
function initials(given: string[]) {
  return given.flatMap((part) => {
    if (/^(\p{Lu}\.?){2,3}$/u.test(part)) return [...part.replace(/\./g, "")].map((letter) => `${letter}.`);
    return [part.split("-").filter(Boolean).map((piece) => `${piece.replace(/[^\p{L}]/gu, "").charAt(0).toUpperCase()}.`).join("-")];
  }).join(" ");
}

function link(paper: Paper) {
  return paper.doi ? `https://doi.org/${paper.doi}` : paper.canonical_url || paper.pdf_url || "";
}

function ascii(value: string) {
  return value.normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9]/g, "").toLowerCase();
}

export function citationKey(paper: Paper) {
  const first = paper.authors[0] ? ascii(splitName(paper.authors[0].name).family) : "ccn";
  const word = paper.title.split(/\s+/).map(ascii).find((token) => token.length > 2 && !TITLE_STOPWORDS.has(token)) || "paper";
  return `${first || "ccn"}${paper.year}${word}`;
}

function apaAuthors(paper: Paper) {
  const names = paper.authors.map((author) => { const { given, family } = splitName(author.name); return given.length ? `${family}, ${initials(given)}` : family; });
  if (names.length <= 1) return names.join("");
  // APA 7: list up to 20; beyond that, the first 19, an ellipsis, then the last author.
  if (names.length > APA_MAX_AUTHORS) return `${names.slice(0, APA_MAX_AUTHORS - 1).join(", ")}, . . . ${names[names.length - 1]}`;
  return `${names.slice(0, -1).join(", ")}, & ${names[names.length - 1]}`;
}

function sentenceEnd(text: string) {
  return /[.?!]$/.test(text) ? text : `${text}.`;
}

function bibtexEscape(value: string) {
  return value.replace(/([&%$#_])/g, "\\$1");
}

export function cite(paper: Paper, format: CiteFormat): string {
  const url = link(paper);
  if (format === "apa") {
    const authors = apaAuthors(paper);
    return `${authors ? `${sentenceEnd(authors)} ` : ""}(${paper.year}). ${sentenceEnd(paper.title)} ${VENUE} (CCN ${paper.year}).${url ? ` ${url}` : ""}`;
  }
  if (format === "bibtex") {
    const fields: [string, string][] = [
      ["title", `{${bibtexEscape(paper.title)}}`],
      ["author", paper.authors.map((author) => { const { given, family } = splitName(author.name); return given.length ? `${family}, ${given.join(" ")}` : family; }).join(" and ")],
      ["booktitle", `${VENUE} (CCN ${paper.year})`],
      ["year", String(paper.year)],
      ...(paper.doi ? [["doi", paper.doi] as [string, string]] : []),
      ...(url ? [["url", url] as [string, string]] : []),
    ];
    return `@inproceedings{${citationKey(paper)},\n${fields.map(([name, value]) => `  ${name} = {${name === "url" || name === "doi" || name === "title" ? value : bibtexEscape(value)}}`).join(",\n")}\n}`;
  }
  return [
    "TY  - CPAPER",
    `TI  - ${paper.title}`,
    ...paper.authors.map((author) => { const { given, family } = splitName(author.name); return `AU  - ${given.length ? `${family}, ${given.join(" ")}` : family}`; }),
    `PY  - ${paper.year}`,
    `T2  - ${VENUE} (CCN ${paper.year})`,
    ...(paper.doi ? [`DO  - ${paper.doi}`] : []),
    ...(url ? [`UR  - ${url}`] : []),
    "ER  - ",
  ].join("\n");
}
