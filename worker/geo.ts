import { LATAM_COUNTRY_CODES, type LatamCountryCode } from "./config";
import type { Region } from "./types";

type CountryBox = {
  code: LatamCountryCode;
  names: string[];
  lat: [number, number];
  lon: [number, number];
};

const COUNTRY_BOXES: CountryBox[] = [
  { code: "PE", names: ["peru", "perú"], lat: [-18.4, 0.1], lon: [-81.4, -68.6] },
  { code: "CO", names: ["colombia"], lat: [-4.3, 13.5], lon: [-79.1, -66.8] },
  { code: "EC", names: ["ecuador"], lat: [-5.1, 1.7], lon: [-81.1, -75.1] },
  { code: "CL", names: ["chile"], lat: [-56.1, -17.5], lon: [-75.7, -66.3] },
  { code: "MX", names: ["mexico", "méxico"], lat: [14.5, 32.8], lon: [-118.5, -86.7] },
  { code: "GT", names: ["guatemala"], lat: [13.7, 17.9], lon: [-92.3, -88.2] },
  { code: "SV", names: ["el salvador"], lat: [13.1, 14.5], lon: [-90.2, -87.6] },
  { code: "HN", names: ["honduras"], lat: [12.9, 16.1], lon: [-89.4, -83.1] },
  { code: "NI", names: ["nicaragua"], lat: [10.7, 15.1], lon: [-87.8, -82.6] },
  { code: "CR", names: ["costa rica"], lat: [8.0, 11.3], lon: [-86.0, -82.5] },
  { code: "PA", names: ["panama", "panamá"], lat: [7.1, 9.7], lon: [-83.1, -77.1] },
  { code: "BO", names: ["bolivia"], lat: [-22.9, -9.6], lon: [-69.7, -57.4] },
  { code: "AR", names: ["argentina"], lat: [-55.1, -21.7], lon: [-73.6, -53.5] },
  { code: "VE", names: ["venezuela"], lat: [0.6, 12.3], lon: [-73.4, -59.7] },
  { code: "BR", names: ["brazil", "brasil"], lat: [-33.8, 5.3], lon: [-74.0, -34.7] },
];

const LATAM_SET = new Set<string>(LATAM_COUNTRY_CODES);

export function haversineKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const r = 6371;
  const p1 = (lat1 * Math.PI) / 180;
  const p2 = (lat2 * Math.PI) / 180;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(p1) * Math.cos(p2) * Math.sin(dLon / 2) ** 2;
  return 2 * r * Math.asin(Math.min(1, Math.sqrt(a)));
}

function inBox(lat: number, lon: number, box: CountryBox): boolean {
  return lat >= box.lat[0] && lat <= box.lat[1] && lon >= box.lon[0] && lon <= box.lon[1];
}

export function countryFromPlace(place: string): LatamCountryCode | null {
  const lower = place.toLowerCase();
  for (const box of COUNTRY_BOXES) {
    if (box.names.some((name) => lower.includes(name))) return box.code;
  }
  return null;
}

export function countryFromPoint(lat: number, lon: number): LatamCountryCode | null {
  for (const box of COUNTRY_BOXES) {
    if (inBox(lat, lon, box)) return box.code;
  }
  return null;
}

export function classifyLocation(
  place: string,
  lat: number,
  lon: number,
): { region: Region; countryCode: LatamCountryCode | null } {
  const fromPlace = countryFromPlace(place);
  const fromPoint = countryFromPoint(lat, lon);
  const countryCode = fromPlace ?? fromPoint;
  if (countryCode && LATAM_SET.has(countryCode)) {
    return { region: "latam", countryCode };
  }
  return { region: "world", countryCode: null };
}

export function formatLocalTime(iso: string, timeZone: string): string {
  const date = new Date(iso);
  return new Intl.DateTimeFormat("es-PE", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}
