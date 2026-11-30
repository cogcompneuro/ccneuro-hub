import { openDeadlines, upcomingMeeting } from "@/lib/data";

const dayMonth = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const utc = (iso: string) => new Date(`${iso}T12:00:00Z`);

/**
 * Upcoming paper deadlines as a compact navy card beside the page title, sized to the title block.
 * Renders nothing once every deadline has passed.
 */
export default function SubmissionDeadlines() {
  const deadlines = openDeadlines("paper");
  if (!upcomingMeeting || !deadlines.length) return null;
  const { name, place, url } = upcomingMeeting;
  return <a className="deadline-card" href={url} target="_blank" rel="noreferrer">
    <span className="deadline-card-head">Submit to {name} · {place}<span aria-hidden="true"> ↗</span><span className="sr-only"> (ccneuro.org, new tab)</span></span>
    <ol>{deadlines.map((item) => <li key={item.date}>
      <time dateTime={item.date}>{dayMonth.format(utc(item.date))}</time>
      <span>{item.label}</span>
    </li>)}</ol>
    <small>End of day, anywhere on Earth</small>
  </a>;
}
