import SubmissionDeadlines from "@/app/components/SubmissionDeadlines";
import { papersView } from "@/lib/search";
import { buildIndex } from "@/lib/search-index";
import PapersBrowser from "./PapersBrowser";

export default function Papers() {
  return <div className="shell page-section papers-page">
    <PapersBrowser initial={papersView(buildIndex, {})} aside={<SubmissionDeadlines/>}/>
  </div>;
}
