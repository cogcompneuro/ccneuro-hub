import type { CSSProperties } from "react";
import Link from "@/app/components/SiteLink";
import type { PersonEntry } from "@/lib/search";
import { shortTheme } from "@/lib/taxonomy";
import ResearcherAvatar from "./ResearcherAvatar";

/** One person in a people grid: who, where, what they mostly work on, and a detail (paper count, or why they matched). */
export default function PersonRow({ person, color, detail }: { person: PersonEntry; color: string; detail: string }) {
  const theme = person.themes[0]?.[0];
  return <li>
    <ResearcherAvatar name={person.name}/>
    <div>
      <Link href={`/researchers/${person.id}`}>{person.name}</Link>
      {person.affiliations[0] && <small>{person.affiliations[0]}</small>}
      <p>
        {theme && <><i className="chip-dot" style={{ "--chip-color": color } as CSSProperties} aria-hidden="true"/>{shortTheme(theme)}<span aria-hidden="true"> · </span></>}
        {detail}
      </p>
    </div>
  </li>;
}
