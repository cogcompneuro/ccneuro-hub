"use client";

import { useEffect, useRef } from "react";

/**
 * The dotted net from ccneuro.org's home page: a grid of small dots joined by hairlines, empty at the
 * top and denser toward the bottom, with slow waves passing through. Colours come from CSS
 * (--dots-ink, --dots-accent and --dots-strength on the canvas), so it follows the light and dark
 * themes. It pauses off screen and draws one still frame when the reader prefers reduced motion.
 * On the home page a CSS mask clears it from behind the headline and search (.hero-dots in system.css).
 */
const GAP = 18;          // px between dots
const SIZE = 2;          // dot size, px
const FPS = 30;
const SPEED = 2;         // how fast the waves travel
const LIFT = 6;          // how far a wave lifts a dot, px
const DRIFT = 1.5;       // how far each dot wanders around its place, px
const LINES = 0.35;      // line opacity, as a share of the dots'
const ACCENT_SHARE = 0.18;
const LEVELS = 8;        // lines are batched into this many opacity levels

type Dot = { x: number; y: number; column: number; ramp: number; phase: number; accent: boolean };

export default function HeroDots() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let width = 0, height = 0, columns = 0, dots: Dot[] = [];
    let ink = "0,0,0", accent = "0,0,0", strength = 1;
    let visible = true, last = 0, frame = 0;

    const readColours = () => {
      const style = getComputedStyle(canvas);
      ink = style.getPropertyValue("--dots-ink").trim() || ink;
      accent = style.getPropertyValue("--dots-accent").trim() || accent;
      strength = Number(style.getPropertyValue("--dots-strength")) || 1;
    };

    const layout = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      width = canvas.clientWidth; height = canvas.clientHeight;
      canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      columns = Math.ceil((width - GAP / 2) / GAP);
      dots = [];
      for (let y = GAP / 2; y < height; y += GAP) {
        // Faint at the very top, full strength from about a third of the way down (smoothstep).
        const t = Math.min(Math.max((y / height + 0.05) / 0.4, 0), 1);
        const ramp = t * t * (3 - 2 * t);
        if (ramp <= 0) continue;
        for (let column = 0; column < columns; column++) {
          dots.push({ x: GAP / 2 + column * GAP, y, column, ramp, phase: Math.random() * Math.PI * 2, accent: Math.random() < ACCENT_SHARE });
        }
      }
    };

    const draw = (time: number) => {
      const s = time / 1000 * SPEED;
      const n = dots.length;
      const xs = new Float32Array(n), ys = new Float32Array(n), alphas = new Float32Array(n), crests = new Float32Array(n);
      context.clearRect(0, 0, width, height);
      // Two waves cross the grid, one long and diagonal, one shorter. A dot rises, brightens and grows
      // a little on a crest, and drifts slightly around its own place.
      for (let i = 0; i < n; i++) {
        const dot = dots[i];
        const wave = Math.sin(dot.x * 0.011 + dot.y * 0.016 - s * 1.1) + 0.55 * Math.sin(dot.x * 0.006 - dot.y * 0.012 - s * 0.7);
        const crest = (wave + 1.55) / 3.1;
        xs[i] = dot.x + DRIFT * Math.sin(s * 0.9 + dot.phase);
        ys[i] = dot.y + DRIFT * Math.cos(s * 0.7 + dot.phase * 1.3) - LIFT * wave * dot.ramp;
        alphas[i] = strength * dot.ramp * (0.12 + 0.8 * crest * crest);
        crests[i] = crest;
      }
      // Hairlines to the right and lower neighbours, as faint as the fainter dot.
      const paths = Array.from({ length: LEVELS }, () => new Path2D());
      const used = new Array<boolean>(LEVELS).fill(false);
      const link = (i: number, j: number) => {
        const alpha = Math.min(alphas[i], alphas[j]) * LINES;
        if (alpha < 0.01) return;
        const level = Math.min(LEVELS - 1, Math.floor(alpha / (LINES * strength) * LEVELS));
        paths[level].moveTo(xs[i], ys[i]); paths[level].lineTo(xs[j], ys[j]); used[level] = true;
      };
      for (let i = 0; i < n; i++) {
        if (dots[i].column < columns - 1 && i + 1 < n) link(i, i + 1);
        if (i + columns < n) link(i, i + columns);
      }
      context.lineWidth = 0.5;
      paths.forEach((path, level) => {
        if (!used[level]) return;
        context.strokeStyle = `rgba(${ink},${((level + 0.5) / LEVELS * LINES * strength).toFixed(3)})`;
        context.stroke(path);
      });
      for (let i = 0; i < n; i++) {
        if (alphas[i] < 0.02) continue;
        const size = SIZE * (0.75 + 0.6 * crests[i]);
        context.fillStyle = `rgba(${dots[i].accent ? accent : ink},${alphas[i].toFixed(3)})`;
        context.fillRect(xs[i] - size / 2, ys[i] - size / 2, size, size);
      }
    };

    const tick = (time: number) => {
      if (visible && time - last >= 1000 / FPS) { last = time; draw(time); }
      frame = requestAnimationFrame(tick);
    };

    readColours(); layout();
    const resize = new ResizeObserver(() => { layout(); draw(still ? 4000 : performance.now()); });
    resize.observe(canvas);
    // The theme toggle sets data-theme on <html>; pick up the new colours straight away.
    const theme = new MutationObserver(() => { readColours(); draw(still ? 4000 : performance.now()); });
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const onScreen = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; });
    if (still) draw(4000);
    else { onScreen.observe(canvas); frame = requestAnimationFrame(tick); }
    return () => { cancelAnimationFrame(frame); resize.disconnect(); theme.disconnect(); onScreen.disconnect(); };
  }, []);

  return <canvas ref={ref} className="hero-dots" aria-hidden="true"/>;
}
