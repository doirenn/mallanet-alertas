export type Env = {
  DB: D1Database;
  MEDIA: R2Bucket;
  ASSETS: Fetcher;
  SESSION_SECRET: string;
  APP_URL: string;
  LOGIN_PASSWORD?: string;
  META_PAGE_ID?: string;
  META_IG_USER_ID?: string;
  META_PAGE_ACCESS_TOKEN?: string;
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_CHAT_ID?: string;
};

export type Region = "latam" | "world";

export type EventSource = "usgs" | "igp" | "demo";

export type PostStatus =
  | "pending_review"
  | "queued_auto"
  | "approved"
  | "publishing"
  | "published"
  | "failed"
  | "rejected";

export type Decision = "auto" | "review" | "skip";

export type QuakeEvent = {
  id: string;
  source: EventSource;
  source_event_id: string;
  magnitude: number;
  place: string;
  country_code: string | null;
  region: Region;
  latitude: number;
  longitude: number;
  depth_km: number | null;
  occurred_at: string;
  tsunami: number;
  pager_alert: string | null;
  source_url: string | null;
  is_aftershock: number;
  created_at: string;
};

export type AlertPost = {
  id: string;
  event_id: string;
  status: PostStatus;
  decision: Exclude<Decision, "skip">;
  decision_reason: string;
  copy_feed: string;
  copy_short: string;
  image_key: string | null;
  instagram_post_id: string | null;
  facebook_post_id: string | null;
  error_message: string | null;
  approved_at: string | null;
  published_at: string | null;
  notified_at: string | null;
  created_at: string;
  updated_at: string;
};

export type AlertPostView = AlertPost & {
  magnitude: number;
  place: string;
  region: Region;
  source: EventSource;
  occurred_at: string;
  source_url: string | null;
  tsunami: number;
  pager_alert: string | null;
  is_aftershock: number;
};

export type NormalizedQuake = {
  source: EventSource;
  sourceEventId: string;
  magnitude: number;
  place: string;
  latitude: number;
  longitude: number;
  depthKm: number | null;
  occurredAt: Date;
  tsunami: boolean;
  pagerAlert: string | null;
  sourceUrl: string | null;
};

export type Settings = {
  id: number;
  timezone: string;
  updated_at: string;
};
