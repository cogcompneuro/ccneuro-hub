import { meetingGrowth, meetingsWithoutPapers, years } from "@/lib/data";
import { themeTopics, topicYearShares } from "@/lib/discovery";
import TrendExplorer, { type TrendSeries } from "./TrendExplorer";

// Change compares the first and last two meetings, so one unusual year doesn't decide a trend.
const WINDOW = 2;
const short = (year: number) => `’${String(year).slice(2)}`;

type Growth = (typeof meetingGrowth)[number];
type Measure = { key: keyof Omit<Growth, "year">; label: string; format: (value: number) => string };
const measures: Measure[] = [
  { key: "papers", label: "Papers", format: (value) => value.toLocaleString() },
  { key: "authors", label: "Authors", format: (value) => value.toLocaleString() },
  { key: "newcomers", label: "First-time authors", format: (value) => value.toLocaleString() },
  { key: "teamSize", label: "Authors per paper", format: (value) => value.toFixed(1) },
];

/** One bar per calendar year, so meetings without papers show as marked gaps. */
function GrowthBars({ measure }: { measure: Measure }) {
  const span = Array.from({ length: years.at(-1)! - years[0] + 1 }, (_, index) => years[0] + index);
  const byYear = new Map(meetingGrowth.map((item) => [item.year, item[measure.key]]));
  const largest = Math.max(...byYear.values());
  return <ol className="growth-bars">{span.map((year) => {
    const value = byYear.get(year);
    return value === undefined
      ? <li key={year} className="is-gap" title={`CCN ${year}: ${meetingsWithoutPapers[year] || "not indexed"}`}><i/><span>{short(year)}</span></li>
      : <li key={year} title={`CCN ${year}: ${measure.format(value)}`}><i style={{ height: `${Math.max(4, value / largest * 100)}%` }}/><span>{short(year)}</span></li>;
  })}</ol>;
}

export default function Trends() {
  const series: TrendSeries[] = themeTopics.map((topic) => ({ label: topic.label, slug: topic.slug, color: topic.color, values: topicYearShares(topic) }));
  const first = meetingGrowth[0], latest = meetingGrowth.at(-1)!;
  const gapYears = Object.keys(meetingsWithoutPapers).map(Number).filter((year) => year > years[0] && year < years.at(-1)!);
  const gapNote = gapYears.map((year) => `${year}: ${meetingsWithoutPapers[year]}.`).join(" ");

  return <div className="shell page-section trends-page">
    <div className="page-head">
      <header className="page-intro">
        <h1>Field trends</h1>
        <p>How CCN and its themes have changed across {years.length} meetings.</p>
      </header>
    </div>

    <section className="glass-panel growth-panel" aria-labelledby="growth-heading">
      <div className="panel-head"><h2 className="panel-title" id="growth-heading">CCN over the years</h2><span className="growth-range">{years[0]}–{years.at(-1)}</span></div>
      <div className="growth-grid">{measures.map((measure) => {
        const ratio = latest[measure.key] / Math.max(1e-9, first[measure.key]);
        return <div key={measure.key} className="growth-measure">
          <p className="growth-label">{measure.label}</p>
          <strong>{measure.format(latest[measure.key])}</strong>
          <small>in {latest.year} · {ratio >= 1.05 ? `${ratio.toFixed(1)}× ${first.year}` : `${measure.format(first[measure.key])} in ${first.year}`}</small>
          <GrowthBars measure={measure}/>
        </div>;
      })}</div>
      {gapNote && <p className="panel-note">{gapNote}</p>}
    </section>

    <TrendExplorer series={series} years={years} span={WINDOW} gapNote={gapNote}/>
  </div>;
}
