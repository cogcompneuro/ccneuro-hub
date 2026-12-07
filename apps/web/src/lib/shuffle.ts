/* Per-visit variety for a static site: pages are built once, so anything that should differ between visits is
   built as a pool and shuffled in the browser after the page loads. */

/** A shuffled copy (Fisher-Yates). */
export function shuffled<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[other]] = [copy[other], copy[index]];
  }
  return copy;
}

/** Items grouped by key, in the order each key first appears. */
export function groupBy<T>(items: readonly T[], key: (item: T) => string): T[][] {
  const groups = new Map<string, T[]>();
  for (const item of items) groups.set(key(item), [...(groups.get(key(item)) ?? []), item]);
  return [...groups.values()];
}

/** One from each group in turn, so neighbours come from different groups; stops at `limit`. */
export function interleave<T>(groups: readonly T[][], limit = Infinity): T[] {
  const out: T[] = [];
  for (let round = 0; out.length < limit && groups.some((group) => round < group.length); round++) {
    for (const group of groups) if (round < group.length && out.length < limit) out.push(group[round]);
  }
  return out;
}
