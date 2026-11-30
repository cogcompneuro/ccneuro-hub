// Removes the per-segment prefetch payloads (`__next.*.txt`) from the static export in out/.
// Links never prefetch (src/app/components/SiteLink.tsx), so nothing requests them; each page keeps
// its index.html and the index.txt that client-side navigation fetches. Without this the site is
// about twice as large and over GitHub Pages' 1 GB limit.
import { readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";

const root = new URL("../out/", import.meta.url).pathname;
let removed = 0, bytes = 0;
function walk(directory) {
  for (const name of readdirSync(directory)) {
    const path = join(directory, name);
    const stats = statSync(path);
    if (stats.isDirectory()) walk(path);
    else if (name.startsWith("__next.") && name.endsWith(".txt")) { bytes += stats.size; rmSync(path); removed += 1; }
  }
}
walk(root);
console.log(`Removed ${removed.toLocaleString()} prefetch files (${(bytes / 1e6).toFixed(0)} MB) from out/.`);
