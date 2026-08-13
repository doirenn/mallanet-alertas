import { COPY_FORBIDDEN, NEVER_AUTO_PAGER, THRESHOLDS } from "./config";
import { haversineKm } from "./geo";
import type { Decision, NormalizedQuake, QuakeEvent, Region } from "./types";

export type PolicyInput = {
  quake: NormalizedQuake;
  region: Region;
  isAftershock: boolean;
  imageOk: boolean;
  copyFeed: string;
};

export type PolicyResult = {
  decision: Decision;
  reason: string;
};

export function isAftershockOf(
  quake: NormalizedQuake,
  previous: Pick<
    QuakeEvent,
    "latitude" | "longitude" | "occurred_at" | "magnitude"
  >,
): boolean {
  const hours =
    Math.abs(quake.occurredAt.getTime() - new Date(previous.occurred_at).getTime()) /
    3_600_000;
  if (hours > THRESHOLDS.aftershockMaxHours) return false;
  const km = haversineKm(
    quake.latitude,
    quake.longitude,
    previous.latitude,
    previous.longitude,
  );
  if (km > THRESHOLDS.aftershockMaxKm) return false;
  return quake.magnitude <= previous.magnitude - 0.3;
}

export function reviewMinimum(region: Region): number {
  return region === "latam" ? THRESHOLDS.latamReviewMin : THRESHOLDS.worldReviewMin;
}

export function autoMinimum(region: Region): number {
  return region === "latam" ? THRESHOLDS.latamAutoMin : THRESHOLDS.worldAutoMin;
}

function copyHasForbidden(text: string): boolean {
  const lower = text.toLowerCase();
  return COPY_FORBIDDEN.some((word) => lower.includes(word));
}

export function decidePolicy(input: PolicyInput): PolicyResult {
  const { quake, region, isAftershock, imageOk, copyFeed } = input;
  const mag = quake.magnitude;
  const reviewMin = reviewMinimum(region);

  if (mag < reviewMin) {
    return {
      decision: "skip",
      reason: `Magnitud ${mag} bajo el umbral de revision ${reviewMin} (${region})`,
    };
  }

  if (isAftershock && mag < THRESHOLDS.aftershockSkipMax) {
    return {
      decision: "skip",
      reason: `Replica por debajo de ${THRESHOLDS.aftershockSkipMax}`,
    };
  }

  if (!imageOk) {
    return { decision: "review", reason: "La plantilla de imagen no se genero" };
  }

  if (copyHasForbidden(copyFeed)) {
    return {
      decision: "review",
      reason: "El copy toco un tema prohibido para auto (danos o evacuacion)",
    };
  }

  if (isAftershock) {
    return { decision: "review", reason: "Replica: siempre revision" };
  }

  if (quake.tsunami) {
    return {
      decision: "review",
      reason: "Bandera de tsunami en la fuente: nunca auto",
    };
  }

  const pager = quake.pagerAlert?.toLowerCase() ?? "";
  if ((NEVER_AUTO_PAGER as readonly string[]).includes(pager)) {
    return {
      decision: "review",
      reason: `Alerta PAGER ${pager}: nunca auto`,
    };
  }

  const autoMin = autoMinimum(region);
  if (mag >= autoMin) {
    return {
      decision: "auto",
      reason: `Sismo fuerte ${mag} en ${region} (auto >= ${autoMin})`,
    };
  }

  return {
    decision: "review",
    reason: `Magnitud ${mag} en ${region} entra a cola de revision`,
  };
}
