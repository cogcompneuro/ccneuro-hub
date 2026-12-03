"use client";

import Link from "@/app/components/SiteLink";
import { withBase } from "@/lib/site";
import { spreadMarkers } from "@/lib/spread";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import GlassTrack from "@/app/components/GlassTrack";

export type MapKind = "people" | "papers";
/**
 * A dot on the map: a researcher or a paper. `links` are coauthors (people) or papers sharing
 * authors (papers); `neighbors` are the nearest dots on the map itself. Both hold indices into the node list.
 */
export type MapNodeData = {
  /** `years`: every CCN meeting the researcher had a paper at, or the paper's one meeting; ascending. */
  id: string; name: string; detail?: string | null; x: number; y: number; theme: string; weight: number; years: number[];
  /** Alignment with each theme as [index into the theme list, score 0–1]; themes left out score 0. */
  align: [number, number][];
  neighbors: number[]; links: { node: number; count: number }[];
  papers?: { id: string; title: string; year: number }[];
  authors?: { name: string; id: string | null }[];
};
/** Short labels and dense score arrays are derived here rather than sent per dot; the paper map has thousands. */
type MapNode = MapNodeData & { label: string; short: string; detail: string | null; scores: Float32Array };
/** An author on the paper map with every paper of theirs; keyed by profile id, or by name when unlinked. */
type MapAuthor = { key: string; name: string; id: string | null; nodes: MapNode[] };
type MapOption = { author: MapAuthor; node?: undefined } | { node: MapNode; author?: undefined };
type UrlState = { focus: string | null; theme: string | null; author: string | null; year: number | null };
export type MapTheme = { theme: string; slug: string };
type MapPanel = "themes" | "details";
type Camera = { x: number; y: number; zoom: number };
type Box = { left: number; top: number; right: number; bottom: number };

const COPY = {
  people: { noun: "researchers", find: "Find a person or institution", findLabel: "Find a researcher on the map", linked: "Coauthor", fresh: "Not yet a coauthor", closed: "Themes & people",
    shading: "Each researcher is shaded by how much of their CCN work is on this theme." },
  papers: { noun: "papers", find: "Find a paper or author", findLabel: "Find a paper or author on the map", linked: "Shares authors", fresh: "No shared authors yet", closed: "Themes & papers",
    shading: "Each paper is shaded by how strongly it is about this theme." },
} satisfies Record<MapKind, { noun: string; find: string; findLabel: string; linked: string; fresh: string; closed: string; shading: string }>;

const HOME: Camera = { x: 0, y: 0, zoom: 1 };
const MIN_ZOOM = .8, MAX_ZOOM = 80;
/** Closest two nearby markers may sit, centre to centre, in px (each is 22px across). */
const MARKER_GAP = 25;
/** Label stages, by zoom relative to the view that fits the whole map: none below LABELS_GRID, one per screen
 * patch (LABEL_CELL, in px) below LABELS_ALL, then every name that fits. */
const LABELS_GRID = 1.6, LABELS_ALL = 3.2;
const LABEL_CELL = { width: 220, height: 72 };
const ENTRANCE_MS = 1100, LINK_MS = 480, PULSE_MS = 1900, HOVER_MS = 160;
/** Shortened title for map labels; the full title shows on hover and in the panel. */
const shortTitle = (title: string, limit = 38) => {
  if (title.length <= limit) return title;
  const space = title.lastIndexOf(" ", limit - 1);
  return `${title.slice(0, space > limit * .6 ? space : limit - 1).replace(/[\s,:;–-]+$/, "")}…`;
};
const authorLine = (names: string[]) => names.length > 3 ? `${names.slice(0, 3).join(", ")} et al.` : names.join(", ");
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const smooth = (low: number, high: number, value: number) => { const t = clamp((value - low) / (high - low), 0, 1); return t * t * (3 - 2 * t); };
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const easeBack = (t: number) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);
const overlaps = (a: Box, b: Box) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
const fold = (value: string) => value.normalize("NFKD").replace(/\p{M}/gu, "").toLocaleLowerCase();
const authorKeyOf = (author: { name: string; id: string | null }) => author.id || `n:${fold(author.name).replace(/\s+/g, " ").trim()}`;
/** "’17–’26" where space is tight. */
const yearsTitle = (years: number[]) => `Papers at CCN ${years.join(", ")}`;
const shortSpan = (years: number[]) => years.length > 1 ? `’${String(years[0]).slice(2)}–’${String(years[years.length - 1]).slice(2)}` : String(years[0] ?? "");
/**
 * Canvas colours for each appearance; the page sets data-theme="dark" on <html> when chosen. Every dot
 * shares one colour; choosing a theme shades them along one ramp (the same for every theme), so colour
 * always means "how aligned", never "which field". The ramp matches --map-ramp in system.css.
 */
const INK = {
  light: { dot: "#2b5862", accent: "43, 88, 98", line: "rgba(43, 88, 98, .55)", rim: "#f4f2ee",
    ring: "31, 29, 27", selected: "#1f1d1b", halo: "rgba(244, 242, 238, .94)", label: "#1f1d1b",
    ramp: [[222, 215, 204], [125, 174, 163], [36, 72, 80]] },
  dark: { dot: "#a9d4ca", accent: "169, 212, 202", line: "rgba(169, 212, 202, .5)", rim: "#1a1918",
    ring: "235, 224, 202", selected: "#ebe0ca", halo: "rgba(26, 25, 24, .92)", label: "#ebe0ca",
    ramp: [[72, 67, 62], [95, 143, 133], [200, 230, 221]] },
};
/** A colour along the ramp for an alignment from 0 to 1. */
const rampColor = (ramp: number[][], t: number) => {
  const at = clamp(t, 0, 1) * (ramp.length - 1), low = Math.min(ramp.length - 2, Math.floor(at)), mix = at - low;
  return `rgb(${ramp[low].map((value, channel) => Math.round(value + (ramp[low + 1][channel] - value) * mix)).join(", ")})`;
};
/** Plain words for an alignment from 0 to 1, for hover cards and lists. */
const alignWord = (t: number) => t >= .66 ? "Strongly aligned" : t >= .33 ? "Partly aligned" : t > 0 ? "Slightly aligned" : "Not aligned";
type Ink = typeof INK.light;
const dotRadius = (node: MapNode, zoom: number) => (2.8 + Math.sqrt(node.weight) * 1.2) * clamp(Math.sqrt(zoom), 1, 1.8);

export default function ResearchMap({ kind, nodes, themes, initialFocus, initialTheme, initialAuthor = null, initialYear = null, intro }: {
  kind: MapKind; nodes: MapNodeData[]; themes: MapTheme[]; initialFocus: string | null; initialTheme: string | null;
  initialAuthor?: string | null; initialYear?: number | null; intro: string;
}) {
  const copy = COPY[kind];
  const people = useMemo(() => nodes.map((node): MapNode => {
    const scores = new Float32Array(themes.length);
    for (const [index, score] of node.align) scores[index] = score;
    return { ...node, label: shortTitle(node.name), short: shortTitle(node.name, 26), scores, detail: node.detail ?? (node.authors ? authorLine(node.authors.map((author) => author.name)) : null) };
  }), [nodes, themes.length]);
  // Shading is relative to the most aligned dot, so every theme uses the full ramp.
  const topScores = useMemo(() => themes.map((_, index) => Math.max(.01, ...people.map((person) => person.scores[index]))), [people, themes]);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cameraRef = useRef<Camera>(HOME);
  const motionRef = useRef<number | null>(null);
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const gestureRef = useRef<{ moved: boolean; startX: number; startY: number; camera: Camera; pinch?: { distance: number; zoom: number }; samples: { t: number; x: number; y: number }[] } | null>(null);
  const reducedMotion = useRef(false);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  // One panel at a time from the icon rail; none on a fresh visit, so the whole map shows.
  const [panel, setPanel] = useState<MapPanel | null>(initialFocus || initialAuthor ? "details" : initialTheme ? "themes" : null);
  const [camera, setCamera] = useState<Camera>(HOME);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(initialFocus);
  const [theme, setTheme] = useState<string | null>(initialTheme);
  const [trail, setTrail] = useState<string[]>(initialFocus ? [initialFocus] : []);
  const [query, setQuery] = useState("");
  const [resultIndex, setResultIndex] = useState(0);
  const [year, setYear] = useState<number | null>(initialYear);
  // Paper map only: every paper by one author, lit up together.
  const authors = useMemo(() => {
    const index = new Map<string, MapAuthor>();
    for (const node of people) for (const credit of node.authors || []) {
      const key = authorKeyOf(credit);
      const entry = index.get(key) || { key, name: credit.name, id: credit.id, nodes: [] };
      if (!entry.nodes.includes(node)) entry.nodes.push(node);
      index.set(key, entry);
    }
    index.forEach((entry) => entry.nodes.sort((a, b) => b.years[0] - a.years[0] || a.name.localeCompare(b.name)));
    return index;
  }, [people]);
  const [authorKey, setAuthorKey] = useState<string | null>(() => initialAuthor && authors.has(initialAuthor) ? initialAuthor : null);

  const byId = useMemo(() => new Map(people.map((person) => [person.id, person])), [people]);
  // Ties break by name for people; for papers by id, so labels are not all titles starting with "A".
  const ranked = useMemo(() => [...people].sort((a, b) => b.weight - a.weight || b.links.length - a.links.length
    || (kind === "people" ? a.name.localeCompare(b.name) : a.id.localeCompare(b.id))), [kind, people]);
  const bounds = useMemo(() => {
    const xs = people.map((person) => person.x), ys = people.map((person) => person.y);
    return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
  }, [people]);
  // Follow the light/dark toggle, which flips data-theme on <html>.
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const root = document.documentElement;
    const sync = () => setDark(root.dataset.theme === "dark");
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);
  const ink: Ink = dark ? INK.dark : INK.light;

  const selected = selectedId ? byId.get(selectedId) || null : null;
  const hovered = hoveredId ? byId.get(hoveredId) || null : null;
  const themeIndex = theme ? themes.findIndex((item) => item.slug === theme) : -1;
  const activeTheme = themeIndex >= 0 ? themes[themeIndex] : null;
  /** How aligned a dot is with the chosen theme, from 0 to 1 (0 when no theme is chosen). */
  const alignment = useCallback((person: MapNode) => themeIndex >= 0 ? person.scores[themeIndex] / topScores[themeIndex] : 0, [themeIndex, topScores]);
  const author = authorKey ? authors.get(authorKey) || null : null;
  const spotlight = useMemo(() => author ? new Set(author.nodes) : null, [author]);
  const years = useMemo(() => [...new Set(people.flatMap((person) => person.years))].sort((a, b) => a - b), [people]);
  const inYear = useCallback((person: MapNode) => year === null || person.years.includes(year), [year]);
  // With a theme chosen: most aligned first, which also decides whose names are drawn first.
  const byAlignment = useMemo(() => activeTheme ? [...ranked].sort((a, b) => alignment(b) - alignment(a)) : ranked, [activeTheme, alignment, ranked]);
  const themeMembers = useMemo(() => byAlignment.filter((person) => alignment(person) > 0 && inYear(person)).slice(0, 20), [alignment, byAlignment, inYear]);
  const shownCount = useMemo(() => people.filter(inYear).length, [inYear, people]);
  // Authors with the most papers first, then papers and people; an exact start of a name ranks higher.
  const results = useMemo((): MapOption[] => {
    const term = fold(query.trim());
    if (term.length < 2) return [];
    const starts = (name: string) => Number(fold(name).startsWith(term) || fold(name).includes(` ${term}`));
    const matchedAuthors = [...authors.values()].filter((entry) => fold(entry.name).includes(term))
      .sort((a, b) => starts(b.name) - starts(a.name) || b.nodes.length - a.nodes.length || a.name.localeCompare(b.name)).slice(0, 3);
    const matchedNodes = ranked.filter((person) => fold(`${person.name} ${person.detail || ""} ${person.authors?.map((credit) => credit.name).join(" ") || ""}`).includes(term))
      .sort((a, b) => Number(fold(b.name).startsWith(term)) - Number(fold(a.name).startsWith(term))).slice(0, 8 - matchedAuthors.length);
    return [...matchedAuthors.map((entry) => ({ author: entry })), ...matchedNodes.map((node) => ({ node }))];
  }, [authors, query, ranked]);

  /* ---------- Camera: centred on the map area (the toolbar sits above it and the panel beside it) ---------- */
  const stage = size || { width: 900, height: 640 };
  const freeWidth = Math.max(240, stage.width);
  const freeHeight = stage.height;
  const centreY = freeHeight / 2;
  const base = Math.min(freeWidth, freeHeight) / 2.3;
  const toScreen = useCallback((x: number, y: number, view: Camera = camera) => ({
    x: (x - view.x) * base * view.zoom + freeWidth / 2, y: (y - view.y) * base * view.zoom + centreY,
  }), [base, camera, centreY, freeWidth]);
  const toWorld = useCallback((x: number, y: number, view: Camera = cameraRef.current) => ({
    x: (x - freeWidth / 2) / (base * view.zoom) + view.x, y: (y - centreY) / (base * view.zoom) + view.y,
  }), [base, centreY, freeWidth]);
  const setView = useCallback((next: Camera) => {
    const view = { ...next, zoom: clamp(next.zoom, MIN_ZOOM, MAX_ZOOM) };
    cameraRef.current = view;
    setCamera(view);
  }, []);
  const stopMotion = () => { if (motionRef.current) { cancelAnimationFrame(motionRef.current); motionRef.current = null; } };
  const fly = useCallback((target: Camera, duration = 700) => {
    stopMotion();
    const from = cameraRef.current;
    const to = { ...target, zoom: clamp(target.zoom, MIN_ZOOM, MAX_ZOOM) };
    if (reducedMotion.current) { setView(to); return; }
    const started = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - started) / duration);
      const e = t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      const zoom = Math.exp(Math.log(from.zoom) + (Math.log(to.zoom) - Math.log(from.zoom)) * e);
      setView({ x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, zoom });
      motionRef.current = t < 1 ? requestAnimationFrame(step) : null;
    };
    motionRef.current = requestAnimationFrame(step);
  }, [setView]);
  const fitPeople = useCallback((members: MapNode[], maxZoom = 5, instant = false) => {
    if (!members.length) return fly(HOME);
    const xs = members.map((person) => person.x), ys = members.map((person) => person.y);
    const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const zoom = Math.min((freeWidth * .86) / (Math.max(.08, maxX - minX) * base), (freeHeight * .76) / (Math.max(.08, maxY - minY) * base), maxZoom);
    const target = { x: (minX + maxX) / 2, y: (minY + maxY) / 2, zoom: Math.max(members.length === people.length ? MIN_ZOOM : 1, zoom) };
    if (instant) setView(target); else fly(target);
  }, [base, fly, freeHeight, freeWidth, people.length, setView]);
  const showAll = useCallback((instant = false) => fitPeople(people, 5, instant), [fitPeople, people]);
  /**
   * Choosing a dot centres it and zooms in until its nearest dots on the map fill the view around it, so they are in
   * full focus and their tags have room.
   */
  const focusZoom = useCallback((person: MapNode) => {
    const nearby = person.neighbors.map((index) => people[index]).filter(Boolean);
    const reachX = Math.max(.002, ...nearby.map((other) => Math.abs(other.x - person.x)));
    const reachY = Math.max(.002, ...nearby.map((other) => Math.abs(other.y - person.y)));
    return clamp(Math.min((freeWidth * .34) / (reachX * base), (freeHeight * .32) / (reachY * base)), 3, MAX_ZOOM);
  }, [base, freeHeight, freeWidth, people]);
  /** The zoom at which the whole map fits; labels appear in stages as the reader zooms in from it. */
  const fitZoom = Math.max(MIN_ZOOM, Math.min((freeWidth * .86) / (Math.max(.08, bounds.maxX - bounds.minX) * base), (freeHeight * .76) / (Math.max(.08, bounds.maxY - bounds.minY) * base)));

  /* ---------- Selection and traversal ---------- */
  // The URL names one place (a dot, else an author) plus the shading theme and year, so any view can be shared.
  const urlRef = useRef<UrlState>({ focus: initialFocus, theme: initialTheme, author: authorKey, year: initialYear });
  const syncUrl = useCallback((patch: Partial<UrlState>) => {
    const next = Object.assign(urlRef.current, patch);
    const params = new URLSearchParams();
    if (next.focus) params.set("focus", next.focus); else if (next.author) params.set("author", next.author);
    if (next.theme) params.set("theme", next.theme);
    if (next.year) params.set("year", String(next.year));
    if (kind === "people") params.set("view", kind);
    window.history.replaceState(null, "", withBase(`/map${params.size ? `?${params}` : ""}`));
  }, [kind]);
  const selectPerson = useCallback((id: string, addToTrail = true) => {
    const person = byId.get(id);
    if (!person) return;
    setSelectedId(id); setHoveredId(null); setQuery(""); setPanel("details");
    if (addToTrail) setTrail((current) => [...current.filter((item) => item !== id), id].slice(-8));
    syncUrl({ focus: id });
    fly({ x: person.x, y: person.y, zoom: focusZoom(person) });
  }, [byId, fly, focusZoom, syncUrl]);
  /** Shade the map by a theme (or clear it). The camera and any selection stay where they are. */
  const selectTheme = useCallback((slug: string | null) => {
    setTheme(slug); syncUrl({ theme: slug });
    if (slug) setPanel("themes");
  }, [syncUrl]);
  const selectAuthor = useCallback((key: string | null) => {
    const entry = key ? authors.get(key) : null;
    setSelectedId(null); setTrail([]); setQuery(""); setAuthorKey(entry ? entry.key : null);
    syncUrl({ focus: null, author: entry ? entry.key : null });
    if (entry) { setPanel("details"); fitPeople(entry.nodes, 4); } else showAll();
  }, [authors, fitPeople, showAll, syncUrl]);
  const chooseYear = useCallback((value: number | null) => {
    setYear(value); syncUrl({ year: value });
  }, [syncUrl]);
  // Leave the selection for whatever it was opened from: an author, or the whole map.
  const exitToRoot = useCallback(() => {
    setSelectedId(null); setTrail([]); syncUrl({ focus: null });
    if (author) fitPeople(author.nodes, 4); else showAll();
  }, [author, fitPeople, showAll, syncUrl]);
  const goBack = useCallback(() => {
    if (trail.length < 2) return exitToRoot();
    setTrail(trail.slice(0, -1));
    selectPerson(trail[trail.length - 2], false);
  }, [exitToRoot, selectPerson, trail]);
  /** Jump to an earlier step of the path; the steps after it are dropped, like going back several times. */
  const jumpTo = useCallback((id: string) => {
    const index = trail.indexOf(id);
    if (index < 0) return;
    setTrail(trail.slice(0, index + 1));
    selectPerson(id, false);
  }, [selectPerson, trail]);
  const rootLabel = author ? author.name : "Whole map";

  /* ---------- Layout, motion preference, initial view ---------- */
  useEffect(() => {
    const element = stageRef.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setSize({ width: Math.round(element.clientWidth), height: Math.round(element.clientHeight) }));
    observer.observe(element);
    reducedMotion.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    return () => observer.disconnect();
  }, []);
  const initialised = useRef(false);
  useEffect(() => {
    if (initialised.current || !size) return;
    initialised.current = true;
    const focus = initialFocus ? byId.get(initialFocus) : null;
    if (focus) setView({ x: focus.x, y: focus.y, zoom: focusZoom(focus) });
    else if (author) fitPeople(author.nodes, 4, true);
    else showAll(true);
  }, [author, byId, fitPeople, focusZoom, initialFocus, setView, showAll, size]);

  /* ---------- Drawing: one loop that only runs while something is moving ---------- */
  const timing = useRef({ start: 0, selectedAt: 0, hoveredAt: 0 });
  useEffect(() => { timing.current.selectedAt = performance.now(); }, [selectedId]);
  useEffect(() => { timing.current.hoveredAt = performance.now(); }, [hoveredId]);
  const fontRef = useRef("system-ui, sans-serif");
  useEffect(() => { fontRef.current = getComputedStyle(document.body).fontFamily || fontRef.current; }, []);

  // Lit dots: the selection and its links, else the spotlit author's papers, else everything in the chosen year.
  const isLit = useCallback((person: MapNode) => spotlight ? spotlight.has(person) : inYear(person), [inYear, spotlight]);
  // Shaded dots draw least aligned first, so the most aligned sit on top.
  const drawOrder = useMemo(() => activeTheme ? [...byAlignment].reverse() : people, [activeTheme, byAlignment, people]);
  const scene = { labelRight: freeWidth, fitZoom, camera, stage, selected, hovered, toScreen, ink, isLit, alignment, shaded: Boolean(activeTheme), drawOrder, labelOrder: byAlignment,
    filtered: Boolean(activeTheme || spotlight || year !== null), spotlit: Boolean(spotlight) };
  const sceneRef = useRef(scene);
  sceneRef.current = scene;
  const frameRef = useRef<number | null>(null);

  const draw = useCallback((now: number) => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    const { camera: view, stage: area, selected: chosen, hovered: pointed, toScreen: project, ink: colors, isLit, alignment: aligned, shaded, drawOrder, labelOrder, filtered, spotlit, labelRight, fitZoom } = sceneRef.current;
    if (!canvas || !context) return false;
    const ratio = window.devicePixelRatio || 1;
    if (canvas.width !== area.width * ratio || canvas.height !== area.height * ratio) {
      canvas.width = area.width * ratio; canvas.height = area.height * ratio;
      canvas.style.width = `${area.width}px`; canvas.style.height = `${area.height}px`;
    }
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, area.width, area.height);
    const still = reducedMotion.current;
    if (!timing.current.start) timing.current.start = now;
    const elapsed = still ? ENTRANCE_MS : now - timing.current.start;
    const zoom = view.zoom;
    const relativeZoom = zoom / fitZoom;
    const scale = Math.min(1, area.width / 700);
    const focus = chosen ? new Set([chosen, ...chosen.neighbors.map((index) => people[index])]) : null;
    const lit = (person: MapNode) => (focus ? focus.has(person) : isLit(person));
    const visible = (x: number, y: number, margin = 40) => x > -margin && x < area.width + margin && y > -margin && y < area.height + margin;


    // Thin lines grow out from the selection to its nearest dots on the map.
    const linkProgress = still ? 1 : easeOut(clamp((now - timing.current.selectedAt) / LINK_MS, 0, 1));
    if (chosen) {
      const origin = project(chosen.x, chosen.y);
      context.lineCap = "round"; context.strokeStyle = colors.line; context.lineWidth = 1.3;
      for (const index of chosen.neighbors) {
        const other = people[index]; if (!other) continue;
        const end = project(other.x, other.y);
        context.beginPath(); context.moveTo(origin.x, origin.y);
        context.lineTo(origin.x + (end.x - origin.x) * linkProgress, origin.y + (end.y - origin.y) * linkProgress); context.stroke();
      }
    }


    // Flat dots in one strong colour, each edged with a hairline of the page so neighbours stay apart. They pop in
    // from the centre on load.
    const centreX = (bounds.minX + bounds.maxX) / 2, centreY = (bounds.minY + bounds.maxY) / 2;
    let entering = false;
    for (const person of drawOrder) {
      const point = project(person.x, person.y);
      if (!visible(point.x, point.y)) continue;
      const delay = Math.hypot(person.x - centreX, person.y - centreY) * 420;
      const grow = still ? 1 : clamp((elapsed - delay) / 520, 0, 1);
      if (grow < 1) entering = true;
      if (grow <= 0) continue;
      const strong = lit(person);
      // A spotlit author's papers are scattered across the map, so they grow to stand out.
      const radius = dotRadius(person, zoom) * Math.max(.75, scale) * easeBack(grow) * (strong ? (spotlit && !chosen ? 1.7 : 1) : .8);
      // Shaded by a theme, unaligned dots recede and aligned ones darken along the ramp.
      const t = shaded ? aligned(person) : 1;
      context.globalAlpha = (strong ? shaded ? .4 + .6 * Math.min(1, t * 1.6) : 1 : chosen ? .1 : .16) * Math.min(1, grow * 2);
      context.fillStyle = shaded ? rampColor(colors.ramp, Math.pow(t, .8)) : colors.dot;
      context.beginPath(); context.arc(point.x, point.y, radius, 0, Math.PI * 2); context.fill();
      context.lineWidth = 1; context.strokeStyle = colors.rim; context.stroke();
    }
    context.globalAlpha = 1;

    // Hovered: a ring that eases out. Selected: a steady ring plus a slow pulse.
    const ring = (person: MapNode, extra: number, width: number, color: string) => {
      const point = project(person.x, person.y);
      context.beginPath(); context.arc(point.x, point.y, dotRadius(person, zoom) * Math.max(.75, scale) + extra, 0, Math.PI * 2);
      context.lineWidth = width; context.strokeStyle = color; context.stroke();
    };
    const hoverProgress = still ? 1 : easeOut(clamp((now - timing.current.hoveredAt) / HOVER_MS, 0, 1));
    if (pointed && pointed !== chosen) ring(pointed, 2 + 3 * hoverProgress, 2.2, `rgba(${colors.ring}, ${.85 * hoverProgress})`);
    if (chosen) {
      ring(chosen, 5, 2.5, colors.selected);
      if (!still) {
        const phase = ((now - timing.current.selectedAt) % PULSE_MS) / PULSE_MS;
        ring(chosen, 6 + 16 * easeOut(phase), 2, `rgba(${colors.accent}, ${.5 * (1 - phase)})`);
      }
    }

    // Names on the map itself, in three stages so none is picked by accident. Zoomed out to the whole map: none.
    // Closer: one short name per patch of screen, the best connected in each, so names spread evenly. Closest: every
    // name that fits. Names never overlap; with a theme, the most aligned lead. A selection's names are tags laid
    // over the map instead (selectionTags), and a hovered dot shows its card, so neither is painted here.
    const placed: Box[] = [];
    const stageOf = relativeZoom < LABELS_GRID ? "none" : relativeZoom < LABELS_ALL ? "grid" : "all";
    const order = chosen || stageOf === "none" ? [] : labelOrder.filter((person) => lit(person) && (!shaded || aligned(person) > .2));
    const cells = new Set<string>();
    context.textAlign = "left"; context.textBaseline = "middle"; context.lineJoin = "round";
    context.globalAlpha = smooth(400, 1000, elapsed);
    for (const person of order) {
      const point = project(person.x, person.y);
      if (!visible(point.x, point.y, 0)) continue;
      const gridded = stageOf === "grid";
      const cell = `${Math.floor(point.x / LABEL_CELL.width)}:${Math.floor(point.y / LABEL_CELL.height)}`;
      if (gridded && cells.has(cell)) continue;
      const fontSize = (gridded ? 10.5 : 11.5) * Math.max(.9, scale);
      context.font = `600 ${fontSize}px ${fontRef.current}`;
      const text = gridded ? person.short : person.label;
      const width = context.measureText(text).width;
      const radius = dotRadius(person, zoom) + 6;
      const spot = [[radius, 0], [-radius - width, 0], [-width / 2, -radius - 6], [-width / 2, radius + 6]]
        .map(([dx, dy]) => ({ x: point.x + dx, y: point.y + dy }))
        .find(({ x, y }) => { const box = { left: x - 3, top: y - fontSize / 2 - 2, right: x + width + 3, bottom: y + fontSize / 2 + 2 }; return box.left > 2 && box.right < labelRight - 2 && !placed.some((used) => overlaps(box, used)); });
      if (!spot) continue;
      placed.push({ left: spot.x - 3, top: spot.y - fontSize / 2 - 2, right: spot.x + width + 3, bottom: spot.y + fontSize / 2 + 2 });
      context.lineWidth = 4; context.strokeStyle = colors.halo; context.strokeText(text, spot.x, spot.y);
      context.fillStyle = colors.label; context.fillText(text, spot.x, spot.y);
      if (gridded) cells.add(cell);
    }
    context.globalAlpha = 1;

    const hovering = !still && now - timing.current.hoveredAt < HOVER_MS;
    const linking = !still && chosen && linkProgress < 1;
    return entering || hovering || Boolean(linking) || (!still && Boolean(chosen)) || elapsed < 1000;
  }, [bounds, people]);

  const loop = useCallback((now: number) => {
    frameRef.current = null;
    if (draw(now)) frameRef.current = requestAnimationFrame(loop);
  }, [draw]);
  // Redraw whenever the scene changes; the loop keeps itself going only while animating.
  useEffect(() => { if (frameRef.current === null) frameRef.current = requestAnimationFrame(loop); });
  // Clear the handle too: React may remount (Strict Mode, fast refresh) and the next effect must schedule a frame again.
  useEffect(() => () => {
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    frameRef.current = null;
    stopMotion();
  }, []);

  /* ---------- Hit testing and input ---------- */
  const nearest = useCallback((clientX: number, clientY: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const x = clientX - rect.left, y = clientY - rect.top;
    let match: MapNode | null = null, best = Infinity;
    for (const person of people) {
      const point = toScreen(person.x, person.y);
      const distance = Math.hypot(point.x - x, point.y - y);
      if (distance < dotRadius(person, camera.zoom) + 7 && distance < best) { best = distance; match = person; }
    }
    return match;
  }, [camera.zoom, people, toScreen]);

  const zoomAt = useCallback((factor: number, screenX = freeWidth / 2, screenY = centreY, animate = false) => {
    const view = cameraRef.current;
    const zoom = clamp(view.zoom * factor, MIN_ZOOM, MAX_ZOOM);
    const anchor = toWorld(screenX, screenY, view);
    const target = { zoom, x: anchor.x - (screenX - freeWidth / 2) / (base * zoom), y: anchor.y - (screenY - centreY) / (base * zoom) };
    if (animate) fly(target, 320); else setView(target);
  }, [base, centreY, fly, freeWidth, setView, toWorld]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      stopMotion();
      const rect = canvas.getBoundingClientRect();
      zoomAt(Math.exp(-event.deltaY * (event.ctrlKey ? .012 : .0022)), event.clientX - rect.left, event.clientY - rect.top);
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
  }, [zoomAt]);

  function onPointerDown(event: React.PointerEvent<HTMLCanvasElement>) {
    stopMotion();
    event.currentTarget.setPointerCapture(event.pointerId);
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const points = [...pointersRef.current.values()];
    gestureRef.current = { moved: points.length > 1, startX: event.clientX, startY: event.clientY, camera: cameraRef.current, samples: [],
      pinch: points.length === 2 ? { distance: Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y), zoom: cameraRef.current.zoom } : undefined };
  }
  function onPointerMove(event: React.PointerEvent<HTMLCanvasElement>) {
    const gesture = gestureRef.current;
    if (!gesture || !pointersRef.current.has(event.pointerId)) {
      if (event.pointerType === "mouse") setHoveredId(nearest(event.clientX, event.clientY)?.id || null);
      return;
    }
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const points = [...pointersRef.current.values()];
    const rect = event.currentTarget.getBoundingClientRect();
    if (points.length === 2 && gesture.pinch) {
      const distance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
      const midX = (points[0].x + points[1].x) / 2 - rect.left, midY = (points[0].y + points[1].y) / 2 - rect.top;
      zoomAt((gesture.pinch.zoom * distance / gesture.pinch.distance) / cameraRef.current.zoom, midX, midY);
      return;
    }
    const dx = event.clientX - gesture.startX, dy = event.clientY - gesture.startY;
    if (Math.abs(dx) + Math.abs(dy) > 4) gesture.moved = true;
    if (gesture.moved) {
      const scale = base * gesture.camera.zoom;
      setView({ ...gesture.camera, x: gesture.camera.x - dx / scale, y: gesture.camera.y - dy / scale });
      gesture.samples = [...gesture.samples, { t: performance.now(), x: event.clientX, y: event.clientY }].slice(-6);
      setHoveredId(null);
    }
  }
  function onPointerUp(event: React.PointerEvent<HTMLCanvasElement>) {
    const gesture = gestureRef.current;
    pointersRef.current.delete(event.pointerId);
    if (pointersRef.current.size) { gestureRef.current = { moved: true, startX: event.clientX, startY: event.clientY, camera: cameraRef.current, samples: [] }; return; }
    gestureRef.current = null;
    if (gesture && !gesture.moved) {
      const person = nearest(event.clientX, event.clientY);
      if (person) selectPerson(person.id);
      return;
    }
    // Momentum: keep gliding in the direction of the throw, slowing smoothly.
    const samples = gesture?.samples || [];
    if (reducedMotion.current || samples.length < 2) return;
    const first = samples[0], last = samples[samples.length - 1];
    const span = Math.max(16, last.t - first.t);
    if (performance.now() - last.t > 80) return;
    let vx = (last.x - first.x) / span, vy = (last.y - first.y) / span;
    if (Math.hypot(vx, vy) < .25) return;
    let previous = performance.now();
    const glide = (now: number) => {
      const dt = now - previous; previous = now;
      const view = cameraRef.current, scale = base * view.zoom;
      setView({ ...view, x: view.x - vx * dt / scale, y: view.y - vy * dt / scale });
      const decay = Math.pow(.94, dt / 16);
      vx *= decay; vy *= decay;
      motionRef.current = Math.hypot(vx, vy) > .02 ? requestAnimationFrame(glide) : null;
    };
    motionRef.current = requestAnimationFrame(glide);
  }
  function onKeyDown(event: React.KeyboardEvent) {
    const step = .12 / cameraRef.current.zoom;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (moves[event.key]) { event.preventDefault(); const [dx, dy] = moves[event.key]; fly({ ...cameraRef.current, x: cameraRef.current.x + dx, y: cameraRef.current.y + dy }, 220); }
    else if (event.key === "+" || event.key === "=") zoomAt(1.4, undefined, undefined, true);
    else if (event.key === "-") zoomAt(1 / 1.4, undefined, undefined, true);
    else if (event.key === "0") showAll();
    else if (event.key === "Escape") { if (selected) goBack(); else if (author) selectAuthor(null); else if (theme) selectTheme(null); }
  }

  /* ---------- Hover card position ---------- */
  const card = hovered && hovered !== selected ? (() => {
    const point = toScreen(hovered.x, hovered.y);
    const left = point.x + 260 > freeWidth ? point.x - 256 : point.x + 16;
    return { person: hovered, left: clamp(left, 8, freeWidth - 248), top: clamp(point.y - 20, 8, stage.height - 120) };
  })() : null;

  const chooseResult = (option: MapOption) => { if (option.author) selectAuthor(option.author.key); else selectPerson(option.node.id); (document.activeElement as HTMLElement | null)?.blur(); };
  const optionId = (option: MapOption) => option.author ? `map-result-author-${option.author.key}` : `map-result-${option.node.id}`;
  const yearQuery = year ? `year=${year}` : "";
  const panelSubject = kind === "people" ? "researcher" : "paper";
  const panelTitle = panel === "themes" ? (activeTheme ? "Shaded by theme" : "Shade by theme")
    : selected ? (kind === "people" ? "Researcher" : "Paper") : author ? "Author" : "Details";
  const togglePanel = (next: MapPanel) => setPanel((current) => current === next ? null : next);

  /* ---------- Nearby markers: the selection's nearest dots on the map, numbered by closeness ----------
     Long titles do not fit beside a dot, so each nearby dot gets a number that matches the list in the panel, where
     the titles are in full. A filled marker already shares authors (papers) or has coauthored (people) with the
     selection; a ring has not, which is where new connections are. Where dots crowd, markers are pushed apart and
     a short line joins each to its dot. Recomputed as the camera moves. */
  const markers = (() => {
    if (!selected) return [];
    const connected = new Set(selected.links.map(({ node }) => node));
    const items = selected.neighbors.flatMap((index, rank) => people[index] ? [{ node: people[index], rank: rank + 1, linked: connected.has(index) }] : []);
    const dots = items.map(({ node }) => toScreen(node.x, node.y));
    const spots = spreadMarkers(dots, [toScreen(selected.x, selected.y)], MARKER_GAP, freeWidth, stage.height);
    return items.flatMap((item, index) => {
      const dot = dots[index];
      return dot.x < 0 || dot.x > freeWidth || dot.y < 0 || dot.y > stage.height ? [] : [{ ...item, dot, at: spots[index] }];
    });
  })();

  return <div className="research-map">
    {/* The page head: title and a line, then the map's tools in one row, as on every list page. */}
    <div className="page-head">
      <header className="page-intro">
        <h1>Research map</h1>
        <p>{intro}</p>
      </header>
      <div className="map-toolbar">
        <GlassTrack as="nav" className="segmented map-switch" label="Map type">
          <Link href={`/map${yearQuery ? `?${yearQuery}` : ""}`} aria-current={kind === "papers" ? "page" : undefined}>Papers</Link>
          <Link href={`/map?view=people${yearQuery ? `&${yearQuery}` : ""}`} aria-current={kind === "people" ? "page" : undefined}>Researchers</Link>
        </GlassTrack>
        <div className="map-find search-input" role="search">
          <label className="sr-only" htmlFor="map-find-input">{copy.findLabel}</label>
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/></svg>
          <input id="map-find-input" type="search" value={query} placeholder={copy.find} autoComplete="off"
            role="combobox" aria-expanded={results.length > 0} aria-controls="map-find-results" aria-activedescendant={results[resultIndex] ? optionId(results[resultIndex]) : undefined}
            onChange={(event) => { setQuery(event.target.value); setResultIndex(0); }}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown") { event.preventDefault(); setResultIndex((index) => Math.min(index + 1, results.length - 1)); }
              else if (event.key === "ArrowUp") { event.preventDefault(); setResultIndex((index) => Math.max(index - 1, 0)); }
              else if (event.key === "Enter" && results[resultIndex]) { event.preventDefault(); chooseResult(results[resultIndex]); }
              else if (event.key === "Escape") setQuery("");
            }}/>
          {results.length > 0 && <ul id="map-find-results" className="map-find-results" role="listbox" aria-label={`Matching ${copy.noun}`}>{results.map((option, index) =>
          <li key={optionId(option)} id={optionId(option)} role="option" aria-selected={index === resultIndex}>
            <button type="button" tabIndex={-1} onMouseEnter={() => setResultIndex(index)} onClick={() => chooseResult(option)}>
              {option.author
                ? <><i className="is-author" aria-hidden="true"/><strong>{option.author.name}</strong><small>Author · {option.author.nodes.length} {option.author.nodes.length === 1 ? "paper" : "papers"} on the map</small></>
                : <><i className="is-node" aria-hidden="true"/><strong>{option.node.name}</strong><small>{option.node.detail || `CCN ${option.node.years[0]}`}</small></>}
            </button>
          </li>)}</ul>}
        </div>
        <label className="select-field map-year">
          <span className="sr-only">Meeting year</span>
          <select value={year ?? ""} onChange={(event) => chooseYear(event.target.value ? Number(event.target.value) : null)}>
            <option value="">All years</option>
            {years.map((value) => <option key={value} value={value}>CCN {value}</option>)}
          </select>
        </label>
        <button type="button" className="map-tool" onClick={() => togglePanel("themes")} aria-pressed={panel === "themes"}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor" stroke="none"/></svg><span>Themes</span>
        </button>
        <Link className="map-tool is-icon" href="/about#map" title="How the map is made">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 11v5"/><circle cx="12" cy="7.9" r=".5" fill="currentColor"/></svg><span className="sr-only">How the map is made</span>
        </Link>
      </div>
    </div>

    {/* The map on the page itself, with the panel beside it when something is open. */}
    <div className={`map-body${panel ? " has-panel" : ""}`}>
      <div className="map-stage" ref={stageRef}>
        <canvas ref={canvasRef} tabIndex={0} className={hovered ? "is-pointing" : undefined}
          aria-label={`Map of ${people.length} ${copy.noun}. Drag or use arrow keys to move, scroll, pinch or press plus and minus to zoom, 0 to see everything. The panel lists every theme and ${kind === "people" ? "person" : "paper"}.`}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
          onPointerLeave={() => setHoveredId(null)} onKeyDown={onKeyDown}
          onDoubleClick={(event) => { const rect = event.currentTarget.getBoundingClientRect(); if (!nearest(event.clientX, event.clientY)) zoomAt(1.8, event.clientX - rect.left, event.clientY - rect.top, true); }}/>
        {markers.length > 0 && <svg className="map-leaders" aria-hidden="true">{markers.map(({ node, dot, at }) =>
          Math.hypot(at.x - dot.x, at.y - dot.y) > 6 && <line key={node.id} x1={dot.x} y1={dot.y} x2={at.x} y2={at.y}/>)}</svg>}
        {markers.map(({ node, rank, linked, at }) => <button key={node.id} type="button"
          className={`map-marker${linked ? " is-linked" : ""}${hoveredId === node.id ? " is-hot" : ""}`} style={{ left: at.x, top: at.y }}
          aria-label={`${rank}. ${node.name}`} onMouseEnter={() => setHoveredId(node.id)} onMouseLeave={() => setHoveredId(null)} onFocus={() => setHoveredId(node.id)} onBlur={() => setHoveredId(null)}
          onClick={() => selectPerson(node.id)}>{rank}</button>)}
        {card && <div className="map-hovercard" style={{ left: card.left, top: card.top }} aria-hidden="true">
          <strong>{card.person.name}</strong>
          {card.person.detail && <span>{card.person.detail}</span>}
          {activeTheme && <span className="map-align-line">{alignWord(alignment(card.person))} with {activeTheme.theme}<b className="map-align" style={{ "--align": alignment(card.person) } as CSSProperties}/></span>}
          <small>{kind === "people" ? `${card.person.weight} CCN papers` : `CCN ${card.person.years[0]}`} · click to explore</small>
        </div>}
      </div>
      <section className="map-panel" data-open={panel ? "" : undefined} inert={!panel} aria-label={panelTitle} aria-live="polite">
        <header className="map-panel-head">
          <h2>{panelTitle}</h2>
          <button type="button" className="map-panel-close" onClick={() => setPanel(null)} aria-label="Close panel" title="Close">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17"/></svg>
          </button>
        </header>
        <div className="map-panel-body">
          {panel === "details" && <>
        {selected ? <NodePanel kind={kind} node={selected} nodes={people} byId={byId} trail={trail} onBack={goBack} onRoot={exitToRoot} onJump={jumpTo} onSelect={selectPerson} onAuthor={selectAuthor} hot={hoveredId} onHover={setHoveredId}
          rootLabel={rootLabel} themes={themes} topScores={topScores} shadedBy={themeIndex} onShade={selectTheme}/>
        : author ? <>
          <button type="button" className="map-back" onClick={() => selectAuthor(null)}>← Whole map</button>
          <p className="card-kicker map-kicker"><span><i className="is-author"/>Author</span></p>
          <h2 className="map-title">{author.name}</h2>
          <dl className="map-numbers">
            <div><dt>{author.nodes.length === 1 ? "paper" : "papers"}</dt><dd>{author.nodes.length}</dd></div>
            <div><dt>{author.nodes.length === 1 ? "meeting" : "meetings"}</dt><dd>{new Set(author.nodes.map((node) => node.years[0])).size}</dd></div>
            <div><dt>since</dt><dd>{Math.min(...author.nodes.map((node) => node.years[0]))}</dd></div>
          </dl>
          {author.id && <Link className="button-primary" href={`/researchers/${author.id}`}>Open profile</Link>}
          <ul className="map-list compact">{author.nodes.map((node) => <li key={node.id}><button type="button" onClick={() => selectPerson(node.id)} onMouseEnter={() => setHoveredId(node.id)} onMouseLeave={() => setHoveredId(null)}>
            <span className="map-list-paper"><strong>{node.name}</strong><small>CCN {node.years[0]}</small></span>
          </button></li>)}</ul>
        </> : <p className="map-empty">Choose a dot on the map, or search, to see its details here.</p>}
          </>}
          {panel === "themes" && <>
        {activeTheme ? <>
          <button type="button" className="map-back" onClick={() => selectTheme(null)}>← All themes</button>
          <h2 className="map-title">{activeTheme.theme}</h2>
          <p className="map-shade-note">{copy.shading} <Link href={`/topics/${activeTheme.slug}`}>Topic page</Link></p>
          <h3 className="panel-subtitle">Most aligned{year ? ` in ${year}` : ""}</h3>
          {themeMembers.length === 0 && <p className="panel-note">None in {year}. <button type="button" className="text-button" onClick={() => chooseYear(null)}>Show all years</button></p>}
          <ul className="map-list">{themeMembers.map((person) => <li key={person.id}><button type="button" onClick={() => selectPerson(person.id)} onMouseEnter={() => setHoveredId(person.id)} onMouseLeave={() => setHoveredId(null)}>
            <span><strong>{person.name}</strong>{person.detail && <small>{person.detail}</small>}</span>
            <b className="map-align" style={{ "--align": alignment(person) } as CSSProperties} title={alignWord(alignment(person))}/>
          </button></li>)}</ul>
        </> : <>
          <p className="map-shade-note">Pick a theme to shade every {panelSubject} by how closely {kind === "people" ? "their" : "its"} work aligns with it.</p>
          <GlassTrack className="map-themes" label="Shade the map by theme">
            {themes.map((item) => <button key={item.slug} type="button" onClick={() => selectTheme(item.slug)}><span>{item.theme}</span></button>)}
          </GlassTrack>
        </>}
          </>}
        </div>
      </section>
    </div>

    {/* Below the map: what the marks mean, or how to move around; zoom on the right. */}
    <div className="map-foot">
      {activeTheme ? <div className="map-key">
        <span className="map-shade-name">{activeTheme.theme}</span>
        <span className="map-ramp" role="img" aria-label="Shading from less to more aligned"><small>Less</small><i/><small>More</small></span>
        <button type="button" className="text-button" onClick={() => selectTheme(null)}>Clear</button>
      </div> : selected ? <div className="map-key" aria-hidden="true">
        <span><i className="key-linked"/>{copy.linked}</span>
        <span><i className="key-new"/>{copy.fresh}</span>
        <button type="button" className="text-button" onClick={exitToRoot}>Show the whole map</button>
      </div> : <p className="map-key">{shownCount.toLocaleString()} {copy.noun}{year ? ` at CCN ${year}` : ""} · drag to move, scroll to zoom, press 0 to see everything</p>}
      <div className="map-zoom" role="group" aria-label="Zoom">
        <button type="button" aria-label="Zoom out" onClick={() => zoomAt(1 / 1.5, undefined, undefined, true)}>−</button>
        <button type="button" aria-label="Zoom in" onClick={() => zoomAt(1.5, undefined, undefined, true)}>+</button>
        <button type="button" aria-label="Show the whole map" title="Show everything" onClick={() => showAll()}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>
        </button>
      </div>
    </div>
  </div>;
}

function NodePanel({ kind, node, nodes, byId, trail, rootLabel, themes, topScores, shadedBy, hot, onBack, onRoot, onJump, onSelect, onAuthor, onShade, onHover }: {
  kind: MapKind; node: MapNode; nodes: MapNode[]; byId: Map<string, MapNode>; trail: string[]; rootLabel: string;
  themes: MapTheme[]; topScores: number[]; shadedBy: number; hot: string | null;
  onBack: () => void; onRoot: () => void; onJump: (id: string) => void; onSelect: (id: string, addToTrail?: boolean) => void; onAuthor: (key: string) => void;
  onShade: (slug: string | null) => void; onHover: (id: string | null) => void;
}) {
  const links = node.links.flatMap(({ node: index, count }) => nodes[index] ? [{ other: nodes[index], count }] : []);
  const neighbors = node.neighbors.flatMap((index) => nodes[index] || []);
  const connected = new Set(links.map(({ other }) => other));
  // The themes this dot aligns with most, relative to the most aligned dot on the map; each one shades the map.
  const closest = [...node.scores].map((score, index) => ({ index, t: score / topScores[index] })).filter(({ t }) => t > .05).sort((a, b) => b.t - a.t).slice(0, 3);
  // People carry a short note on the right; paper titles are long, so their note goes underneath.
  const item = (other: MapNode, note: string) => <li key={other.id}><button type="button" onClick={() => onSelect(other.id)}>
    {kind === "people"
      ? <><span><strong>{other.name}</strong></span>{note && <em>{note}</em>}</>
      : <span className="map-list-paper"><strong>{other.name}</strong><small>{note}</small></span>}
  </button></li>;
  return <>
    <MapPath trail={trail} current={node.id} byId={byId} rootLabel={rootLabel} onBack={onBack} onRoot={onRoot} onJump={onJump}
      label={`${kind === "people" ? "People" : "Papers"} you have visited`}/>
    <h2 className={`map-title${kind === "papers" ? " is-paper" : ""}`}>{node.name}</h2>
    {kind === "people" ? <>
      {node.detail && <p className="map-affiliation">{node.detail}</p>}
      <dl className="map-numbers">
        <div title="All their CCN papers"><dt>{node.weight === 1 ? "paper" : "papers"}</dt><dd>{node.weight}</dd></div>
        <div title={yearsTitle(node.years)}><dt>{node.years.length === 1 ? "meeting" : "meetings"}</dt><dd>{node.years.length}</dd></div>
        {node.years.length > 0 && <div title={yearsTitle(node.years)}><dt>active</dt><dd>{shortSpan(node.years)}</dd></div>}
      </dl>
    </> : <>
      {/* Authors stay on the map: each lights up all of their papers; the author panel links to the profile. */}
      {node.authors?.length ? <p className="map-affiliation map-authors">{node.authors.map((author, index) => <span key={`${author.name}-${index}`}>
        <button type="button" className="text-button" onClick={() => onAuthor(authorKeyOf(author))} title={`Show ${author.name}'s papers on the map`}>{author.name}</button>
      </span>)}</p> : null}
      <dl className="map-numbers">
        <div><dt>CCN</dt><dd>{node.years[0]}</dd></div>
        <div><dt>{node.authors?.length === 1 ? "author" : "authors"}</dt><dd>{node.authors?.length || 0}</dd></div>
        <div title="Papers sharing an author with this one"><dt>linked</dt><dd>{node.links.length}</dd></div>
      </dl>
    </>}
    <Link className="button-primary" href={kind === "people" ? `/researchers/${node.id}` : `/papers/${node.id}`}>{kind === "people" ? "Open profile" : "Open paper"}</Link>
    {/* Numbered as on the map; hovering one lights up its marker there. */}
    {neighbors.length > 0 && <section><h3 className="panel-subtitle">Nearby on the map</h3><ol className="map-list compact map-nearby">{neighbors.map((other, index) =>
      <li key={other.id}><button type="button" className={hot === other.id ? "is-hot" : undefined} onClick={() => onSelect(other.id)}
        onMouseEnter={() => onHover(other.id)} onMouseLeave={() => onHover(null)} onFocus={() => onHover(other.id)} onBlur={() => onHover(null)}>
        <b className={`map-rank${connected.has(other) ? " is-linked" : ""}`} aria-hidden="true">{index + 1}</b>
        <span className="map-list-paper"><strong>{other.name}</strong>
          <small>{[kind === "papers" ? `CCN ${other.years[0]}` : other.detail, connected.has(other) ? (kind === "people" ? "Coauthor" : "Shares authors") : ""].filter(Boolean).join(" · ")}</small></span>
      </button></li>)}</ol></section>}
    {closest.length > 0 && <section><h3 className="panel-subtitle">Closest themes</h3><ul className="map-closest">{closest.map(({ index, t }) => <li key={index}>
      <button type="button" aria-pressed={shadedBy === index} onClick={() => onShade(shadedBy === index ? null : themes[index].slug)}
        title={shadedBy === index ? "Stop shading the map" : `Shade the map by ${themes[index].theme}`}>
        <span>{themes[index].theme}</span><b className="map-align" style={{ "--align": t } as CSSProperties}/>
      </button>
    </li>)}</ul></section>}
    {links.length > 0 && <section><h3 className="panel-subtitle">{kind === "people" ? "Coauthors on the map" : "Shares authors with"}</h3><ul className="map-list compact">{links.map(({ other, count }) =>
      item(other, kind === "people" ? `${count} shared` : `CCN ${other.years[0]} · ${count} shared ${count === 1 ? "author" : "authors"}`))}</ul></section>}
    {node.papers?.length ? <section><h3 className="panel-subtitle">Recent papers</h3><ul className="map-papers">{node.papers.map((paper) =>
      <li key={paper.id}><Link href={`/papers/${paper.id}`}>{paper.title}</Link><small>CCN {paper.year}</small></li>)}</ul></section> : null}
  </>;
}

/**
 * Where you are and how you got here: a back button, then the steps from what the panel was opened
 * from (a theme, an author or the whole map) to the current dot. Earlier steps fold into a "+N" chip
 * so the line never overflows; opening it lays the whole path out over as many lines as it needs.
 */
function MapPath({ trail, current, byId, rootLabel, label, onBack, onRoot, onJump }: {
  trail: string[]; current: string; byId: Map<string, MapNode>; rootLabel: string; label: string;
  onBack: () => void; onRoot: () => void; onJump: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  useEffect(() => { setOpen(false); }, [trail.length]);
  const steps = trail.flatMap((id) => byId.get(id) || []);
  const index = Math.max(0, steps.findIndex((step) => step.id === current));
  const hidden = open ? [] : steps.slice(0, index);
  const shown = open ? steps : steps.slice(index, index + 1);
  const previous = steps.length > 1 ? steps[steps.length - 2] : null;
  const backTitle = previous ? `Back to ${previous.name}` : `Back to ${rootLabel}`;
  return <div className="map-path">
    <button type="button" className="map-path-back" onClick={onBack} aria-label={backTitle} title={backTitle}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 6.5 9 12l5.5 5.5"/></svg>
    </button>
    <nav aria-label={label}>
      <ol className={open ? "is-open" : undefined}>
        {/* With earlier steps folded away, the start shrinks to its dot (named on hover) to leave room for the current step. */}
        <li><button type="button" className={`map-path-step is-root${hidden.length ? " is-compact" : ""}`} onClick={onRoot} title={`Back to ${rootLabel}`} aria-label={`Back to ${rootLabel}`}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="10" r="5"/><circle cx="15" cy="10" r="5"/><circle cx="12" cy="15" r="5"/></svg>
          {!hidden.length && <span>{shortTitle(rootLabel, 22)}</span>}
        </button></li>
        {hidden.length > 0 && <li><button type="button" className="map-path-step is-more" onClick={() => setOpen(true)} aria-label={`Show ${hidden.length} earlier ${hidden.length === 1 ? "step" : "steps"}`}
          title={hidden.map((step) => step.name).join(" › ")}>+{hidden.length}</button></li>}
        {shown.map((step) => <li key={step.id}>{step.id === current
          ? <span className="map-path-step is-current" aria-current="step" title={step.name}><i/><span>{shortTitle(step.name, 26)}</span></span>
          : <button type="button" className="map-path-step" onClick={() => onJump(step.id)} title={step.name}><i/><span>{shortTitle(step.name, 22)}</span></button>}</li>)}
      </ol>
    </nav>
  </div>;
}
