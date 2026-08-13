import { USER_AGENT } from "../config";
import type { NormalizedQuake } from "../types";

const USGS_FEED =
  "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_day.geojson";

type UsgsFeature = {
  id?: string;
  properties?: {
    mag?: number | null;
    place?: string | null;
    time?: number | null;
    tsunami?: number | null;
    alert?: string | null;
    url?: string | null;
    type?: string | null;
  };
  geometry?: {
    coordinates?: [number, number, number];
  };
};

type UsgsFeed = {
  features?: UsgsFeature[];
};

export async function fetchUsgsQuakes(): Promise<NormalizedQuake[]> {
  const res = await fetch(USGS_FEED, {
    headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
  });
  if (!res.ok) {
    throw new Error(`USGS respondio ${res.status}`);
  }
  const data = (await res.json()) as UsgsFeed;
  const out: NormalizedQuake[] = [];
  for (const feature of data.features ?? []) {
    const mag = feature.properties?.mag;
    const coords = feature.geometry?.coordinates;
    const time = feature.properties?.time;
    const id = feature.id;
    if (mag == null || !coords || time == null || !id) continue;
    if (feature.properties?.type && feature.properties.type !== "earthquake") {
      continue;
    }
    out.push({
      source: "usgs",
      sourceEventId: id,
      magnitude: mag,
      place: feature.properties?.place?.trim() || "Ubicacion no reportada",
      longitude: coords[0],
      latitude: coords[1],
      depthKm: coords[2] ?? null,
      occurredAt: new Date(time),
      tsunami: Boolean(feature.properties?.tsunami),
      pagerAlert: feature.properties?.alert ?? null,
      sourceUrl: feature.properties?.url ?? `https://earthquake.usgs.gov/earthquakes/eventpage/${id}`,
    });
  }
  return out;
}
