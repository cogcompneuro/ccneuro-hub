import { TalksMeeting, meetings } from "./TalksMeeting";

export default function Talks() {
  return <TalksMeeting year={meetings[0]}/>;
}
