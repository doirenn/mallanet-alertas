# Mallanet Alertas

Piloto de autoposteo de sismos: USGS + IGP, plantilla de marca, cola hibrida y publicacion en Instagram y Facebook.

## Capas (diseno)

El producto se parte en dos capas. El primer tipo de alerta es sismo; el resto se expande despues.

1. **Capa publica:** board filtrable (con fuentes) para mallanet.org.
2. **Capa interna:** cola de autoposteo, solo equipo Mallanet.

Contrato de diseno (explore + plan, sin Notion):

- [`docs/sdd/explore.md`](docs/sdd/explore.md)
- [`docs/sdd/plan.md`](docs/sdd/plan.md)

## Decisiones del piloto

**Umbrales**

- Latam (PE, CO, EC, CL, MX, GT, SV, HN, NI, CR, PA, BO, AR, VE, BR): revision desde 4.5, auto desde 6.0
- Resto del mundo: revision desde 6.5, auto desde 7.0
- Nunca auto: bandera de tsunami, PAGER naranja/rojo, replica, imagen o copy fallido
- Replicas bajo 5.0 no generan post

**Stack**

- Plantilla en codigo (SVG a PNG con Noto Sans), no Canva
- Publicacion v1 con Meta Graph nativo (Instagram + Facebook Page)
- Sin tokens de Meta el publicador corre en dry-run
- Aviso interno por Telegram si hay bot y chat
- Cloudflare Worker + React + D1 + R2 + cron

## Como correrlo

```bash
npm install
copy .dev.vars.example .dev.vars
npm run db:migrate:local
npm run dev
```

- UI: http://localhost:5173
- API: http://localhost:8787

En local el cron no corre solo. Usa **Buscar sismos ahora**, **Cargar demo** y **Publicar cola**.

## Tokens Meta (cuando quieras salir de dry-run)

1. Instagram profesional vinculado a una Facebook Page
2. App en Meta for Developers con permisos de publicacion
3. Page token de larga duracion en `.dev.vars`:
   - `META_PAGE_ID`
   - `META_IG_USER_ID`
   - `META_PAGE_ACCESS_TOKEN`

Instagram necesita una URL publica HTTPS de la imagen. En local el dry-run evita esa llamada.

## Telegram

Crea un bot con BotFather, escribe al bot y pon `TELEGRAM_BOT_TOKEN` y `TELEGRAM_CHAT_ID`.

La plantilla usa Noto Sans Bold (SIL Open Font License) en `worker/assets`.
