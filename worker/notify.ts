import type { AlertPost, Env, NormalizedQuake } from "./types";

export function telegramConfigured(env: Env): boolean {
  return Boolean(env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID);
}

export async function notifyTeam(
  env: Env,
  input: {
    quake: NormalizedQuake;
    post: Pick<AlertPost, "id" | "status" | "decision" | "decision_reason" | "copy_feed">;
    kind: "draft" | "published" | "failed";
  },
): Promise<boolean> {
  if (!telegramConfigured(env)) return false;
  const title =
    input.kind === "published"
      ? "Publicado"
      : input.kind === "failed"
        ? "Fallo al publicar"
        : input.post.decision === "auto"
          ? "Auto en cola"
          : "Pendiente de revision";
  const text = [
    `Mallanet alerta: ${title}`,
    `M${input.quake.magnitude.toFixed(1)} · ${input.quake.place}`,
    `Decision: ${input.post.decision} (${input.post.decision_reason})`,
    input.post.copy_feed,
    `ID ${input.post.id}`,
  ].join("\n\n");

  const res = await fetch(
    `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: env.TELEGRAM_CHAT_ID,
        text,
        disable_web_page_preview: true,
      }),
    },
  );
  return res.ok;
}
