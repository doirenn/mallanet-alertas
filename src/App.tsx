import { useEffect, useMemo, useState } from "react";
import {
  approvePost,
  fetchMe,
  fetchPosts,
  formatWhen,
  ingestDemo,
  ingestNow,
  login,
  logout,
  publishDue,
  rejectPost,
  statusLabel,
  unifyTemplates,
  type AlertPost,
  type Me,
  type PostStatus,
} from "./api";

function BrandLockup() {
  return (
    <div className="brand-lockup">
      <img className="brand-mark" src="/mallanet-mark.png" alt="Mallanet" />
      <div>
        <p className="wordmark">
          Mallanet<span className="tld">.org</span>
        </p>
        <h1 className="brand">Alertas</h1>
      </div>
    </div>
  );
}

const FILTERS: Array<PostStatus | "all"> = [
  "all",
  "pending_review",
  "queued_auto",
  "approved",
  "published",
  "failed",
  "rejected",
];

export default function App() {
  const [me, setMe] = useState<Me | null>(null);
  const [posts, setPosts] = useState<AlertPost[]>([]);
  const [filter, setFilter] = useState<PostStatus | "all">("all");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const counts = useMemo(() => {
    const base: Record<string, number> = { all: posts.length };
    for (const status of FILTERS) {
      if (status !== "all") base[status] = 0;
    }
    for (const post of posts) base[post.status] = (base[post.status] ?? 0) + 1;
    return base;
  }, [posts]);

  async function refresh() {
    const profile = await fetchMe();
    setMe(profile);
    if (profile.authenticated) {
      setPosts(await fetchPosts());
    } else {
      setPosts([]);
    }
  }

  useEffect(() => {
    refresh().catch((err) =>
      setError(err instanceof Error ? err.message : "Error al cargar"),
    );
  }, []);

  useEffect(() => {
    if (!me?.authenticated) return;
    let cancelled = false;
    unifyTemplates()
      .then(async (summary) => {
        if (cancelled || summary.updated === 0) return;
        await refresh();
        setNotice(
          `Plantillas unificadas al branding Mallanet: ${summary.updated}.`,
        );
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Error al unificar plantillas");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [me?.authenticated]);

  async function withBusy(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error inesperado");
    } finally {
      setBusy(false);
    }
  }

  if (!me) {
    return (
      <div className="app-shell">
        <p className="lede">Cargando…</p>
      </div>
    );
  }

  if (!me.authenticated) {
    return (
      <div className="app-shell">
        <header className="hero">
          <BrandLockup />
          <p className="lede">
            Cola hibrida de sismos: fuentes oficiales, plantilla de marca y
            publicacion en Instagram y Facebook.
          </p>
          <form
            className="login-row"
            onSubmit={(e) => {
              e.preventDefault();
              withBusy(async () => {
                await login(password);
                await refresh();
              });
            }}
          >
            <input
              type="password"
              placeholder="Clave (si esta configurada)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button className="btn btn-primary" disabled={busy} type="submit">
              Entrar
            </button>
          </form>
          {error ? <p className="error-box">{error}</p> : null}
        </header>
      </div>
    );
  }

  const visible = posts.filter((p) => filter === "all" || p.status === filter);

  return (
    <div className="app-shell">
      <header className="hero">
        <BrandLockup />
        <p className="lede">
          USGS e IGP entran solos. Revision por defecto. Auto solo si el sismo
          pasa umbral, region y plantilla.
        </p>
        <div className="status-bar">
          <span>
            <span className={`dot ${me.metaConnected ? "on" : ""}`} />
            {me.dryRun ? "Meta en dry-run" : "Meta conectado"}
          </span>
          <span>
            <span className={`dot ${me.telegramConnected ? "on" : ""}`} />
            {me.telegramConnected ? "Telegram listo" : "Sin aviso interno"}
          </span>
          <span>
            Latam {me.thresholds?.latamReviewMin}/{me.thresholds?.latamAutoMin} ·
            Mundo {me.thresholds?.worldReviewMin}/{me.thresholds?.worldAutoMin}
          </span>
        </div>
        <div className="hero-actions">
          <button
            className="btn btn-primary"
            disabled={busy}
            onClick={() =>
              withBusy(async () => {
                const summary = await ingestNow();
                await refresh();
                setNotice(
                  `Fuentes: ${summary.fetched}. Nuevos: ${summary.created}. Omitidos: ${summary.skipped}.`,
                );
              })
            }
          >
            Buscar sismos ahora
          </button>
          <button
            className="btn btn-ghost"
            disabled={busy}
            onClick={() =>
              withBusy(async () => {
                await ingestDemo({ magnitude: 6.2, place: "Arequipa, Peru" });
                await refresh();
                setNotice("Se cargo un sismo de prueba (Arequipa 6.2)");
              })
            }
          >
            Cargar demo
          </button>
          <button
            className="btn btn-ghost"
            disabled={busy}
            onClick={() =>
              withBusy(async () => {
                const n = await publishDue();
                await refresh();
                setNotice(`Publicados ${n} posts de la cola`);
              })
            }
          >
            Publicar cola
          </button>
          <button
            className="btn btn-ghost"
            disabled={busy}
            onClick={() =>
              withBusy(async () => {
                const summary = await unifyTemplates();
                await refresh();
                setNotice(
                  `Plantillas unificadas: ${summary.updated}. Ya al dia: ${summary.skipped}. Fallidas: ${summary.failed}.`,
                );
              })
            }
          >
            Unificar plantillas
          </button>
          <button
            className="btn btn-ghost"
            disabled={busy}
            onClick={() =>
              withBusy(async () => {
                await logout();
                await refresh();
              })
            }
          >
            Salir
          </button>
        </div>
        {notice ? <p className="meta">{notice}</p> : null}
        {error ? <p className="error-box">{error}</p> : null}
      </header>

      <section className="panel">
        <h2>Cola</h2>
        <div className="filters">
          {FILTERS.map((f) => (
            <button
              key={f}
              className={`chip ${filter === f ? "active" : ""}`}
              onClick={() => setFilter(f)}
            >
              {f === "all" ? `Todos (${counts.all})` : `${statusLabel(f)} (${counts[f] ?? 0})`}
            </button>
          ))}
        </div>

        {visible.length === 0 ? (
          <p className="empty">No hay alertas en este filtro.</p>
        ) : (
          <div className="feed">
            {visible.map((post) => (
              <article key={post.id} className="card">
                <img
                  className="card-art"
                  src={`/media/${post.id}.png?v=${encodeURIComponent(post.updated_at)}`}
                  alt={`Plantilla M${post.magnitude.toFixed(1)}`}
                />
                <div className="card-body">
                  <div className="feed-top">
                    <span className={`badge ${post.status}`}>
                      {statusLabel(post.status)}
                    </span>
                    <span className="meta">
                      M{post.magnitude.toFixed(1)} · {post.region} · {post.source}
                      {post.is_aftershock ? " · replica" : ""}
                    </span>
                  </div>
                  <p className="place">{post.place}</p>
                  <p className="meta">
                    {formatWhen(post.occurred_at)} · {post.decision_reason}
                  </p>
                  <textarea
                    value={drafts[post.id] ?? post.copy_feed}
                    onChange={(e) =>
                      setDrafts((cur) => ({ ...cur, [post.id]: e.target.value }))
                    }
                    disabled={
                      post.status === "published" || post.status === "publishing"
                    }
                  />
                  {post.error_message ? (
                    <p className="error-box">{post.error_message}</p>
                  ) : null}
                  <div className="row-actions">
                    {(post.status === "pending_review" ||
                      post.status === "failed") && (
                      <button
                        className="btn btn-primary"
                        disabled={busy}
                        onClick={() =>
                          withBusy(async () => {
                            await approvePost(post.id, {
                              copy_feed: drafts[post.id] ?? post.copy_feed,
                            });
                            await refresh();
                          })
                        }
                      >
                        Aprobar
                      </button>
                    )}
                    {post.status !== "published" &&
                      post.status !== "publishing" &&
                      post.status !== "rejected" && (
                        <button
                          className="btn btn-ghost"
                          disabled={busy}
                          onClick={() =>
                            withBusy(async () => {
                              await rejectPost(post.id);
                              await refresh();
                            })
                          }
                        >
                          Rechazar
                        </button>
                      )}
                    {post.source_url ? (
                      <a className="btn btn-ghost" href={post.source_url} target="_blank" rel="noreferrer">
                        Fuente
                      </a>
                    ) : null}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
