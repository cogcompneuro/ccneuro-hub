import Link from "@/app/components/SiteLink";
import GlassTrack from "./GlassTrack";

/** Numbered pagination with first/last pages, neighbours and ellipses. */
export default function Pagination({ current, total, href, label }: { current: number; total: number; href: (page: number) => string; label: string }) {
  if (total <= 1) return null;
  const items: (number | "gap")[] = [];
  for (let page = 1; page <= total; page += 1) {
    if (page === 1 || page === total || Math.abs(page - current) <= 1) items.push(page);
    else if (items.at(-1) !== "gap") items.push("gap");
  }
  return <GlassTrack as="nav" className="pagination-bar" label={label}>
    {current > 1 ? <Link href={href(current - 1)} rel="prev">← <span className="sr-only">Previous page</span></Link> : <span aria-hidden="true" className="disabled">←</span>}
    {items.map((item, index) => item === "gap"
      ? <span key={`gap-${index}`} aria-hidden="true">…</span>
      : <Link key={item} href={href(item)} aria-current={item === current ? "page" : undefined}>{item}</Link>)}
    {current < total ? <Link href={href(current + 1)} rel="next"><span className="sr-only">Next page</span> →</Link> : <span aria-hidden="true" className="disabled">→</span>}
  </GlassTrack>;
}
