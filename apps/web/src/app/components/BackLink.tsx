"use client";

import { useEffect, useState } from "react";
import Link from "@/app/components/SiteLink";
import { usePathname, useRouter } from "next/navigation";

const DEPTH_KEY = "ccn-nav-depth";

function readDepth() {
  try { return Number(sessionStorage.getItem(DEPTH_KEY)) || 0; } catch { return 0; }
}

/**
 * Counts page changes within this tab, so a back link knows whether there is a page of ours to
 * return to. (document.referrer can't tell: client-side navigation never updates it.)
 */
export function NavigationDepth() {
  const pathname = usePathname();
  useEffect(() => {
    try { sessionStorage.setItem(DEPTH_KEY, String(readDepth() + 1)); } catch { /* storage blocked: links stay plain */ }
  }, [pathname]);
  return null;
}

/**
 * "Back" that returns to the exact list the reader came from (filters, page and scroll intact) when
 * they arrived from within the site; otherwise a plain link to the section.
 */
export default function BackLink({ href, label }: { href: string; label: string }) {
  const router = useRouter();
  const [inSite, setInSite] = useState(false);
  // Read after NavigationDepth has counted this page, which runs in the same commit.
  useEffect(() => { setInSite(readDepth() > 1 && window.history.length > 1); }, []);
  return <Link className="back-link" href={href} onClick={(event) => {
    if (!inSite || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    router.back();
  }}>
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>{inSite ? "Back" : label}
  </Link>;
}
