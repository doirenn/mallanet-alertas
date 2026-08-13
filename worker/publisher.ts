import { claimPublishable, getEvent, getPost, updatePost } from "./db";
import { notifyTeam } from "./notify";
import type { Env, NormalizedQuake, QuakeEvent } from "./types";

const GRAPH = "https://graph.facebook.com/v21.0";

export function metaConfigured(env: Env): boolean {
  return Boolean(
    env.META_PAGE_ID && env.META_IG_USER_ID && env.META_PAGE_ACCESS_TOKEN,
  );
}

function eventToQuake(event: QuakeEvent): NormalizedQuake {
  return {
    source: event.source,
    sourceEventId: event.source_event_id,
    magnitude: event.magnitude,
    place: event.place,
    latitude: event.latitude,
    longitude: event.longitude,
    depthKm: event.depth_km,
    occurredAt: new Date(event.occurred_at),
    tsunami: Boolean(event.tsunami),
    pagerAlert: event.pager_alert,
    sourceUrl: event.source_url,
  };
}

async function graphJson(
  url: string,
  init?: RequestInit,
): Promise<Record<string, unknown>> {
  const res = await fetch(url, init);
  const data = (await res.json()) as Record<string, unknown>;
  if (!res.ok) {
    const err = data.error as { message?: string } | undefined;
    throw new Error(err?.message ?? `Meta Graph ${res.status}`);
  }
  return data;
}

async function waitForContainer(containerId: string, token: string): Promise<void> {
  for (let i = 0; i < 8; i += 1) {
    const data = await graphJson(
      `${GRAPH}/${containerId}?fields=status_code&access_token=${encodeURIComponent(token)}`,
    );
    const status = String(data.status_code ?? "");
    if (status === "FINISHED") return;
    if (status === "ERROR" || status === "EXPIRED") {
      throw new Error(`Contenedor Instagram ${status}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 1500));
  }
  throw new Error("Instagram no termino el contenedor a tiempo");
}

export async function publishToMeta(
  env: Env,
  input: { caption: string; imageUrl: string },
): Promise<{ instagramId: string; facebookId: string }> {
  if (!metaConfigured(env)) {
    throw new Error("Faltan META_PAGE_ID / META_IG_USER_ID / META_PAGE_ACCESS_TOKEN");
  }
  const token = env.META_PAGE_ACCESS_TOKEN as string;
  const igUser = env.META_IG_USER_ID as string;
  const pageId = env.META_PAGE_ID as string;

  const container = await graphJson(`${GRAPH}/${igUser}/media`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      image_url: input.imageUrl,
      caption: input.caption,
      access_token: token,
    }),
  });
  const creationId = String(container.id ?? "");
  if (!creationId) throw new Error("Instagram no devolvio creation_id");
  await waitForContainer(creationId, token);
  const published = await graphJson(`${GRAPH}/${igUser}/media_publish`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      creation_id: creationId,
      access_token: token,
    }),
  });

  const fb = await graphJson(`${GRAPH}/${pageId}/photos`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      url: input.imageUrl,
      caption: input.caption,
      access_token: token,
    }),
  });

  return {
    instagramId: String(published.id ?? ""),
    facebookId: String(fb.post_id ?? fb.id ?? ""),
  };
}

export async function publishPost(env: Env, postId: string): Promise<void> {
  const post = await getPost(env.DB, postId);
  if (!post) throw new Error("Post no encontrado");
  if (!post.image_key) throw new Error("El post no tiene imagen");

  const imageUrl = `${env.APP_URL}/media/${post.id}.png`;

  if (!metaConfigured(env)) {
    await updatePost(env.DB, post.id, {
      status: "published",
      instagram_post_id: "dry-run-instagram",
      facebook_post_id: "dry-run-facebook",
      published_at: new Date().toISOString(),
      error_message: null,
    });
    return;
  }

  const result = await publishToMeta(env, {
    caption: post.copy_feed,
    imageUrl,
  });
  await updatePost(env.DB, post.id, {
    status: "published",
    instagram_post_id: result.instagramId,
    facebook_post_id: result.facebookId,
    published_at: new Date().toISOString(),
    error_message: null,
  });
}

export async function runPublisher(env: Env): Promise<number> {
  const claimed = await claimPublishable(env.DB, 2);
  let done = 0;
  for (const post of claimed) {
    const event = await getEvent(env.DB, post.event_id);
    try {
      await publishPost(env, post.id);
      done += 1;
      const fresh = await getPost(env.DB, post.id);
      if (fresh && event) {
        await notifyTeam(env, {
          quake: eventToQuake(event),
          post: fresh,
          kind: "published",
        });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Error al publicar";
      await updatePost(env.DB, post.id, {
        status: "failed",
        error_message: message,
      });
      if (event) {
        await notifyTeam(env, {
          quake: eventToQuake(event),
          post,
          kind: "failed",
        });
      }
    }
  }
  return done;
}
