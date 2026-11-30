import type { Metadata } from "next";
import SavedLibrary from "./SavedLibrary";

export const metadata: Metadata = { title: "Saved · CCN Hub" };

export default function SavedPage() {
  return <div className="shell page-section saved-page">
    <header className="page-intro">
      <h1>Saved</h1>
      <p>Papers, talks and people you saved. Your library is kept in this browser only; once sign-in exists it will move to your account.</p>
    </header>
    <SavedLibrary/>
  </div>;
}
