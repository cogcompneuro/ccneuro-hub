"use client";

import { useEffect, useId, useRef, useState } from "react";
import GlassTrack from "./GlassTrack";
import type { CiteFormat } from "@/lib/cite";

const FORMATS: { id: CiteFormat; label: string; file?: string; type?: string }[] = [
  { id: "apa", label: "APA" },
  { id: "bibtex", label: "BibTeX", file: "bib", type: "application/x-bibtex" },
  { id: "ris", label: "RIS", file: "ris", type: "application/x-research-info-systems" },
];

/** "Cite" toggle for a paper page: the citation in each format, ready to copy or download. Strings are built on the server. */
export default function CiteButton({ citations, fileName }: { citations: Record<CiteFormat, string>; fileName: string }) {
  const [open, setOpen] = useState(false);
  const [format, setFormat] = useState<CiteFormat>("apa");
  const [copied, setCopied] = useState(false);
  const panelId = useId();
  const textRef = useRef<HTMLPreElement>(null);
  const current = FORMATS.find((item) => item.id === format)!;

  useEffect(() => { setCopied(false); }, [format, open]);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function copy() {
    try { await navigator.clipboard.writeText(citations[format]); setCopied(true); }
    catch {
      // Clipboard can be blocked (insecure context, permissions); select the text so it can be copied by hand.
      const range = document.createRange();
      if (textRef.current) { range.selectNodeContents(textRef.current); window.getSelection()?.removeAllRanges(); window.getSelection()?.addRange(range); }
    }
  }

  function download() {
    if (!current.file) return;
    const url = URL.createObjectURL(new Blob([`${citations[format]}\n`], { type: current.type }));
    const anchor = Object.assign(document.createElement("a"), { href: url, download: `${fileName}.${current.file}` });
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return <>
    <button className={`save-button cite-button${open ? " saved" : ""}`} type="button" onClick={() => setOpen((value) => !value)} aria-expanded={open} aria-controls={panelId}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 17c2.2-.4 3.5-2 3.5-4.5V7H5v5.5h2.6M13.5 17c2.2-.4 3.5-2 3.5-4.5V7h-3.5v5.5h2.6"/></svg><span>Cite</span>
    </button>
    {open && <div className="cite-panel" id={panelId} role="region" aria-label="Cite this paper">
      <div className="cite-head">
        <GlassTrack className="segmented segmented-small" label="Citation format">
          {FORMATS.map((item) => <button key={item.id} type="button" className={item.id === format ? "active" : undefined} aria-pressed={item.id === format} onClick={() => setFormat(item.id)}>{item.label}</button>)}
        </GlassTrack>
        <div className="cite-actions">
          {current.file && <button type="button" className="save-button" onClick={download}>Download .{current.file}</button>}
          <button type="button" className={`save-button${copied ? " saved" : ""}`} onClick={copy}>{copied ? "Copied" : "Copy"}</button>
        </div>
      </div>
      <pre className={`cite-text is-${format}`} ref={textRef} tabIndex={0}>{citations[format]}</pre>
      <p className="cite-note" aria-live="polite">{copied ? "Copied to clipboard." : "Built from the CCN record; check author names against the original before submitting."}</p>
    </div>}
  </>;
}
