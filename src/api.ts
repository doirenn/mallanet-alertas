export type PostStatus =
  | "pending_review"
  | "queued_auto"
  | "approved"
  | "publishing"
  | "published"
  | "failed"
  | "rejected";

export type AlertPost = {
  id: string;
  event_id: string;
  status: PostStatus;
  decision: "auto" | "review";
  decision_reason: string;
  copy_feed: string;
  copy_short: string;
  image_key: string | null;
  instagram_post_id: string | null;
  facebook_post_id: string | null;
  error_message: string | null;
  approved_at: string | null;
  published_at: string | null;
  magnitude: number;
  place: string;
  region: "latam" | "world";
  source: string;
  occurred_at: string;
  source_url: string | null;
  tsunami: number;
  pager_alert: string | null;
  is_aftershock: number;
  updated_at: string;
};

export type Me = {
  authenticated: boolean;
  timezone?: string;
  metaConnected?: boolean;
  telegramConnected?: boolean;
  dryRun?: boolean;
  thresholds?: {
    latamReviewMin: number;
    latamAutoMin: number;
    worldReviewMin: number;
    worldAutoMin: number;
  };
};

export type IngestSummary = {
  fetched: number;
  created: number;
  skipped: number;
  errors: string[];
};

async function readJson<T>(res: Response): Promise<T> {
  const data = (await res.json()) as T & { error?: string };
  if (!res.ok) throw new Error(data.error ?? `Error ${res.status}`);
  return data;
}

export async function fetchMe(): Promise<Me> {
  const res = await fetch("/api/me");
  return readJson<Me>(res);
}

export async function login(password: string): Promise<void> {
  const res = await fetch("/api/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password }),
  });
  await readJson(res);
}

export async function logout(): Promise<void> {
  const res = await fetch("/api/logout", { method: "POST" });
  await readJson(res);
}

export async function fetchPosts(): Promise<AlertPost[]> {
  const res = await fetch("/api/posts");
  const data = await readJson<{ posts: AlertPost[] }>(res);
  return data.posts;
}

export type UnifySummary = {
  updated: number;
  skipped: number;
  failed: number;
  errors: string[];
};

export async function unifyTemplates(): Promise<UnifySummary> {
  const res = await fetch("/api/templates/unify", { method: "POST" });
  return readJson<UnifySummary>(res);
}

export async function ingestNow(): Promise<IngestSummary> {
  const res = await fetch("/api/ingest", { method: "POST" });
  return readJson<IngestSummary>(res);
}

export async function ingestDemo(input?: {
  magnitude?: number;
  place?: string;
  tsunami?: boolean;
  latitude?: number;
  longitude?: number;
  depthKm?: number;
  sourceUrl?: string;
  occurredAt?: string;
}): Promise<IngestSummary> {
  const res = await fetch("/api/ingest/demo", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input ?? {}),
  });
  return readJson<IngestSummary>(res);
}

export async function approvePost(
  id: string,
  copy?: { copy_feed?: string; copy_short?: string },
): Promise<void> {
  const res = await fetch(`/api/posts/${id}/approve`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(copy ?? {}),
  });
  await readJson(res);
}

export async function rejectPost(id: string): Promise<void> {
  const res = await fetch(`/api/posts/${id}/reject`, { method: "POST" });
  await readJson(res);
}

export async function publishDue(): Promise<number> {
  const res = await fetch("/api/publish-due", { method: "POST" });
  const data = await readJson<{ published: number }>(res);
  return data.published;
}

export function statusLabel(status: PostStatus): string {
  switch (status) {
    case "pending_review":
      return "Revision";
    case "queued_auto":
      return "Auto";
    case "approved":
      return "Aprobado";
    case "publishing":
      return "Publicando";
    case "published":
      return "Publicado";
    case "failed":
      return "Fallido";
    case "rejected":
      return "Rechazado";
  }
}

export function formatWhen(iso: string): string {
  return new Intl.DateTimeFormat("es-PE", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(iso));
}
