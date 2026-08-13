import type {
  AlertPost,
  AlertPostView,
  PostStatus,
  QuakeEvent,
  Settings,
} from "./types";

export async function getSettings(db: D1Database): Promise<Settings> {
  const row = await db.prepare("SELECT * FROM settings WHERE id = 1").first<Settings>();
  if (!row) throw new Error("Falta la fila de settings");
  return row;
}

export async function createSession(
  db: D1Database,
  id: string,
  expiresAt: string,
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO sessions (id, created_at, expires_at)
       VALUES (?, datetime('now'), ?)`,
    )
    .bind(id, expiresAt)
    .run();
}

export async function getValidSession(db: D1Database, id: string): Promise<boolean> {
  const row = await db
    .prepare(
      `SELECT id FROM sessions
       WHERE id = ? AND expires_at > datetime('now')`,
    )
    .bind(id)
    .first();
  return Boolean(row);
}

export async function deleteSession(db: D1Database, id: string): Promise<void> {
  await db.prepare("DELETE FROM sessions WHERE id = ?").bind(id).run();
}

export async function findEventBySourceId(
  db: D1Database,
  sourceEventId: string,
): Promise<QuakeEvent | null> {
  return (
    (await db
      .prepare("SELECT * FROM events WHERE source_event_id = ?")
      .bind(sourceEventId)
      .first<QuakeEvent>()) ?? null
  );
}

export async function recentEvents(db: D1Database, hours: number): Promise<QuakeEvent[]> {
  const since = new Date(Date.now() - hours * 3_600_000).toISOString();
  const result = await db
    .prepare(
      `SELECT * FROM events
       WHERE occurred_at >= ?
       ORDER BY occurred_at DESC`,
    )
    .bind(since)
    .all<QuakeEvent>();
  return result.results ?? [];
}

export async function insertEvent(
  db: D1Database,
  event: Omit<QuakeEvent, "created_at">,
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO events (
        id, source, source_event_id, magnitude, place, country_code, region,
        latitude, longitude, depth_km, occurred_at, tsunami, pager_alert,
        source_url, is_aftershock, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
    )
    .bind(
      event.id,
      event.source,
      event.source_event_id,
      event.magnitude,
      event.place,
      event.country_code,
      event.region,
      event.latitude,
      event.longitude,
      event.depth_km,
      event.occurred_at,
      event.tsunami,
      event.pager_alert,
      event.source_url,
      event.is_aftershock,
    )
    .run();
}

export async function insertPost(
  db: D1Database,
  post: Omit<AlertPost, "created_at" | "updated_at">,
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO posts (
        id, event_id, status, decision, decision_reason, copy_feed, copy_short,
        image_key, instagram_post_id, facebook_post_id, error_message,
        approved_at, published_at, notified_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`,
    )
    .bind(
      post.id,
      post.event_id,
      post.status,
      post.decision,
      post.decision_reason,
      post.copy_feed,
      post.copy_short,
      post.image_key,
      post.instagram_post_id,
      post.facebook_post_id,
      post.error_message,
      post.approved_at,
      post.published_at,
      post.notified_at,
    )
    .run();
}

export async function getEvent(db: D1Database, id: string): Promise<QuakeEvent | null> {
  return (
    (await db.prepare("SELECT * FROM events WHERE id = ?").bind(id).first<QuakeEvent>()) ??
    null
  );
}

export async function getPost(db: D1Database, id: string): Promise<AlertPost | null> {
  return (
    (await db.prepare("SELECT * FROM posts WHERE id = ?").bind(id).first<AlertPost>()) ??
    null
  );
}

export type PostRenderRow = AlertPostView & {
  latitude: number;
  longitude: number;
  depth_km: number | null;
  source_event_id: string;
};

export async function listPostsForRender(
  db: D1Database,
): Promise<PostRenderRow[]> {
  const result = await db
    .prepare(
      `SELECT p.*, e.magnitude, e.place, e.region, e.source, e.occurred_at,
              e.source_url, e.tsunami, e.pager_alert, e.is_aftershock,
              e.latitude, e.longitude, e.depth_km, e.source_event_id
       FROM posts p
       JOIN events e ON e.id = p.event_id
       ORDER BY e.occurred_at DESC`,
    )
    .all<PostRenderRow>();
  return result.results ?? [];
}

export async function listPosts(
  db: D1Database,
  status?: PostStatus | "all",
): Promise<AlertPostView[]> {
  const sql =
    !status || status === "all"
      ? `SELECT p.*, e.magnitude, e.place, e.region, e.source, e.occurred_at,
                e.source_url, e.tsunami, e.pager_alert, e.is_aftershock
         FROM posts p
         JOIN events e ON e.id = p.event_id
         ORDER BY e.occurred_at DESC`
      : `SELECT p.*, e.magnitude, e.place, e.region, e.source, e.occurred_at,
                e.source_url, e.tsunami, e.pager_alert, e.is_aftershock
         FROM posts p
         JOIN events e ON e.id = p.event_id
         WHERE p.status = ?
         ORDER BY e.occurred_at DESC`;
  const stmt = db.prepare(sql);
  const result = status && status !== "all" ? await stmt.bind(status).all<AlertPostView>() : await stmt.all<AlertPostView>();
  return result.results ?? [];
}

export async function updatePost(
  db: D1Database,
  id: string,
  patch: Partial<
    Pick<
      AlertPost,
      | "status"
      | "copy_feed"
      | "copy_short"
      | "image_key"
      | "instagram_post_id"
      | "facebook_post_id"
      | "error_message"
      | "approved_at"
      | "published_at"
      | "notified_at"
    >
  >,
): Promise<AlertPost | null> {
  const current = await getPost(db, id);
  if (!current) return null;
  await db
    .prepare(
      `UPDATE posts SET
        status = ?,
        copy_feed = ?,
        copy_short = ?,
        image_key = ?,
        instagram_post_id = ?,
        facebook_post_id = ?,
        error_message = ?,
        approved_at = ?,
        published_at = ?,
        notified_at = ?,
        updated_at = datetime('now')
      WHERE id = ?`,
    )
    .bind(
      patch.status ?? current.status,
      patch.copy_feed ?? current.copy_feed,
      patch.copy_short ?? current.copy_short,
      patch.image_key === undefined ? current.image_key : patch.image_key,
      patch.instagram_post_id === undefined
        ? current.instagram_post_id
        : patch.instagram_post_id,
      patch.facebook_post_id === undefined
        ? current.facebook_post_id
        : patch.facebook_post_id,
      patch.error_message === undefined ? current.error_message : patch.error_message,
      patch.approved_at === undefined ? current.approved_at : patch.approved_at,
      patch.published_at === undefined ? current.published_at : patch.published_at,
      patch.notified_at === undefined ? current.notified_at : patch.notified_at,
      id,
    )
    .run();
  return getPost(db, id);
}

export async function claimPublishable(db: D1Database, limit = 2): Promise<AlertPost[]> {
  const due = await db
    .prepare(
      `SELECT * FROM posts
       WHERE status IN ('queued_auto', 'approved')
       ORDER BY created_at ASC
       LIMIT ?`,
    )
    .bind(limit)
    .all<AlertPost>();
  const posts = due.results ?? [];
  const claimed: AlertPost[] = [];
  for (const post of posts) {
    const result = await db
      .prepare(
        `UPDATE posts
         SET status = 'publishing', updated_at = datetime('now')
         WHERE id = ? AND status IN ('queued_auto', 'approved')`,
      )
      .bind(post.id)
      .run();
    if ((result.meta.changes ?? 0) > 0) {
      claimed.push({ ...post, status: "publishing" });
    }
  }
  return claimed;
}
