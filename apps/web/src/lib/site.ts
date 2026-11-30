/**
 * Where the site is served from. On GitHub Pages a project site lives under /<repository>, set at
 * build time as NEXT_PUBLIC_BASE_PATH (empty for a custom domain or local development). Next's
 * <Link> and router add it themselves; plain URLs (fetch, form actions, history) need withBase.
 */
export const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
export function withBase(path: string) {
  // Pages are folders (trailingSlash in next.config), so /papers?q=x is served as /papers/?q=x without a redirect.
  const cut = path.search(/[?#]/);
  const pathname = cut < 0 ? path : path.slice(0, cut), rest = cut < 0 ? "" : path.slice(cut);
  const folder = /\.[a-z0-9]+$/i.test(pathname) || pathname.endsWith("/") ? pathname : `${pathname}/`;
  return `${basePath}${folder}${rest}`;
}

/** Where "Corrections" links point. */
export const correctionsUrl = process.env.NEXT_PUBLIC_CORRECTIONS_URL || "mailto:tm3636@columbia.edu";
