import type { ReactNode } from "react";
import type { MeetingIcon } from "@/lib/data";

/**
 * A landmark for each city CCN has met in, drawn as line icons in the sidebar's style (stroked with the text colour,
 * see .city-icon in system.css): the Empire State Building, the Liberty Bell, the Brandenburg Gate, the Golden Gate
 * Bridge, the Radcliffe Camera, Boston Light and Amsterdam's canal houses; a globe for meetings held online.
 */
const PATHS: Record<MeetingIcon, ReactNode> = {
  "new-york": <path d="M3.5 21h17M9 21V10h6v11M10.5 10V7h3v3M11.5 7V4.5h1V7M12 4.5V2.5M4.5 21v-6H9m11 6v-8h-5"/>,
  philadelphia: <><path d="M8.5 3.5h7M12 3.5V6M7.5 17C7.5 10.5 9.2 6 12 6s4.5 4.5 4.5 11M6 17h12v1.6H6zM12 18.6v1.9"/><path d="m13.2 9-1 2.8 1.1 1.4-.8 2.3"/></>,
  berlin: <path d="M2.5 21h19M3.5 9h17M4.5 9V7h15v2M8 7V5.5h8V7M10.5 5.5l.7-1.5h1.6l.7 1.5M5 9v12M8 9v12M11 9v12M13 9v12M16 9v12M19 9v12"/>,
  "san-francisco": <path d="M2 15h20M6 19V4.5M18 19V4.5M6 6c2 6 10 6 12 0M6 6c-1 3.5-2.4 6.3-4 8M18 6c1 3.5 2.4 6.3 4 8M9 9.8V15M12 10.6V15M15 9.8V15M3 19h4m10 0h4"/>,
  oxford: <path d="M4 21h16M6 21v-7h12v7M5 14h14M7 14c0-3.5 2.2-6 5-6s5 2.5 5 6M11 8V6h2v2M12 6V3.5M9 21v-4.5M12 21v-4.5M15 21v-4.5"/>,
  boston: <path d="M3.5 21h17M9 21l1.3-11h3.4L15 21M9.6 10h4.8M10.2 10V7.5h3.6V10M11 7.5V6h2v1.5M12 6V4.5M9.8 15.5h4.4M4.5 6.5l3.5 1.5M19.5 6.5 16 8"/>,
  amsterdam: <path d="M3 21h18M4.5 21V11l2.5-3 2.5 3v10M9.5 21V8.5l2.5-3.5 2.5 3.5V21M14.5 21V10.5l2.5-3 2.5 3V21M7 14v2M12 11.5v2M12 16v2M17 13.5v2"/>,
  online: <><circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.3 3.5 5.3 3.5 8.5s-1 6.2-3.5 8.5M12 3.5C9.5 5.8 8.5 8.8 8.5 12s1 6.2 3.5 8.5"/></>,
};

export default function CityIcon({ icon }: { icon: MeetingIcon }) {
  return <svg className="city-icon" viewBox="0 0 24 24" aria-hidden="true">{PATHS[icon]}</svg>;
}
