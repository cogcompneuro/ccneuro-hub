import { TalksMeeting, meetings } from "../TalksMeeting";

export const dynamicParams = false;
export function generateStaticParams() { return meetings.map((year) => ({ year: String(year) })); }

export default async function MeetingTalks({ params }: { params: Promise<{ year: string }> }) {
  return <TalksMeeting year={Number((await params).year)}/>;
}
