import { Resvg } from "@cf-wasm/resvg/workerd";
import displayFont from "./assets/Nunito-Black.ttf";
import bodyFont from "./assets/SourceSans3.ttf";
import markBuffer from "./assets/mallanet-mark.png";
import { TIMEZONE_DEFAULT } from "./config";
import { formatLocalTime } from "./geo";
import type { NormalizedQuake, Region } from "./types";

export const TEMPLATE_ID = "mallanet-v3";

const DISPLAY = "Nunito";
const BODY = "Source Sans 3";

function asBytes(buffer: ArrayBuffer | Uint8Array): Uint8Array {
  return buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    const slice = bytes.subarray(i, i + chunk);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function wrapPlace(place: string, max = 26): string[] {
  const words = place.split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length > max && current) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 2);
}

export function buildAlertSvg(
  quake: NormalizedQuake,
  region: Region,
  timeZone = TIMEZONE_DEFAULT,
  markDataUri?: string,
): string {
  const source =
    quake.source === "igp" ? "IGP" : quake.source === "usgs" ? "USGS" : "DEMO";
  const when = formatLocalTime(quake.occurredAt.toISOString(), timeZone);
  const depth =
    quake.depthKm != null ? `${Math.round(quake.depthKm)} km` : "s/d";
  const lines = wrapPlace(quake.place);
  const placeTspans = lines
    .map((line, i) => {
      const y = 292 + i * 42;
      return `<text x="48" y="${y}" fill="#0D1650" font-size="34" font-family="${DISPLAY}" font-weight="800">${escapeXml(line)}</text>`;
    })
    .join("");
  const regionLabel = region === "latam" ? "LATAM" : "MUNDO";
  const mag = quake.magnitude.toFixed(1);
  const mark = markDataUri
    ? `<image href="${markDataUri}" x="48" y="28" width="64" height="64" />`
    : "";

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1080" viewBox="0 0 1080 1080" data-template="${TEMPLATE_ID}">
  <rect width="1080" height="1080" fill="#FFFFFF"/>
  <rect width="1080" height="10" fill="#4BACF1"/>

  ${mark}
  <text x="128" y="58" font-size="30" font-family="${DISPLAY}" font-weight="800">
    <tspan fill="#045EBA">Mallanet</tspan><tspan fill="#4BACF1">.org</tspan>
  </text>
  <text x="128" y="86" fill="#1874C7" font-size="15" font-family="${DISPLAY}" font-weight="800">ALERTA SISMICA</text>

  <text x="48" y="168" fill="#0D1650" font-size="58" font-family="${DISPLAY}" font-weight="800">AlertaSismica</text>
  <text x="48" y="208" fill="#1874C7" font-size="18" font-family="${DISPLAY}" font-weight="800">DATO OFICIAL, SIN DANOS AFIRMADOS</text>
  ${placeTspans}

  <rect x="48" y="390" width="984" height="200" rx="18" fill="#EFF6FC"/>
  <text x="80" y="430" fill="#1874C7" font-size="16" font-family="${DISPLAY}" font-weight="800">MAGNITUD</text>
  <text x="80" y="560" fill="#0D1650" font-size="140" font-family="${DISPLAY}" font-weight="800">${escapeXml(mag)}</text>
  <text x="1000" y="560" fill="#5B6B82" font-size="20" font-family="${BODY}" font-weight="600" text-anchor="end">${regionLabel}</text>

  <rect x="0" y="614" width="1080" height="168" fill="#F9FBFD"/>
  <g transform="translate(180,668)">
    <circle r="34" fill="#FFFFFF" stroke="#1874C7" stroke-width="3"/>
    <circle r="20" fill="none" stroke="#0D1650" stroke-width="2.5"/>
    <line x1="0" y1="0" x2="0" y2="-11" stroke="#0D1650" stroke-width="2.5" stroke-linecap="round"/>
    <line x1="0" y1="0" x2="8" y2="6" stroke="#1874C7" stroke-width="2.5" stroke-linecap="round"/>
  </g>
  <text x="180" y="726" fill="#0D1650" font-size="15" font-family="${DISPLAY}" font-weight="800" text-anchor="middle">HORA</text>
  <text x="180" y="754" fill="#33445C" font-size="16" font-family="${BODY}" font-weight="600" text-anchor="middle">${escapeXml(when)}</text>

  <g transform="translate(540,668)">
    <circle r="34" fill="#FFFFFF" stroke="#1874C7" stroke-width="3"/>
    <path d="M-12 8 L0 18 L12 8" fill="none" stroke="#0D1650" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M-12 -2 L0 8 L12 -2" fill="none" stroke="#0D1650" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M-12 -12 L0 -2 L12 -12" fill="none" stroke="#1874C7" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
  <text x="540" y="726" fill="#0D1650" font-size="15" font-family="${DISPLAY}" font-weight="800" text-anchor="middle">PROFUNDIDAD</text>
  <text x="540" y="754" fill="#33445C" font-size="16" font-family="${BODY}" font-weight="600" text-anchor="middle">${escapeXml(depth)}</text>

  <g transform="translate(900,668)">
    <circle r="34" fill="#FFFFFF" stroke="#1874C7" stroke-width="3"/>
    <path d="M0 -14 C-9 -14 -14 -8 -14 -3 C-14 6 0 16 0 16 C0 16 14 6 14 -3 C14 -8 9 -14 0 -14Z" fill="none" stroke="#0D1650" stroke-width="2.5"/>
    <circle cx="0" cy="-4" r="4" fill="#1874C7"/>
  </g>
  <text x="900" y="726" fill="#0D1650" font-size="15" font-family="${DISPLAY}" font-weight="800" text-anchor="middle">FUENTE</text>
  <text x="900" y="754" fill="#33445C" font-size="16" font-family="${BODY}" font-weight="600" text-anchor="middle">${escapeXml(source)}</text>

  <rect x="0" y="782" width="540" height="96" fill="#0D1650"/>
  <rect x="78" y="806" width="280" height="48" rx="24" fill="#FFFFFF"/>
  <text x="218" y="838" fill="#0D1650" font-size="20" font-family="${DISPLAY}" font-weight="800" text-anchor="middle">mallanet.org</text>
  <rect x="540" y="782" width="540" height="96" fill="#1874C7"/>
  <text x="810" y="822" fill="#FFFFFF" font-size="16" font-family="${DISPLAY}" font-weight="800" text-anchor="middle">ESPERA INDICACIONES</text>
  <text x="810" y="850" fill="#D6E9FA" font-size="16" font-family="${BODY}" font-weight="600" text-anchor="middle">Fuente oficial  ·  ${regionLabel}</text>

  <rect x="0" y="878" width="1080" height="122" fill="#EFF6FC"/>
  <text x="180" y="930" fill="#0D1650" font-size="14" font-family="${DISPLAY}" font-weight="800" text-anchor="middle">INFORMAR ES PREVENIR</text>
  <text x="180" y="956" fill="#5B6B82" font-size="14" font-family="${BODY}" font-weight="400" text-anchor="middle">Dato oficial, sin danos</text>
  <text x="540" y="930" fill="#0D1650" font-size="14" font-family="${DISPLAY}" font-weight="800" text-anchor="middle">ESPERA AUTORIDADES</text>
  <text x="540" y="956" fill="#5B6B82" font-size="14" font-family="${BODY}" font-weight="400" text-anchor="middle">Alejate de ventanas</text>
  <text x="900" y="930" fill="#0D1650" font-size="14" font-family="${DISPLAY}" font-weight="800" text-anchor="middle">REGISTRO COMPARTIDO</text>
  <text x="900" y="956" fill="#5B6B82" font-size="14" font-family="${BODY}" font-weight="400" text-anchor="middle">mallanet.org</text>

  <rect x="0" y="1000" width="1080" height="80" fill="#0D1650"/>
  <text x="48" y="1048" fill="#FFFFFF" font-size="20" font-family="${DISPLAY}" font-weight="800">mallanet.org</text>
  <text x="1032" y="1048" fill="#4BACF1" font-size="16" font-family="${DISPLAY}" font-weight="800" text-anchor="end">ALERTA  ·  ${regionLabel}  ·  ${escapeXml(source)}</text>
</svg>`;
}

export async function renderAlertPng(
  quake: NormalizedQuake,
  region: Region,
  timeZone = TIMEZONE_DEFAULT,
): Promise<{ svg: string; png: Uint8Array }> {
  const markDataUri = `data:image/png;base64,${bytesToBase64(asBytes(markBuffer))}`;
  const svg = buildAlertSvg(quake, region, timeZone, markDataUri);
  const resvg = await Resvg.async(svg, {
    fitTo: { mode: "width", value: 1080 },
    font: {
      fontBuffers: [asBytes(displayFont), asBytes(bodyFont)],
      defaultFontFamily: BODY,
      sansSerifFamily: BODY,
    },
  });
  const png = resvg.render().asPng();
  return { svg, png };
}

export function isOfficialTemplate(svg: string): boolean {
  return svg.includes(`data-template="${TEMPLATE_ID}"`);
}
