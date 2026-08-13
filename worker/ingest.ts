import { THRESHOLDS, TIMEZONE_DEFAULT } from "./config";
import { buildCopy } from "./copy";
import {
  findEventBySourceId,
  getSettings,
  insertEvent,
  insertPost,
  listPostsForRender,
  recentEvents,
  updatePost,
} from "./db";
import { classifyLocation } from "./geo";
import { isOfficialTemplate, renderAlertPng } from "./image";
import { notifyTeam } from "./notify";
import { decidePolicy, isAftershockOf } from "./policy";
import { fetchIgpQuakes } from "./sources/igp";
import { fetchUsgsQuakes } from "./sources/usgs";
import { randomId } from "./session";
import type { Env, NormalizedQuake, QuakeEvent } from "./types";

export type IngestSummary = {
  fetched: number;
  created: number;
  skipped: number;
  errors: string[];
};

async function storeImage(
  env: Env,
  postId: string,
  png: Uint8Array,
  svg: string,
): Promise<string> {
  const key = `alerts/${postId}.png`;
  await env.MEDIA.put(key, png, {
    httpMetadata: { contentType: "image/png" },
  });
  await env.MEDIA.put(`alerts/${postId}.svg`, svg, {
    httpMetadata: { contentType: "image/svg+xml" },
  });
  return key;
}

async function processQuake(
  env: Env,
  quake: NormalizedQuake,
  previous: QuakeEvent[],
  timeZone: string,
): Promise<"created" | "skipped" | "exists"> {
  const existing = await findEventBySourceId(env.DB, quake.sourceEventId);
  if (existing) return "exists";

  const { region, countryCode } = classifyLocation(
    quake.place,
    quake.latitude,
    quake.longitude,
  );
  const aftershock = previous.some((event) => isAftershockOf(quake, event));
  const copy = buildCopy(quake, region, timeZone);

  let imageOk = false;
  let svg = "";
  let png: Uint8Array | null = null;
  let imageError: string | null = null;
  try {
    const rendered = await renderAlertPng(quake, region, timeZone);
    svg = rendered.svg;
    png = rendered.png;
    imageOk = true;
  } catch (err) {
    imageOk = false;
    imageError = err instanceof Error ? err.message : "Error al renderizar imagen";
  }

  const policy = decidePolicy({
    quake,
    region,
    isAftershock: aftershock,
    imageOk,
    copyFeed: copy.feed,
  });

  const eventId = randomId();
  await insertEvent(env.DB, {
    id: eventId,
    source: quake.source,
    source_event_id: quake.sourceEventId,
    magnitude: quake.magnitude,
    place: quake.place,
    country_code: countryCode,
    region,
    latitude: quake.latitude,
    longitude: quake.longitude,
    depth_km: quake.depthKm,
    occurred_at: quake.occurredAt.toISOString(),
    tsunami: quake.tsunami ? 1 : 0,
    pager_alert: quake.pagerAlert,
    source_url: quake.sourceUrl,
    is_aftershock: aftershock ? 1 : 0,
  });

  if (policy.decision === "skip") return "skipped";

  const postId = randomId();
  let imageKey: string | null = null;
  if (png) {
    imageKey = await storeImage(env, postId, png, svg);
  }

  const status = policy.decision === "auto" ? "queued_auto" : "pending_review";
  await insertPost(env.DB, {
    id: postId,
    event_id: eventId,
    status,
    decision: policy.decision,
    decision_reason: policy.reason,
    copy_feed: copy.feed,
    copy_short: copy.short,
    image_key: imageKey,
    instagram_post_id: null,
    facebook_post_id: null,
    error_message: imageOk ? null : imageError,
    approved_at: null,
    published_at: null,
    notified_at: null,
  });

  const notified = await notifyTeam(env, {
    quake,
    post: {
      id: postId,
      status,
      decision: policy.decision,
      decision_reason: policy.reason,
      copy_feed: copy.feed,
    },
    kind: "draft",
  });
  if (notified) {
    await updatePost(env.DB, postId, { notified_at: new Date().toISOString() });
  }

  return "created";
}

export async function ingestQuakes(env: Env): Promise<IngestSummary> {
  const settings = await getSettings(env.DB);
  const timeZone = settings.timezone || TIMEZONE_DEFAULT;
  const previous = await recentEvents(env.DB, THRESHOLDS.aftershockMaxHours);
  const errors: string[] = [];
  let fetched = 0;
  let created = 0;
  let skipped = 0;

  const batches: NormalizedQuake[][] = [];
  try {
    batches.push(await fetchUsgsQuakes());
  } catch (err) {
    errors.push(err instanceof Error ? err.message : "Error USGS");
  }
  try {
    batches.push(await fetchIgpQuakes());
  } catch (err) {
    errors.push(err instanceof Error ? err.message : "Error IGP");
  }

  const seen = new Set<string>();
  for (const batch of batches) {
    fetched += batch.length;
    for (const quake of batch) {
      if (seen.has(quake.sourceEventId)) continue;
      seen.add(quake.sourceEventId);
      try {
        const result = await processQuake(env, quake, previous, timeZone);
        if (result === "created") created += 1;
        if (result === "skipped" || result === "exists") skipped += 1;
        if (result === "created") {
          previous.unshift({
            id: quake.sourceEventId,
            source: quake.source,
            source_event_id: quake.sourceEventId,
            magnitude: quake.magnitude,
            place: quake.place,
            country_code: null,
            region: classifyLocation(quake.place, quake.latitude, quake.longitude).region,
            latitude: quake.latitude,
            longitude: quake.longitude,
            depth_km: quake.depthKm,
            occurred_at: quake.occurredAt.toISOString(),
            tsunami: quake.tsunami ? 1 : 0,
            pager_alert: quake.pagerAlert,
            source_url: quake.sourceUrl,
            is_aftershock: 0,
            created_at: new Date().toISOString(),
          });
        }
      } catch (err) {
        errors.push(
          `${quake.sourceEventId}: ${err instanceof Error ? err.message : "error"}`,
        );
      }
    }
  }

  return { fetched, created, skipped, errors };
}

export function demoQuake(overrides?: Partial<NormalizedQuake>): NormalizedQuake {
  return {
    source: "demo",
    sourceEventId: `demo:${Date.now()}`,
    magnitude: 6.2,
    place: "Arequipa, Peru",
    latitude: -16.409,
    longitude: -71.537,
    depthKm: 42,
    occurredAt: new Date(),
    tsunami: false,
    pagerAlert: null,
    sourceUrl: null,
    ...overrides,
  };
}

function compactOverrides(
  overrides?: Partial<NormalizedQuake>,
): Partial<NormalizedQuake> {
  if (!overrides) return {};
  const clean: Partial<NormalizedQuake> = {};
  for (const [key, value] of Object.entries(overrides)) {
    if (value !== undefined) {
      (clean as Record<string, unknown>)[key] = value;
    }
  }
  return clean;
}

function eventToQuake(row: {
  source: NormalizedQuake["source"];
  source_event_id: string;
  magnitude: number;
  place: string;
  latitude: number;
  longitude: number;
  depth_km: number | null;
  occurred_at: string;
  tsunami: number;
  pager_alert: string | null;
  source_url: string | null;
}): NormalizedQuake {
  return {
    source: row.source,
    sourceEventId: row.source_event_id,
    magnitude: row.magnitude,
    place: row.place,
    latitude: row.latitude,
    longitude: row.longitude,
    depthKm: row.depth_km,
    occurredAt: new Date(row.occurred_at),
    tsunami: row.tsunami === 1,
    pagerAlert: row.pager_alert,
    sourceUrl: row.source_url,
  };
}

function isImageError(message: string | null): boolean {
  if (!message) return false;
  const text = message.toLowerCase();
  return (
    text.includes("imagen") ||
    text.includes("resvg") ||
    text.includes("render") ||
    text.includes("plantilla")
  );
}

export type UnifySummary = {
  updated: number;
  skipped: number;
  failed: number;
  errors: string[];
};

export async function unifyTemplates(env: Env): Promise<UnifySummary> {
  const settings = await getSettings(env.DB);
  const timeZone = settings.timezone || TIMEZONE_DEFAULT;
  const posts = await listPostsForRender(env.DB);
  const errors: string[] = [];
  let updated = 0;
  let skipped = 0;
  let failed = 0;

  for (const post of posts) {
    const existing = await env.MEDIA.get(`alerts/${post.id}.svg`);
    if (existing) {
      const svg = await existing.text();
      if (isOfficialTemplate(svg) && post.image_key) {
        skipped += 1;
        continue;
      }
    }

    try {
      const rendered = await renderAlertPng(
        eventToQuake(post),
        post.region,
        timeZone,
      );
      const imageKey = await storeImage(env, post.id, rendered.png, rendered.svg);
      await updatePost(env.DB, post.id, {
        image_key: imageKey,
        error_message: isImageError(post.error_message) ? null : post.error_message,
      });
      updated += 1;
    } catch (err) {
      failed += 1;
      errors.push(
        `${post.id}: ${err instanceof Error ? err.message : "error"}`,
      );
    }
  }

  return { updated, skipped, failed, errors };
}

export async function ingestDemo(
  env: Env,
  overrides?: Partial<NormalizedQuake>,
): Promise<IngestSummary> {
  const settings = await getSettings(env.DB);
  const timeZone = settings.timezone || TIMEZONE_DEFAULT;
  const previous = await recentEvents(env.DB, THRESHOLDS.aftershockMaxHours);
  const result = await processQuake(
    env,
    demoQuake(compactOverrides(overrides)),
    previous,
    timeZone,
  );
  return {
    fetched: 1,
    created: result === "created" ? 1 : 0,
    skipped: result === "created" ? 0 : 1,
    errors: [],
  };
}
