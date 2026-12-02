"use client";

import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { withBase } from "@/lib/site";

/** The URL for `path` with the given parameters, leaving out empty ones. */
export function queryHref(path: string, values: Record<string, string | undefined>) {
  const params = new URLSearchParams(Object.entries(values).filter((entry): entry is [string, string] => Boolean(entry[1])));
  return `${path}${params.size ? `?${params}` : ""}`;
}

/**
 * A GET form that navigates within the site: its fields become the URL's query, empty ones
 * dropped. Typing in a SearchInput updates the URL in place (no history entry per keystroke, no
 * jump to the top); choosing from a select is a step the back button returns to. Without
 * JavaScript the browser submits it to the same page.
 */
export default function QueryForm({ path, className, role, children }: { path: string; className?: string; role?: string; children: ReactNode }) {
  const router = useRouter();
  return <form className={className} role={role} action={withBase(path)} onSubmit={(event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const values: Record<string, string> = {};
    new FormData(form).forEach((value, key) => { if (typeof value === "string" && value.trim()) values[key] = value.trim(); });
    const typing = form.dataset.typing === "true";
    delete form.dataset.typing;
    if (typing) router.replace(queryHref(path, values), { scroll: false });
    else router.push(queryHref(path, values));
  }}>{children}</form>;
}
