import { THEMES } from "@/lib/map-data";
import MapLoader from "./MapLoader";

export default function MapPage() {
  return <MapLoader themes={THEMES}/>;
}
