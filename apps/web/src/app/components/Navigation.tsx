"use client";

import Link from "@/app/components/SiteLink";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { SIDEBAR_KEY as STORAGE_KEY, THEME_KEY } from "@/lib/boot";
import { useLibrary } from "@/lib/library";
import ccnLogo from "@/assets/ccn-logo.svg";

/**
 * SPARC (Scholar Networks, Paper Sharing, Academic Exchange, Resource Learning, Career Development)
 * groups the menu, but pages lead: each pillar is one letter on a thin rail beside its pages, so the
 * rail spells S·P·A·R·C top to bottom and lights the letter of the section you are in.
 */
type PillarGroup = {
  id: string;
  label: string;
  items: { href: string; label: string }[];
};

const pillarGroups: PillarGroup[] = [
  {
    id: "scholar-networks",
    label: "Scholar Networks",
    items: [
      { href: "/researchers", label: "People" },
      { href: "/map", label: "Research map" },
    ],
  },
  {
    id: "paper-sharing",
    label: "Paper Sharing",
    items: [
      { href: "/papers", label: "Papers" },
      { href: "/topics", label: "Topics" },
      { href: "/trends", label: "Field trends" },
    ],
  },
  {
    id: "academic-exchange",
    label: "Academic Exchange",
    items: [
      { href: "/talks", label: "Talks" },
      { href: "/gacs", label: "GACs" },
    ],
  },
  {
    id: "resource-learning",
    label: "Resource Learning",
    items: [
      { href: "/resources", label: "Resources" },
    ],
  },
  {
    id: "career-development",
    label: "Career Development",
    items: [
      { href: "/careers", label: "Careers" },
    ],
  },
];
/** The next meeting, as the layout passes it in (the archive itself stays on the server). */
export type SidebarMeeting = { name: string; place: string; start: string; end: string; url: string; deadlines: string[] } | null;
/** Docked sidebar on wide screens; below this it is a drawer opened from the menu button. */
const DOCK_QUERY = "(min-width: 1100px)";

function NavIcon({ name }: { name: string }) {
  const paths: Record<string, React.ReactNode> = {
    "/search": <><circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/></>,
    "/papers": <><path d="M7 3.5h7l4 4v13H7z"/><path d="M14 3.5v4h4M10 12h5M10 15.5h5"/></>,
    "/topics": <><path d="M4 7.5 12 4l8 3.5-8 3.5z"/><path d="m4 12 8 3.5 8-3.5M4 16.5 12 20l8-3.5"/></>,
    "/researchers": <><circle cx="9" cy="8" r="3"/><circle cx="16.5" cy="9" r="2.3"/><path d="M3.8 19c.5-4 2.3-6 5.2-6s4.7 2 5.2 6m.4-5.1c3.1-.2 4.9 1.4 5.4 4.5"/></>,
    "/talks": <><rect x="3.5" y="5" width="17" height="12" rx="2.5"/><path d="m10.5 8.6 4 2.4-4 2.4zM8 20h8"/></>,
    "/gacs": <><path d="M3.5 5h9.5v7H8l-3 2.5V12H3.5z"/><path d="M15.5 9h5v7H19v2.5L16 16h-5v-2"/></>,
    "/map": <><path d="m3.5 6 5.5-2 6 2 5.5-2v14L15 20l-6-2-5.5 2zM9 4v14m6-12v14"/><path d="M12 14s2.5-2.5 2.5-4.5a2.5 2.5 0 1 0-5 0c0 2 2.5 4.5 2.5 4.5Z"/><circle cx="12" cy="9.5" r=".6"/></>,
    "/trends": <path d="M4 18V6m0 12h16M7 15l3-4 3 2 5-7"/>,
    "/saved": <path d="M6.5 3.5h11v17L12 17l-5.5 3.5z"/>,
    "/resources": <><path d="M4 8.5 12 4l8 4.5v7L12 20l-8-4.5z"/><path d="m4 8.5 8 4.5 8-4.5M12 13v7"/></>,
    "/careers": <><path d="M8 4.5h12v16H8zM5 7.5H4v13h12v-1"/><path d="M11 9h6m-6 3.5h6m-6 3.5h4"/></>,
  };
  return <svg className="nav-icon" viewBox="0 0 24 24" aria-hidden="true">{paths[name] ?? paths["/trends"]}</svg>;
}

/** A sidebar panel with a chevron: pointing in to collapse, out to expand. */
function PanelIcon({ expand = false }: { expand?: boolean }) {
  return <svg className="nav-icon" viewBox="0 0 24 24" aria-hidden="true">
    <rect x="3.5" y="4.5" width="17" height="15" rx="3"/><path d="M9.5 4.5v15"/>
    <path d={expand ? "m13.5 9.5 2.5 2.5-2.5 2.5" : "m16 9.5-2.5 2.5 2.5 2.5"}/>
  </svg>;
}

function MenuIcon() {
  return <svg className="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>;
}

function CloseIcon() {
  return <svg className="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>;
}

/** CCN's official logo, the three circles; the sidebar and the narrow top bar show it alone, and the home page spells out "CCN Hub". */
function BrandMark() {
  return <img className="sidebar-mark" src={ccnLogo.src} alt="" width={40} height={38}/>;
}

function ThemeIcon({ dark }: { dark: boolean }) {
  return <svg className="nav-icon" viewBox="0 0 24 24" aria-hidden="true">{dark
    ? <><circle cx="12" cy="12" r="4"/><path d="M12 3v2m0 14v2M3 12h2m14 0h2M5.6 5.6l1.4 1.4m10 10 1.4 1.4M5.6 18.4 7 17m10-10 1.4-1.4"/></>
    : <path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10Z"/>}</svg>;
}

function pageSearchField() {
  return document.querySelector<HTMLInputElement>(".home-search-field input, .search-field input[type=search]");
}

function useCurrentPage(): (href: string) => "page" | "location" | undefined {
  const pathname = usePathname();
  return (href: string) => pathname === href ? "page" : pathname.startsWith(href + "/") ? "location" : undefined;
}

const dayMonth = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const utc = (iso: string) => new Date(`${iso}T12:00:00Z`);

/**
 * The next meeting in CCN's dark grey, like the home page and Papers deadline cards; the whole card links
 * to ccneuro.org. It hides itself once the meeting is over (checked after load, so between builds too).
 */
function MeetingCard({ meeting }: { meeting: NonNullable<SidebarMeeting> }) {
  const [over, setOver] = useState(false);
  // Meetings end at end of day Anywhere on Earth (UTC−12).
  useEffect(() => { setOver(new Date(`${meeting.end}T23:59:59-12:00`).getTime() < Date.now()); }, [meeting.end]);
  if (over) return null;
  const [from, to] = [utc(meeting.start), utc(meeting.end)];
  const days = from.getUTCMonth() === to.getUTCMonth() ? `${dayMonth.format(from)}–${to.getUTCDate()}` : `${dayMonth.format(from)} – ${dayMonth.format(to)}`;
  return <a className="sidebar-meeting" href={meeting.url} target="_blank" rel="noreferrer">
    <span className="sidebar-meeting-kicker">Next meeting</span>
    <strong>{meeting.name}</strong>
    <span>{meeting.place} · {days}</span>
    <span className="sr-only"> (ccneuro.org, new tab)</span>
  </a>;
}

/**
 * The current-page marker: one pill that slides to whichever link is current. It is measured only
 * when the page or the sidebar's size changes; hovering is a plain tint on the link itself, so the
 * marker never has to chase the pointer.
 */
function useCurrentMarker(deps: unknown[]) {
  const list = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ top: number; left: number; width: number; height: number } | null>(null);
  const [ready, setReady] = useState(false);
  const measure = useCallback(() => {
    const container = list.current;
    const current = container?.querySelector<HTMLElement>("a[aria-current]");
    if (!container || !current) { setBox(null); return; }
    const outer = container.getBoundingClientRect(), inner = current.getBoundingClientRect();
    setBox({ top: inner.top - outer.top, left: inner.left - outer.left, width: inner.width, height: inner.height });
  }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(measure, deps);
  useEffect(() => {
    const container = list.current;
    if (!container) return;
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    return () => observer.disconnect();
  }, [measure]);
  // Appear in place on first paint; slide only between later pages.
  useEffect(() => { if (box && !ready) { const frame = requestAnimationFrame(() => setReady(true)); return () => cancelAnimationFrame(frame); } }, [box, ready]);
  const marker = <span className={`nav-marker${ready ? " is-ready" : ""}`} aria-hidden="true"
    style={box ? { transform: `translate(${box.left}px, ${box.top}px)`, width: box.width, height: box.height } : { opacity: 0 }}/>;
  return { list, marker };
}

/**
 * Site navigation. On wide screens a frosted sidebar docks on the left; the panel button
 * beside the logo collapses it to an icon rail (remembered per browser), where the logo
 * turns into an expand button on hover. Below that width it is a drawer opened from the
 * menu button in a slim top bar. The logo always goes home.
 */
export default function Sidebar({ meeting = null }: { meeting?: SidebarMeeting }) {
  const pathname = usePathname();
  const currentPage = useCurrentPage();
  const saved = useLibrary().length;
  const router = useRouter();
  const focusSearch = useRef(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const expandRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLButtonElement>(null);
  const [docked, setDocked] = useState(true);
  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [dark, setDark] = useState(false);
  const open = docked ? !collapsed : drawerOpen;

  useEffect(() => { setDark(document.documentElement.dataset.theme === "dark"); }, []);
  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    if (next) document.documentElement.dataset.theme = "dark"; else delete document.documentElement.dataset.theme;
    try { localStorage.setItem(THEME_KEY, next ? "dark" : "light"); } catch { /* preference just isn't remembered */ }
  };
  useEffect(() => {
    const query = window.matchMedia(DOCK_QUERY);
    const sync = () => { setDocked(query.matches); setDrawerOpen(false); };
    sync();
    setCollapsed(document.documentElement.dataset.sidebar === "collapsed");
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);
  useEffect(() => { setDrawerOpen(false); }, [pathname]);
  useEffect(() => {
    if (drawerOpen) document.documentElement.dataset.drawer = "open"; else delete document.documentElement.dataset.drawer;
  }, [drawerOpen]);

  const moving = useRef<number | undefined>(undefined);
  const setCollapsedState = useCallback((next: boolean) => {
    setCollapsed(next);
    // While the width animates, labels and the current-page pill stay hidden (html[data-sidebar-moving] in
    // system.css), so nothing shows half-squeezed; they fade back once it settles.
    const root = document.documentElement;
    root.dataset.sidebarMoving = "";
    window.clearTimeout(moving.current);
    moving.current = window.setTimeout(() => { delete root.dataset.sidebarMoving; }, 340);
    if (next) root.dataset.sidebar = "collapsed"; else delete root.dataset.sidebar;
    try { localStorage.setItem(STORAGE_KEY, next ? "collapsed" : "open"); } catch { /* preference just isn't remembered */ }
  }, []);
  // Move focus to the control that replaces the one just pressed, so keyboard users never lose their place.
  const closeDrawer = useCallback(() => { setDrawerOpen(false); menuRef.current?.focus(); }, []);
  const collapse = () => {
    if (docked) { setCollapsedState(true); requestAnimationFrame(() => expandRef.current?.focus()); }
    else closeDrawer();
  };
  const expand = () => { setCollapsedState(false); requestAnimationFrame(() => toggleRef.current?.focus()); };
  const openDrawer = () => { setDrawerOpen(true); requestAnimationFrame(() => toggleRef.current?.focus()); };

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement;
      const typing = target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
      // "/" focuses the page's search field (home, search) or opens the search page.
      if (event.key === "/" && !typing) {
        event.preventDefault();
        const field = pageSearchField();
        if (field) field.focus(); else { focusSearch.current = true; router.push("/search"); }
      }
      if (event.key === "Escape" && drawerOpen) closeDrawer();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [closeDrawer, drawerOpen, router]);
  useEffect(() => {
    if (!focusSearch.current || pathname !== "/search") return;
    focusSearch.current = false;
    requestAnimationFrame(() => pageSearchField()?.focus());
  }, [pathname]);

  const { list, marker } = useCurrentMarker([pathname, collapsed, docked, drawerOpen]);
  const collapseLabel = docked ? "Collapse sidebar" : "Close menu";
  const toggle = <button ref={toggleRef} className="sidebar-icon-button sidebar-collapse" type="button" onClick={collapse} aria-expanded={open} aria-controls="app-sidebar" aria-label={collapseLabel} title={collapseLabel}>
    {docked ? <PanelIcon/> : <CloseIcon/>}
  </button>;
  const item = (href: string, text: string, extra?: React.ReactNode, note?: string) =>
    <Link key={href} href={href} aria-label={note ? `${text} (${note})` : text} aria-current={currentPage(href)} title={text}>
      <NavIcon name={href}/><span className="nav-label">{text}</span>{extra}
    </Link>;

  return <>
    <div className="topbar">
      <button ref={menuRef} className="sidebar-icon-button" type="button" onClick={openDrawer} aria-expanded={drawerOpen} aria-controls="app-sidebar" aria-label="Open menu" title="Open menu">
        <MenuIcon/>
      </button>
      <Link className="sidebar-brand" href="/" aria-label="CCN Hub home"><BrandMark/></Link>
      <Link className="sidebar-icon-button topbar-search" href="/search" aria-label="Search"><NavIcon name="/search"/></Link>
    </div>
    <button className="sidebar-scrim" type="button" tabIndex={-1} aria-hidden="true" onClick={() => setDrawerOpen(false)}/>
    <aside id="app-sidebar" className="app-sidebar" aria-label="Site">
      <div className="sidebar-head">
        <Link className="sidebar-brand" href="/" aria-label="CCN Hub home" title="Home"><BrandMark/></Link>
        {/* Collapse (docked) or close (drawer) sits in the top corner, where the rail's expand button also is. */}
        {toggle}
        {/* Icon rail only: the logo, which turns into an expand control on hover or focus. */}
        <button ref={expandRef} className="sidebar-expand" type="button" onClick={expand} aria-expanded={false} aria-controls="app-sidebar" aria-label="Expand sidebar" title="Expand sidebar">
          <BrandMark/><PanelIcon expand/>
        </button>
      </div>
      <nav className="sidebar-scroll" aria-label="Main navigation">
        <div className="sidebar-tools">
          {/* Two buttons of equal width: they open pages, so neither pretends to be a text field. */}
          <Link className="sidebar-tool" href="/search" aria-current={currentPage("/search")} title="Search (press /)">
            <NavIcon name="/search"/><span className="nav-label">Search</span>
          </Link>
          <Link className="sidebar-tool" href="/saved" aria-current={currentPage("/saved")} aria-label={saved ? `Saved (${saved})` : "Saved"} title="Saved">
            <NavIcon name="/saved"/><span className="nav-label">Saved</span>{saved > 0 && <small className="nav-count">{saved}</small>}
          </Link>
        </div>
        <div className="sidebar-nav" ref={list}>
          {marker}
          {pillarGroups.map((group) => {
            const here = group.items.some(({ href }) => currentPage(href));
            return <div className={`nav-group${here ? " is-here" : ""}`} key={group.id} role="group" aria-label={group.label}>
              <span className="nav-letter" style={{ gridRow: `1 / span ${group.items.length}` }} title={group.label} aria-hidden="true"><b>{group.label[0]}</b></span>
              {group.items.map(({ href, label }) => item(href, label))}
            </div>;
          })}
        </div>
        {meeting && <MeetingCard meeting={meeting}/>}
      </nav>
      <div className="sidebar-foot">
        <Link className="sidebar-about" href="/about" aria-current={currentPage("/about")}>About &amp; data methods</Link>
        <button className="sidebar-icon-button theme-toggle" type="button" onClick={toggleTheme} aria-pressed={dark}
          aria-label={dark ? "Switch to light mode" : "Switch to dark mode"} title={dark ? "Light mode" : "Dark mode"}><ThemeIcon dark={dark}/></button>
      </div>
    </aside>
  </>;
}
