import { USER_AGENT } from "../config";
import type { NormalizedQuake } from "../types";

const IGP_QUERY =
  "https://ide.igp.gob.pe/arcgis/rest/services/monitoreocensis/Sismicidad/MapServer/0/query?where=1%3D1&outFields=code,mag,magnitud,departamento,ref,profundidad,prof,lat,lon,fecha,hora,fechaevento&orderByFields=fechaevento%20DESC&resultRecordCount=25&f=geojson";

type IgpProps = {
  code?: string;
  mag?: string;
  magnitud?: number;
  departamento?: string;
  ref?: string;
  profundidad?: string;
  prof?: number;
  lat?: number;
  lon?: number;
  fecha?: number;
  hora?: string;
  fechaevento?: number;
};

type IgpFeature = {
  properties?: IgpProps;
  geometry?: { coordinates?: [number, number] };
};

type IgpFeed = { features?: IgpFeature[] };

function parseMagnitude(props: IgpProps): number | null {
  if (typeof props.magnitud === "number" && Number.isFinite(props.magnitud)) {
    return props.magnitud;
  }
  if (props.mag) {
    const n = Number(String(props.mag).replace(",", "."));
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function parseWhen(props: IgpProps): Date | null {
  const ms = props.fechaevento ?? props.fecha;
  if (typeof ms === "number" && Number.isFinite(ms)) return new Date(ms);
  return null;
}

export async function fetchIgpQuakes(): Promise<NormalizedQuake[]> {
  const res = await fetch(IGP_QUERY, {
    headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
  });
  if (!res.ok) {
    throw new Error(`IGP respondio ${res.status}`);
  }
  const data = (await res.json()) as IgpFeed;
  const out: NormalizedQuake[] = [];
  for (const feature of data.features ?? []) {
    const props = feature.properties ?? {};
    const mag = parseMagnitude(props);
    const when = parseWhen(props);
    const lat = props.lat ?? feature.geometry?.coordinates?.[1];
    const lon = props.lon ?? feature.geometry?.coordinates?.[0];
    const code = props.code;
    if (mag == null || !when || lat == null || lon == null || !code) continue;

    const placeParts = [props.ref, props.departamento, "Peru"].filter(Boolean);
    const depth =
      typeof props.prof === "number"
        ? props.prof
        : props.profundidad
          ? Number(String(props.profundidad).replace(",", "."))
          : null;

    out.push({
      source: "igp",
      sourceEventId: `igp:${code}`,
      magnitude: mag,
      place: placeParts.join(", "),
      latitude: lat,
      longitude: lon,
      depthKm: depth != null && Number.isFinite(depth) ? depth : null,
      occurredAt: when,
      tsunami: false,
      pagerAlert: null,
      sourceUrl: "https://www.igp.gob.pe/servicios/centro-sismologico-nacional",
    });
  }
  return out;
}
