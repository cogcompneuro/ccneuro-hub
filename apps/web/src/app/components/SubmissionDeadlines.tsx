import { openDeadlines, upcomingMeeting } from "@/lib/data";

const dayMonth = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const utc = (iso: string) => new Date(`${iso}T12:00:00Z`);

/**
 * The next CCN meeting's next open deadline as a slim pill in a page's head: paper deadlines on Papers, the GAC
 * call on GACs. One line in the same form on both pages, linking to the call; later deadlines are in its tooltip.
 * Renders nothing once those deadlines have passed.
 */
export default function SubmissionDeadlines({ kind = "paper" }: { kind?: "paper" | "gac" }) {
  const deadlines = openDeadlines(kind);
  if (!upcomingMeeting || !deadlines.length) return null;
  const { name, place, url, gacCallUrl } = upcomingMeeting;
  const [next, ...later] = deadlines;
  const all = deadlines.map((item) => `${dayMonth.format(utc(item.date))}: ${item.label}`).join("\n");
  return <a className="deadline-pill" href={kind === "gac" ? gacCallUrl : url} target="_blank" rel="noreferrer"
    title={`${name} deadlines, end of day anywhere on Earth:\n${all}`}>
    <span className="deadline-pill-meeting"><strong>{name}</strong> · {place}</span>
    <span className="deadline-pill-next">Next deadline <time dateTime={next.date}>{dayMonth.format(utc(next.date))}</time> · {next.label}
      {later.length > 0 && <span className="sr-only">; later: {later.map((item) => `${dayMonth.format(utc(item.date))}, ${item.label}`).join("; ")}</span>}</span>
    <span aria-hidden="true">↗</span><span className="sr-only"> ({kind === "gac" ? "call for proposals" : "ccneuro.org"}, new tab)</span>
  </a>;
}
