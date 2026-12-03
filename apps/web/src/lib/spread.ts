/** Where numbered markers go: on their own dots where there is room, nudged apart where dots crowd together. */
type Point = { x: number; y: number };

/**
 * Pushes markers apart until no two are closer than `gap` and none sits on a `fixed` point (the selected dot), while
 * a weak pull keeps each near its own dot, so a marker that moved can be joined back to its dot by a short line.
 * Markers stay inside the `width` × `height` box. Deterministic: the same dots always give the same layout.
 */
export function spreadMarkers(anchors: Point[], fixed: Point[], gap: number, width: number, height: number): Point[] {
  const at = anchors.map((point) => ({ ...point }));
  const pad = gap / 2 + 2;
  const apart = (a: Point, b: Point, seed: number) => {
    const dx = a.x - b.x, dy = a.y - b.y, distance = Math.hypot(dx, dy);
    if (distance >= gap) return null;
    // Markers on the very same spot split along a fixed angle per pair.
    const angle = distance < .01 ? seed * 2.39996 : Math.atan2(dy, dx);
    return { x: Math.cos(angle), y: Math.sin(angle), overlap: gap - distance };
  };
  for (let step = 0; step < 160; step++) {
    for (let i = 0; i < at.length; i++) {
      for (let j = i + 1; j < at.length; j++) {
        const push = apart(at[i], at[j], i * at.length + j);
        if (!push) continue;
        at[i].x += push.x * push.overlap / 2; at[i].y += push.y * push.overlap / 2;
        at[j].x -= push.x * push.overlap / 2; at[j].y -= push.y * push.overlap / 2;
      }
      fixed.forEach((point, k) => {
        const push = apart(at[i], point, i + k + 1);
        if (push) { at[i].x += push.x * push.overlap; at[i].y += push.y * push.overlap; }
      });
      at[i].x += (anchors[i].x - at[i].x) * .03;
      at[i].y += (anchors[i].y - at[i].y) * .03;
      at[i].x = Math.min(width - pad, Math.max(pad, at[i].x));
      at[i].y = Math.min(height - pad, Math.max(pad, at[i].y));
    }
  }
  return at;
}
