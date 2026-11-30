/** Share of each meeting's papers, drawn per meeting (missing years are not interpolated). */
export default function Sparkline({ values, color, label, width = 180, height = 44 }: {
  values: { year: number; share: number }[]; color: string; label: string; width?: number; height?: number;
}) {
  if (values.length < 2) return null;
  const max = Math.max(...values.map((value) => value.share), 0.01);
  const points = values.map((value, index) => [
    4 + index * ((width - 8) / (values.length - 1)),
    height - 4 - (value.share / max) * (height - 10),
  ]);
  const line = points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const summary = values.map((value) => `${value.year}: ${Math.round(value.share * 100)}%`).join(", ");
  return <svg className="sparkline" viewBox={`0 0 ${width} ${height}`} width={width} height={height} role="img" aria-label={`${label}. ${summary}`}>
    <polygon points={`${points[0][0]},${height} ${line} ${points.at(-1)![0]},${height}`} fill={color} opacity=".12"/>
    <polyline points={line} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round"/>
    <circle cx={points.at(-1)![0]} cy={points.at(-1)![1]} r="3" fill={color}/>
  </svg>;
}
