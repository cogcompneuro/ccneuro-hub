import { topicEntries } from "@/lib/search-index";

export const dynamic = "force-static";
export function GET() { return Response.json(topicEntries); }
