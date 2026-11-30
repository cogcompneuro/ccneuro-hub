import { peopleNodes } from "@/lib/map-data";

export const dynamic = "force-static";
export function GET() { return Response.json(peopleNodes()); }
