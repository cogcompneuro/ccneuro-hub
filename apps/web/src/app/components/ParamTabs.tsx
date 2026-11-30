"use client";

import { Fragment, Suspense, type ReactNode } from "react";
import Link from "@/app/components/SiteLink";
import { useSearchParams } from "next/navigation";
import GlassTrack from "./GlassTrack";

type Props = {
  /** The query parameter the tabs set, e.g. "year" for /gacs?year=2024. */
  param: string; path: string; label: string; className: string;
  /** The first tab, with value "", shows every section. */
  tabs: { value: string; label: string; count: number }[];
  sections: { value: string; node: ReactNode }[];
};

function Tabs({ value, param, path, label, className, tabs, sections }: Props & { value: string }) {
  const current = tabs.some((tab) => tab.value === value) ? value : "";
  return <>
    <GlassTrack as="nav" className={className} label={label}>
      {tabs.map((tab) => <Link key={tab.value} href={tab.value ? `${path}?${param}=${encodeURIComponent(tab.value)}` : path} aria-current={tab.value === current ? "page" : undefined}>
        {tab.label}<small>{tab.count.toLocaleString()}</small>
      </Link>)}
    </GlassTrack>
    {sections.filter((section) => !current || section.value === current).map((section) => <Fragment key={section.value}>{section.node}</Fragment>)}
  </>;
}

function FromUrl(props: Props) {
  return <Tabs {...props} value={useSearchParams().get(props.param) || ""}/>;
}

/**
 * Tabs that narrow a page to one of its sections, kept in the URL. Every section is in the page,
 * built ahead of time, so switching tabs needs no data; before the URL is read, all are shown.
 */
export default function ParamTabs(props: Props) {
  return <Suspense fallback={<Tabs {...props} value=""/>}><FromUrl {...props}/></Suspense>;
}
