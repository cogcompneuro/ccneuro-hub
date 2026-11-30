import NextLink from "next/link";
import type { ComponentProps } from "react";

/**
 * next/link without prefetching. The static export ships without Next's per-segment prefetch
 * files (scripts/prune-export.mjs removes them to keep the site under GitHub Pages' 1 GB limit),
 * so a link fetches the page it leads to when clicked.
 */
export default function Link(props: ComponentProps<typeof NextLink>) {
  return <NextLink prefetch={false} {...props}/>;
}
