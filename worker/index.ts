import { Hono } from "hono";
import type { Context } from "hono";
import { getCookie } from "hono/cookie";
import { THRESHOLDS } from "./config";
import {
  createSession,
  deleteSession,
  getPost,
  getSettings,
  getValidSession,
  listPosts,
  updatePost,
} from "./db";
import { ingestDemo, ingestQuakes, unifyTemplates } from "./ingest";
import { metaConfigured, runPublisher } from "./publisher";
import { telegramConfigured } from "./notify";
import {
  clearSessionCookieHeader,
  getSessionCookieName,
  randomId,
  sessionCookieHeader,
  sessionExpiryIso,
  signValue,
  verifySignedValue,
} from "./session";
import type { Env, PostStatus } from "./types";

type AppEnv = { Bindings: Env };

const app = new Hono<AppEnv>();

async function requireSession(c: Context<AppEnv>): Promise<string | null> {
  const signed = getCookie(c, getSessionCookieName());
  if (!signed) return null;
  const sessionId = await verifySignedValue(signed, c.env.SESSION_SECRET);
  if (!sessionId) return null;
  const ok = await getValidSession(c.env.DB, sessionId);
  return ok ? sessionId : null;
}

function jsonError(message: string, status = 400) {
  return Response.json({ error: message }, { status });
}

app.get("/api/health", (c) => c.json({ ok: true }));

app.get("/api/me", async (c) => {
  const sessionId = await requireSession(c);
  if (!sessionId) return c.json({ authenticated: false });
  const settings = await getSettings(c.env.DB);
  return c.json({
    authenticated: true,
    timezone: settings.timezone,
    metaConnected: metaConfigured(c.env),
    telegramConnected: telegramConfigured(c.env),
    dryRun: !metaConfigured(c.env),
    thresholds: THRESHOLDS,
  });
});

app.post("/api/login", async (c) => {
  const body = await c.req
    .json<{ password?: string }>()
    .catch(() => ({ password: undefined }));
  if (c.env.LOGIN_PASSWORD && body.password !== c.env.LOGIN_PASSWORD) {
    return jsonError("Clave incorrecta", 401);
  }
  const sessionId = randomId();
  await createSession(c.env.DB, sessionId, sessionExpiryIso());
  const signed = await signValue(sessionId, c.env.SESSION_SECRET);
  const secure = c.env.APP_URL.startsWith("https");
  c.header("Set-Cookie", sessionCookieHeader(signed, secure));
  return c.json({ ok: true });
});

app.post("/api/logout", async (c) => {
  const sessionId = await requireSession(c);
  if (sessionId) await deleteSession(c.env.DB, sessionId);
  const secure = c.env.APP_URL.startsWith("https");
  c.header("Set-Cookie", clearSessionCookieHeader(secure));
  return c.json({ ok: true });
});

app.get("/api/posts", async (c) => {
  const sessionId = await requireSession(c);
  if (!sessionId) return jsonError("No autenticado", 401);
  const status = (c.req.query("status") as PostStatus | "all" | undefined) ?? "all";
  const posts = await listPosts(c.env.DB, status);
  return c.json({ posts });
});

app.post("/api/ingest", async (c) => {
  const sessionId = await requireSession(c);
  if (!sessionId) return jsonError("No autenticado", 401);
  const summary = await ingestQuakes(c.env);
  return c.json(summary);
});

app.post("/api/ingest/demo", async (c) => {
  const sessionId = await requireSession(c);
  if (!sessionId) return jsonError("No autenticado", 401);
  const body = await c.req
    .json<{
      magnitude?: number;
      place?: string;
      tsunami?: boolean;
      latitude?: number;
      longitude?: number;
      depthKm?: number;
      sourceUrl?: string;
      occurredAt?: string;
    }>()
    .catch(() => ({
      magnitude: undefined as number | undefined,
      place: undefined as string | undefined,
      tsunami: undefined as boolean | undefined,
      latitude: undefined as number | undefined,
      longitude: undefined as number | undefined,
      depthKm: undefined as number | undefined,
      sourceUrl: undefined as string | undefined,
      occurredAt: undefined as string | undefined,
    }));
  const summary = await ingestDemo(c.env, {
    magnitude: body.magnitude,
    place: body.place,
    tsunami: body.tsunami,
    latitude: body.latitude,
    longitude: body.longitude,
    depthKm: body.depthKm,
    sourceUrl: body.sourceUrl,
    occurredAt: body.occurredAt ? new Date(body.occurredAt) : undefined,
  });
  return c.json(summary);
});

app.post("/api/posts/:id/approve", async (c) => {
  const sessionId = await requireSession(c);
  if (!sessionId) return jsonError("No autenticado", 401);
  const post = await getPost(c.env.DB, c.req.param("id"));
  if (!post) return jsonError("Post no encontrado", 404);
  if (post.status !== "pending_review" && post.status !== "failed") {
    return jsonError("Solo se aprueban posts en revision o fallidos");
  }
  const body = await c.req
    .json<{ copy_feed?: string; copy_short?: string }>()
    .catch(() => ({
      copy_feed: undefined as string | undefined,
      copy_short: undefined as string | undefined,
    }));
  const updated = await updatePost(c.env.DB, post.id, {
    status: "approved",
    copy_feed: body.copy_feed,
    copy_short: body.copy_short,
    approved_at: new Date().toISOString(),
    error_message: null,
  });
  return c.json({ post: updated });
});

app.post("/api/posts/:id/reject", async (c) => {
  const sessionId = await requireSession(c);
  if (!sessionId) return jsonError("No autenticado", 401);
  const post = await getPost(c.env.DB, c.req.param("id"));
  if (!post) return jsonError("Post no encontrado", 404);
  if (post.status === "published" || post.status === "publishing") {
    return jsonError("No se puede rechazar un post ya publicado");
  }
  const updated = await updatePost(c.env.DB, post.id, { status: "rejected" });
  return c.json({ post: updated });
});

app.post("/api/templates/unify", async (c) => {
  const sessionId = await requireSession(c);
  if (!sessionId) return jsonError("No autenticado", 401);
  const summary = await unifyTemplates(c.env);
  return c.json(summary);
});

app.post("/api/publish-due", async (c) => {
  const sessionId = await requireSession(c);
  if (!sessionId) return jsonError("No autenticado", 401);
  const published = await runPublisher(c.env);
  return c.json({ published });
});

app.get("/media/:file", async (c) => {
  const file = c.req.param("file");
  const id = file.replace(/\.png$/i, "");
  if (!id || id === file) return c.notFound();
  const object = await c.env.MEDIA.get(`alerts/${id}.png`);
  if (!object) return c.notFound();
  return new Response(object.body, {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "no-store",
    },
  });
});

async function handleAssetOrSpa(request: Request, env: Env): Promise<Response> {
  if (!env.ASSETS) {
    return new Response("Frontend no construido. Ejecuta npm run build.", {
      status: 503,
    });
  }
  return env.ASSETS.fetch(request);
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext) {
    const url = new URL(request.url);
    if (
      url.pathname.startsWith("/api/") ||
      url.pathname.startsWith("/media/")
    ) {
      return app.fetch(request, env, ctx);
    }
    return handleAssetOrSpa(request, env);
  },
  async scheduled(
    _controller: ScheduledController,
    env: Env,
    ctx: ExecutionContext,
  ) {
    ctx.waitUntil(
      (async () => {
        await ingestQuakes(env);
        await runPublisher(env);
      })(),
    );
  },
};
