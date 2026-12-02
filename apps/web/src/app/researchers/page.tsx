import { personEntries, topicEntries } from "@/lib/search-index";
import { directoryView } from "@/lib/search";
import PeopleBrowser from "./PeopleBrowser";

export default function Researchers() {
  // Theme colours only: the directory's rows need nothing else from the topic list.
  const themes = topicEntries.filter((topic) => topic.kind === "theme");
  return <div className="shell page-section community-page">
    <PeopleBrowser initial={directoryView(personEntries, "", "1")} topics={themes}/>
    <p className="panel-note people-note">Profiles group published author names and are unverified.</p>
  </div>;
}
