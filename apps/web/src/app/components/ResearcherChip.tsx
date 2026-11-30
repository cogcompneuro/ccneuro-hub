import Link from "@/app/components/SiteLink";
import ResearcherAvatar from "./ResearcherAvatar";

export default function ResearcherChip({ id, name, meta }: { id: string; name: string; meta?: string }) {
  return <Link className="person-chip" href={`/researchers/${id}`}>
    <ResearcherAvatar name={name}/>
    <span className="person-chip-text"><strong>{name}</strong>{meta && <small>{meta}</small>}</span>
  </Link>;
}
