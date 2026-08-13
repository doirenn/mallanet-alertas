import { TIMEZONE_DEFAULT } from "./config";
import { formatLocalTime } from "./geo";
import type { NormalizedQuake, Region } from "./types";

const SOURCE_LABEL: Record<string, string> = {
  usgs: "USGS",
  igp: "IGP",
  demo: "DEMO",
};

export function buildCopy(
  quake: NormalizedQuake,
  region: Region,
  timeZone = TIMEZONE_DEFAULT,
): { feed: string; short: string } {
  const source = SOURCE_LABEL[quake.source] ?? quake.source.toUpperCase();
  const when = formatLocalTime(quake.occurredAt.toISOString(), timeZone);
  const depth =
    quake.depthKm != null ? `Profundidad ${Math.round(quake.depthKm)} km. ` : "";
  const regionNote =
    region === "latam"
      ? "Si lo sentiste, alejate de ventanas y espera indicaciones oficiales."
      : "Dato de fuente oficial. Espera confirmacion de autoridades locales.";

  const tsunamiNote = quake.tsunami
    ? " La fuente oficial marco bandera de tsunami. Espera confirmacion."
    : "";

  const feed = [
    `Sismo de magnitud ${quake.magnitude.toFixed(1)} reportado cerca de ${quake.place}.`,
    `Hora local ${when}.`,
    depth.trim(),
    `Fuente: ${source}.${tsunamiNote}`,
    regionNote,
  ]
    .filter(Boolean)
    .join(" ");

  const short = `Sismo M${quake.magnitude.toFixed(1)} cerca de ${quake.place}. ${when}. Fuente: ${source}.`;

  return { feed, short };
}
