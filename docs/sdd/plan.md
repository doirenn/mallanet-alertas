# Implementation Plan: Mallanet Alertas en capas

Plan de implementacion listo para construir. Parte de `docs/sdd/explore.md`. No crea nada en Notion.

## Overview

Separar el piloto en dos capas sobre el mismo Worker y el mismo D1:

- **Capa publica:** board filtrable de alertas sismicas, con fuentes oficiales, en `alertas.mallanet.org`.
- **Capa interna:** cola de autoposteo (Instagram / Facebook, plantilla, Telegram) en `/ops`.

El primer tipo es `earthquake`. El esquema y el API dejan el hueco `kind` para expandir despues, sin implementar otros tipos ahora.

## Specification Link

- Explore: [`docs/sdd/explore.md`](explore.md)
- Pedido de producto: 2026-08-16 (capas publica + interna; empezar por sismos)
- Sitio oficial: [mallanet.org](https://mallanet.org) (otro repositorio; este plan solo deja el contrato y el hostname de Alertas)

## Technical Approach

Un Worker, dos superficies HTTP, una tabla canonica de eventos.

```text
USGS + IGP
    -> ingest (cron /ops)
    -> D1 events.kind = earthquake
         |-- GET /api/public/alerts  -> board publico (DTO allowlist)
         \-- politica de redes -> posts -> /ops + Meta
```

Decisiones que el codigo debe respetar:

1. El board lee `events`, nunca `posts`.
2. El DTO publico es allowlist. Nada de copy, decision, status, IDs de Meta, errores, `source_event_id` interno si no aporta, ni filas `demo`.
3. Rutas internas se mueven a `/ops` y `/api/ops/*`. Las rutas viejas `/api/posts` y mutaciones o redirigen o se eliminan para no dejar un segundo login en `/`.
4. `kind TEXT NOT NULL DEFAULT 'earthquake'` en `events` desde la migracion del board.
5. Visibilidad publica y cola social son politicas distintas. Settings (o constantes nombradas) para umbral de catalogo; la politica actual de `worker/policy.ts` sigue gobernando posts.
6. v1 no fusiona USGS e IGP. Una fila por fuente. El filtro `source` cubre el requisito de "incluyendo las fuentes".
7. Cache publica corta (patron Terremoto Colombia: `s-maxage` + ETag). Sin cache de respuestas autenticadas.
8. Produccion exige `LOGIN_PASSWORD` no vacio. Si falta, `/api/ops/login` responde 503.
9. Custom Domain `alertas.mallanet.org` es paso de humano (DNS / dashboard). El codigo queda listo con rutas relativas.
10. El PNG de marca no es el contenido del board. El board es lista + filtros + enlace a fuente.

### Contrato publico (v1)

`GET /api/public/alerts`

Query:

- `kind` (default `earthquake`)
- `source` (`usgs` | `igp` | omitir = todas las no demo)
- `region` (`latam` | `world`)
- `country` (codigo ISO2 de Latam, si existe)
- `minMagnitude` (number)
- `tsunami` (`0` | `1`)
- `sinceHours` (default 72, max 168)
- `limit` (default 100, max 200)

Respuesta:

```json
{
  "alerts": [
    {
      "id": "uuid",
      "kind": "earthquake",
      "source": "usgs",
      "sourceLabel": "USGS",
      "sourceUrl": "https://...",
      "magnitude": 6.2,
      "place": "Arequipa, Peru",
      "countryCode": "PE",
      "region": "latam",
      "latitude": -16.4,
      "longitude": -71.5,
      "depthKm": 42,
      "occurredAt": "2026-08-16T12:00:00.000Z",
      "tsunami": false,
      "pagerAlert": null,
      "isAftershock": false
    }
  ],
  "filters": {
    "sources": ["usgs", "igp"],
    "kinds": ["earthquake"]
  },
  "sync": { "fetchedAt": "2026-08-16T12:04:00.000Z" }
}
```

`sync.fetchedAt`: marca de ultimo ingest exitoso (settings o `MAX(events.created_at)` de no-demo). No inventar stamp si la tabla esta vacia.

`GET /api/health` sigue anonimo.

### UI publica

- `/` es el board. Sin formulario de clave.
- Filtros en chips o controles equivalentes: fuente, region, magnitud minima, ventana.
- Tarjeta: magnitud, lugar, hora local America/Lima (o timezone de settings), fuente como enlace, region/pais.
- Vacio: "No hay alertas en este filtro."
- Pie de marco: dato oficial, sin danos afirmados, espera autoridades, enlace a mallanet.org.
- `/ops` es el login + cola actual.

### UI interna

Mover `src/App.tsx` actual a rutas `/ops`. Conservar:

- Buscar sismos ahora, demo, publicar cola, unificar plantillas
- Filtros por estado de post
- Aprobar / rechazar / enlace a fuente
- Indicadores Meta dry-run y Telegram

El cliente interno llama `/api/ops/...`. El publico llama `/api/public/...`.

## Phases

### Fase 0. Contrato y migracion

- [ ] Migracion D1: `events.kind TEXT NOT NULL DEFAULT 'earthquake'`
- [ ] Indice compuesto util para el board (`kind, occurred_at DESC` y, si cabe, `source`)
- [ ] Settings: `public_catalog_updated_at` o reutilizar un campo de sync (sin inventar si nunca hubo ingest)
- [ ] Tipos TS: `AlertKind`, DTO publico separado de `AlertPostView`
- [ ] Documentar umbral de catalogo vs umbral de redes en `worker/config.ts`

Criterio: `wrangler d1 migrations apply` local pasa. Un evento viejo se lee como `earthquake`.

### Fase 1. API publica (sin UI)

- [ ] `GET /api/public/alerts` con filtros y allowlist
- [ ] Excluir `source = 'demo'`
- [ ] Cache-Control publico + ETag
- [ ] Tests unitarios del mapper DTO (un campo interno no se serializa)
- [ ] Tests del query: demo no aparece; `source=igp` no devuelve USGS

Criterio: curl al Worker local devuelve JSON filtrable. `GET /api/posts` ya no es la via publica.

### Fase 2. Aislar la capa interna

- [ ] Prefijo `/api/ops/*` para login, me, posts, ingest, demo, approve, reject, publish-due, unify
- [ ] SPA `/ops` con la cola actual
- [ ] Login rechazado si `LOGIN_PASSWORD` esta vacio en produccion (`APP_URL` https)
- [ ] `/media/:id.png` se mantiene publico (Meta lo necesita); no listar media desde el API publico
- [ ] Cron sin cambios de oficio (sigue ingest + publisher)

Criterio: sin cookie, `/ops` pide clave y `/` no. Las mutaciones fuera de `/api/ops` no existen o dan 404.

### Fase 3. Board publico

- [ ] Router React minimo: `/` board, `/ops` interno (history API; el Worker ya es SPA)
- [ ] Filtros de fuente, region, magnitud, ventana; query string compartible (`?source=igp&minMagnitude=5`)
- [ ] Tarjetas con fuente clicable
- [ ] Estados de carga, error y vacio
- [ ] Copy de marco (complementa, no sustituye)
- [ ] Estilos alineados a la marca ya usada (azul Mallanet). No rehacer el design system de terremotocolombia en este corte.

Criterio: una persona sin clave ve sismos reales (o fixture de ingest), filtra por USGS/IGP y abre la fuente oficial.

### Fase 4. Listo para mallanet.org

- [ ] `wrangler.toml` deja comentado o documentado el Custom Domain `alertas.mallanet.org`
- [ ] README: como correr capas, que es publico, que es interno, que debe hacer un humano en DNS y en el nav de mallanet.org
- [ ] Lint (`oxlint`) y `npm run build` en verde
- [ ] Lista de secretos / Access como follow-up, no bloqueo del merge de codigo

Criterio: un maintainer puede desplegar el Worker y, cuando exista el dominio, el board queda en la web oficial con un enlace.

### Fuera de este plan (expansion)

- Otros `kind` (volcan, clima, etc.)
- Fusion USGS+IGP del mismo sismo
- Mapa en el board
- Cloudflare Access en `/ops`
- Cambiar terremotocolombia / terremotovenezuela para consumir este API
- Meter el board como ruta `mallanet.org/alertas` dentro del repo del sitio oficial

## Dependencies

Que tiene que existir primero:

- Este repo y el piloto actual (ingest USGS/IGP, D1, R2, cron). Ya existe.
- Migracion local D1 antes de probar el board.
- Para ver datos reales: al menos un `POST /api/ops/ingest` (o cron) despues de la migracion.
- Para aparecer en la web oficial (paso humano, no de este PR de codigo):
  - Custom Domain `alertas.mallanet.org` en el Worker
  - Enlace "Alertas" en mallanet.org
- Para salir de dry-run interno (ya documentado): tokens Meta. No es dependencia del board publico.
- Para endurecer `/ops` (despues): Cloudflare Access y allowlist del equipo.

## Risks

| Riesgo | Mitigacion |
| --- | --- |
| Publicar la cola de posts por error | El API publico solo selecciona columnas allowlist de `events`. Tests del mapper. |
| Login vacio en el mismo host que el board | 503 si no hay `LOGIN_PASSWORD` con `APP_URL` https. |
| Duplicados USGS/IGP confunden | v1: una fila por fuente + filtro. No vender "un sismo = una tarjeta" todavia. |
| Board afirma impacto | Copy fijo de marco; tsunami/PAGER como dato de fuente; reutilizar `COPY_FORBIDDEN` si se genera texto automatico (v1 no genera copy publico). |
| IGP sesga a Peru | Etiqueta de fuente visible. No titular "cobertura mundial simetrica". |
| DNS / nav oficial no estan en el repo | Fase 4 documenta el paso humano. El Worker entrega el board igual en su hostname. |
| `/media` enumerable | UUIDs; no enlazar media desde el DTO publico en v1. |
| Cron cada minuto vs cache | Cache 30s SWR; el board no pega D1 en cada poll del navegador si hay edge cache. |
| Migracion remota D1 | Humano aplica `db:migrate:remote`. El agente no toca produccion. |

## Stop conditions (humano)

Pedir a una persona del equipo si:

- se cambia el hostname (no usar `alertas.mallanet.org`);
- el board debe vivir en `mallanet.org/alertas` dentro de otro repo **en el primer corte**;
- hay que fusionar fuentes en v1;
- el umbral publico debe ser distinto de Latam 4.5 / mundo 5.5;
- se habilita Access o se rotan secretos.

## Acceptance criteria

1. Una visita anonima a `/` ve el board de sismos, no el login de la cola.
2. Puede filtrar por fuente (USGS, IGP) y ver el enlace oficial en cada alerta.
3. No ve copy de Instagram, estados de cola, demo, ni botones de aprobar.
4. `/ops` conserva el piloto de autoposteo con sesion.
5. El esquema admite un segundo `kind` sin romper el DTO (`kinds: ["earthquake"]` hoy).
6. Lint y build pasan.
7. Explore + este plan quedan en `docs/sdd/` como contrato de las siguientes PRs de codigo.

## Sequencing of follow-up PRs

Este documento es el corte de diseno. La implementacion conviene partirla:

1. PR migracion + API publica + tests DTO
2. PR split `/` vs `/ops` (UI + rutas)
3. PR board publico (filtros y tarjetas)
4. PR docs de deploy / dominio (si no viajo en el 2-3)

No mezclar Custom Domain real con el primer PR de codigo.
