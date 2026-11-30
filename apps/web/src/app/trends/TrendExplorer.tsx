"use client";

import Link from "@/app/components/SiteLink";
import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import GlassTrack from "@/app/components/GlassTrack";

export type TrendSeries = { label: string; slug: string; color: string; values: { year: number; count: number; share: number }[] };
type Metric = "share" | "count";

const PAD = { top: 18, right: 18, bottom: 34, left: 46 };

function niceStep(max: number, ticks = 4) {
  const raw = max / ticks;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 2.5, 5, 10].map((step) => step * magnitude).find((step) => step >= raw) || raw;
}

/**
 * One theme at a time over every meeting, against the others in faint colour. Years sit on a
 * true time axis, so meetings missing from the index (2020–21) show as a gap, not a smooth line.
 */
const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);

/**
 * Change is the mean of the last `span` meetings minus the mean of the first, so one unusual
 * year doesn't decide a trend.
 */
export default function TrendExplorer({ series, years, span, gapNote }: { series: TrendSeries[]; years: number[]; span: number; gapNote?: string }) {
  const [selected, setSelected] = useState(series[0]?.slug || "");
  const [metric, setMetric] = useState<Metric>("share");
  const [hoverYear, setHoverYear] = useState<number | null>(null);
  const frame = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 760, height: 340 });

  useLayoutEffect(() => {
    const element = frame.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      const width = Math.round(entry.contentRect.width);
      setSize({ width, height: width < 520 ? 260 : 420 });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const value = (point: { count: number; share: number }) => metric === "share" ? point.share * 100 : point.count;
  const format = (amount: number) => metric === "share" ? `${amount.toFixed(amount < 10 ? 1 : 0)}%` : Math.round(amount).toLocaleString();
  const first = years[0], last = years.at(-1)!;
  const { width, height } = size;
  const plotWidth = width - PAD.left - PAD.right, plotHeight = height - PAD.top - PAD.bottom;
  const x = (year: number) => PAD.left + (last === first ? .5 : (year - first) / (last - first)) * plotWidth;

  const { max, ticks } = useMemo(() => {
    const top = Math.max(1, ...series.flatMap((item) => item.values.map((point) => metric === "share" ? point.share * 100 : point.count)));
    const step = niceStep(top);
    const ceiling = Math.ceil(top / step) * step;
    return { max: ceiling, ticks: Array.from({ length: Math.round(ceiling / step) + 1 }, (_, index) => index * step) };
  }, [metric, series]);
  const y = (amount: number) => PAD.top + plotHeight - amount / max * plotHeight;

  // Solid segments between consecutive meetings; dashed across years with no indexed meeting.
  const paths = (item: TrendSeries) => {
    let solid = "", dashed = "";
    item.values.forEach((point, index) => {
      const here = `${x(point.year).toFixed(1)} ${y(value(point)).toFixed(1)}`;
      if (!index) { solid += `M ${here}`; return; }
      const previous = item.values[index - 1];
      const from = `${x(previous.year).toFixed(1)} ${y(value(previous)).toFixed(1)}`;
      if (point.year - previous.year > 1) { dashed += `M ${from} L ${here} `; solid += ` M ${here}`; } else solid += ` L ${here}`;
    });
    return { solid, dashed };
  };
  const gaps = years.slice(1).flatMap((year, index) => year - years[index] > 1 ? [{ from: years[index], to: year }] : []);

  const active = series.find((item) => item.slug === selected) || series[0];
  const latest = active.values.at(-1)!, start = active.values[0];
  const peak = active.values.reduce((best, point) => value(point) > value(best) ? point : best, start);
  const delta = mean(active.values.slice(-span).map(value)) - mean(active.values.slice(0, span).map(value));
  const since = `${years[0]}–${String(years[span - 1]).slice(2)}`;
  const shown = hoverYear === null ? null : active.values.find((point) => point.year === hoverYear) || null;
  const ranked = useMemo(() => [...series].sort((a, b) => (metric === "share" ? b.values.at(-1)!.share - a.values.at(-1)!.share : b.values.at(-1)!.count - a.values.at(-1)!.count)), [metric, series]);

  const track = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const pointer = event.clientX - box.left;
    const nearest = years.reduce((best, year) => Math.abs(x(year) - pointer) < Math.abs(x(best) - pointer) ? year : best, years[0]);
    setHoverYear(nearest);
  };
  const { solid, dashed } = paths(active);

  return <section className="trends-explorer glass-panel" style={{ "--trend-color": active.color } as CSSProperties} aria-labelledby="trends-explorer-title">
    <div className="trends-explorer-head">
      <div className="trends-explorer-title">
        <p className="panel-title">Theme over time</p>
        <h2 id="trends-explorer-title"><i className="chip-dot" aria-hidden="true"/><Link href={`/topics/${active.slug}`}>{active.label}</Link></h2>
      </div>
      <dl className="trends-figures">
        <div><dt>{shown ? `CCN ${shown.year}` : `Latest · ${latest.year}`}</dt><dd>{format(value(shown || latest))}</dd></div>
        <div><dt>Change vs {since}</dt><dd className={delta >= 0 ? "is-up" : "is-down"}>{delta >= 0 ? "+" : "−"}{format(Math.abs(delta)).replace("%", metric === "share" ? " pts" : "")}</dd></div>
        <div><dt>Peak</dt><dd>{format(value(peak))}<small>{peak.year}</small></dd></div>
      </dl>
      <GlassTrack className="segmented segmented-small" label="Measure">
        <button type="button" className={metric === "share" ? "active" : ""} aria-pressed={metric === "share"} onClick={() => setMetric("share")}>Share of meeting</button>
        <button type="button" className={metric === "count" ? "active" : ""} aria-pressed={metric === "count"} onClick={() => setMetric("count")}>Papers</button>
      </GlassTrack>
    </div>

    <div className="trends-explorer-body">
      <div className="trends-chart" ref={frame}>
        <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-labelledby="trends-chart-desc"
          onPointerMove={track} onPointerLeave={() => setHoverYear(null)}>
          <desc id="trends-chart-desc">{active.label}, {metric === "share" ? "share of each meeting's papers" : "papers per meeting"}: {active.values.map((point) => `${point.year} ${format(value(point))}`).join(", ")}.</desc>
          <defs>
            <linearGradient id="trends-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={active.color} stopOpacity=".22"/><stop offset="1" stopColor={active.color} stopOpacity="0"/></linearGradient>
          </defs>
          {gaps.map((gap) => <g key={gap.from} className="trends-gap">
            <rect x={x(gap.from) + 10} y={PAD.top} width={Math.max(0, x(gap.to) - x(gap.from) - 20)} height={plotHeight} rx="10"><title>{gapNote}</title></rect>
            {x(gap.to) - x(gap.from) > 100 && <text x={(x(gap.from) + x(gap.to)) / 2} y={PAD.top + 16} textAnchor="middle">no paper track</text>}
          </g>)}
          {ticks.map((tick) => <g key={tick} className="trends-grid">
            <line x1={PAD.left} x2={width - PAD.right} y1={y(tick)} y2={y(tick)}/>
            <text x={PAD.left - 10} y={y(tick) + 4} textAnchor="end">{metric === "share" ? `${tick}%` : tick.toLocaleString()}</text>
          </g>)}
          {years.map((year) => <text key={year} className={`trends-year${hoverYear === year ? " is-current" : ""}`} x={x(year)} y={height - 10} textAnchor="middle">{width < 520 ? `’${String(year).slice(2)}` : year}</text>)}
          {series.filter((item) => item.slug !== active.slug).map((item) => { const line = paths(item); return <path key={item.slug} className="trends-ghost" stroke={item.color} d={line.solid}/>; })}
          {solid.split(" M ").map((part, index) => {
            const segment = index ? `M ${part}` : part;
            const coords = segment.slice(2).split(" L ").map((pair) => pair.split(" ").map(Number));
            if (coords.length < 2) return null;
            return <path key={index} className="trends-area" d={`${segment} L ${coords.at(-1)![0]} ${PAD.top + plotHeight} L ${coords[0][0]} ${PAD.top + plotHeight} Z`} fill="url(#trends-fill)"/>;
          })}
          <g className="trends-active" stroke={active.color}><path key={`${active.slug}-${metric}`} className="trends-line" d={solid} pathLength={1}/><path d={dashed} strokeDasharray="3 5"/></g>
          {active.values.map((point) => <circle key={point.year} className={`trends-point${hoverYear === point.year ? " is-current" : ""}`} cx={x(point.year)} cy={y(value(point))} r={hoverYear === point.year ? 6 : 3.5} fill={active.color}/>)}
          {shown && <line className="trends-guide" x1={x(shown.year)} x2={x(shown.year)} y1={PAD.top} y2={PAD.top + plotHeight}/>}
        </svg>
      </div>

      <GlassTrack as="ul" className="trends-legend" label="Themes, ranked by latest meeting">
        {ranked.map((item) => {
          const end = item.values.at(-1)!;
          return <li key={item.slug} style={{ "--chip-color": item.color } as CSSProperties}>
            <button type="button" className={item.slug === selected ? "active" : ""} aria-pressed={item.slug === selected}
              onClick={() => setSelected(item.slug)}>
              <i className="chip-dot" aria-hidden="true"/><span>{item.label}</span><small>{format(value(end))}</small>
            </button>
          </li>;
        })}
      </GlassTrack>
    </div>
  </section>;
}
