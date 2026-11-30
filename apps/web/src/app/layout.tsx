import type { Metadata, Viewport } from "next";
import { correctionsUrl } from "@/lib/site";
import Link from "@/app/components/SiteLink";
import { Geist, Geist_Mono } from "next/font/google";
import Sidebar from "./components/Navigation";
import { NavigationDepth } from "./components/BackLink";
import { bootScript } from "@/lib/boot";
import { upcomingMeeting } from "@/lib/data";
import "./globals.css";
import "./interface.css";
import "./system.css";

export const metadata: Metadata = {title: "CCN Hub", description: "Papers, talks, GACs and researchers from Cognitive Computational Neuroscience (CCN), endorsed by CCN"};
// Geist for text and headings, Geist Mono for small data; self-hosted by next/font.
const geist = Geist({ subsets: ["latin"], variable: "--font-geist", display: "swap" });
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono", display: "swap" });
const fontVariables = `${geist.variable} ${geistMono.variable}`;

// viewport-fit=cover makes env(safe-area-inset-*) report the iPhone notch and home indicator.
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function Layout({children}:{children:React.ReactNode}) {
  // The inline script sets data-sidebar on <html> before paint, hence suppressHydrationWarning.
  return <html lang="en" className={fontVariables} data-scroll-behavior="smooth" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{__html: bootScript}}/></head><body>
    <a className="skip-link" href="#main-content">Skip to content</a>
    {/* Before the page in tree order, so the page's back link reads an up-to-date count. */}
    <NavigationDepth/>
    <Sidebar meeting={upcomingMeeting && { name: upcomingMeeting.name, place: upcomingMeeting.place, start: upcomingMeeting.start, end: upcomingMeeting.end, url: upcomingMeeting.url, deadlines: upcomingMeeting.deadlines.map(({ date }) => date) }}/>
    <div className="app-frame">
      <main id="main-content">{children}</main>
      <footer><div className="shell footer-inner"><span>Created by Tanish Mendki and Pinyuan Feng | Kriegeskorte Lab, Columbia University</span><div className="footer-links"><Link href="/about">Data methods</Link><a href={correctionsUrl}>Corrections</a></div></div></footer>
    </div>
  </body></html>;
}
