import type { ReactNode } from "react";

type GlassPanelProps = {
  title?: string;
  level?: 2 | 3;
  /** Optional link or control shown beside the heading. */
  action?: ReactNode;
  className?: string;
  children: ReactNode;
};

export default function GlassPanel({ title, level = 2, action, className, children }: GlassPanelProps) {
  const Heading = level === 2 ? "h2" : "h3";
  return <section className={`glass-panel${className ? ` ${className}` : ""}`}>
    {title && <div className="panel-head"><Heading className="panel-title">{title}</Heading>{action}</div>}
    {children}
  </section>;
}
