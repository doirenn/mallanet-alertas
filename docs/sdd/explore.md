# SDD Explore: Mallanet Alertas en capas

Documento de exploracion (fase SDD explore). No implementa codigo. Describe el sistema actual, el modelo de capas propuesto y los huecos que hay que cerrar antes de construir.

Especificacion de origen: pedido de producto de 2026-08-16. El piloto vive en este repositorio (`mallanet-alertas`). La web oficial es [mallanet.org](https://mallanet.org).

## 1. Que se pide

Convertir este piloto en un producto de **dos capas**:

1. **Capa publica (Mallanet Alertas).** Una pagina en la web oficial que muestra un board de alertas, con fuentes visibles y filtros. Cualquiera puede verla.
2. **Capa interna (Autoposteo).** El flujo de cola hibrida, revision, plantilla de marca y publicacion en Instagram y Facebook. Solo el equipo de Mallanet.

El primer tipo de alerta es **sismo / terremoto**. Despues se expanden otros tipos sobre el mismo tablero.

Mallanet no dirige la respuesta ni sustituye a autoridades. Complementa con dato oficial, fuente citada y sin danos afirmados.

## 2. Que hay hoy (as-is)

El repo es un Worker de Cloudflare con React, D1 y R2. Un solo proceso hace ingest, politica, render de imagen, cola y publicacion.

### Superficie

| Ruta | Auth | Que hace |
| --- | --- | --- |
| `/` (SPA) | Login por clave | Cola interna: filtros por estado de post, aprobar, rechazar, ingest manual, demo, publicar |
| `/api/health` | No | Health check |
| `/api/me` | Cookie | Perfil y umbrales |
| `/api/posts` y mutaciones | Cookie | Cola de **posts**, no de eventos |
| `/api/ingest`, `/api/ingest/demo` | Cookie | Disparo manual de fuentes o sismo de prueba |
| `/api/publish-due`, `/api/templates/unify` | Cookie | Publicador y regeneracion de plantillas |
| `/media/:id.png` | **No** | Sirve el PNG de la plantilla social desde R2 |
| Cron `* * * * *` | Interno | Ingest + publicador |

No existe ruta publica de listado. Quien no inicia sesion solo ve el formulario de clave. El board que el publico necesita **no esta construido**.

### Modelo de datos

Dos tablas de dominio:

- `events`: sismo normalizado (fuente, magnitud, lugar, coords, tsunami, PAGER, URL de fuente, replica).
- `posts`: artefacto de redes (estado de cola, copy, clave de imagen, IDs de Meta, errores).

El ingest **siempre guarda el evento**. Si la politica decide `skip` (magnitud bajo umbral de revision, o replica menor a 5.0), **no crea post**. Eso es util: el catalogo publico puede nacer de `events` sin rehacer ingest.

Hoy la UI interna lista `posts JOIN events`. Los sismos guardados sin post son invisibles.

### Fuentes y politica

- USGS: feed GeoJSON `4.5_day`.
- IGP: query ArcGIS, ultimos 25 de Peru.
- Demo: sismo sintetico, nunca deberia salir al publico.

Umbrales actuales (fijos en codigo):

| Region | Revision | Auto |
| --- | --- | --- |
| Latam (PE, CO, EC, CL, MX, GT, SV, HN, NI, CR, PA, BO, AR, VE, BR) | 4.5 | 6.0 |
| Resto del mundo | 6.5 | 7.0 |

Nunca auto: tsunami en fuente, PAGER naranja/rojo, replica, imagen o copy fallido. Replicas bajo 5.0 no generan post.

La deduplicacion es por `source_event_id`. El **mismo sismo fisico** reportado por USGS e IGP genera **dos filas**. Para redes puede ser aceptable. En un board publico se ve como duplicado, salvo que se agrupen fuentes.

### Publicacion y avisos

- Plantilla SVG a PNG en el Worker (Noto/Nunito, no Canva).
- Meta Graph nativo (Instagram + Facebook Page). Sin tokens, dry-run.
- Telegram al equipo si hay bot y chat.

La imagen en `/media` es publica por URL. No hay allowlist de CORS ni cache agresiva. Eso sirve a Meta (necesita HTTPS publico) y al mismo tiempo filtra poco.

### Relacion con el resto de Mallanet

La web oficial ([mallanet.org](https://mallanet.org)) es el registro civico de recursos para emergencias. No tiene hoy una seccion de alertas de red.

Los despliegues por pais ya muestran sismos en su propio mapa:

- [terremotovenezuela.app](https://terremotovenezuela.app)
- [terremotocolombia.co](https://terremotocolombia.co)

En Terremoto Colombia el contrato publico de sismos es un DTO con allowlist (`id`, magnitud, lugar, coords, profundidad, alerta, tsunami, `occurredAt`). Solo USGS, recorte geografico del despliegue, cache/ETag, sin filas crudas.

Este piloto es otra cosa: **capa de red**, no de un solo pais. Multi-fuente (USGS + IGP), umbrales Latam/mundo, y un segundo oficio (autoposteo) que los despliegues no tienen.

No hay que fusionar este repo con terremotocolombia. Si hace falta compartir dato, sera un API publico de esta capa, no un JOIN entre bases.

## 3. Huecos respecto al pedido

1. **No hay capa publica.** Login y cola de posts ocupan toda la SPA.
2. **El publico no debe ver estados internos** (`pending_review`, `failed`, copy en borrador, IDs de Meta, razones de politica).
3. **Las fuentes deben ser un filtro de primer nivel**, no un metadato al pie de una tarjeta de Instagram.
4. **El board oficial vive en mallanet.org**, no en un `workers.dev` suelto. Este repo no contiene el sitio de mallanet.org; hay que decidir dominio o ruta y un enlace de navegacion en el sitio oficial (otro repositorio / DNS).
5. **El tipo de alerta no esta modelado.** Todo es sismo implicito. Expandir a volcan, clima u otros tipos exige `kind` (o equivalente) desde el primer corte publico, aunque solo se llene `earthquake`.
6. **Eventos demo** pueden colarse si se listan `events` sin filtrar `source != 'demo'`.
7. **Duplicados multi-fuente** no estan resueltos para lectura publica.
8. **Umbral de visibilidad publica** no existe. Hoy el umbral es de *publicacion social*, no de *mostrar en el board*. El board puede (y casi seguro debe) mostrar mas sismos de los que se postean.
9. **Auth de la capa interna es una clave compartida.** Vale para el piloto. No es suficiente si `/ops` queda en el mismo hostname que el board publico. Cloudflare Access (patron de `admin.terremotocolombia.co`) es el destino.
10. No hay tests. Un DTO publico sin allowlist se rompe en silencio.

## 4. Modelo de capas (to-be)

```text
                    mallanet.org  (sitio oficial, otro repo)
                           |
                           |  enlace "Alertas"
                           v
              +---------------------------+
              |  Capa publica             |
              |  /  y  GET /api/public/*  |
              |  board + filtros          |
              |  DTO allowlist            |
              +-------------+-------------+
                            |
                     D1 events (canon)
                            |
              +-------------+-------------+
              |  Capa interna             |
              |  /ops  y  /api/ops/*      |
              |  posts, plantilla, Meta,  |
              |  Telegram, demo, ingest   |
              +---------------------------+
                            ^
                     USGS, IGP, (luego otras)
```

### Capa publica (Mallanet Alertas)

Oficio: informar. Audiencia: cualquiera.

- Lista de alertas recientes, mas recientes primero.
- Cada tarjeta muestra magnitud, lugar, hora, region/pais, **fuente con enlace oficial**, y senales de contexto (tsunami de fuente, replica) sin afirmar danos.
- Filtros: tipo (v1 solo sismo), fuente, region, pais, magnitud minima, ventana de tiempo.
- Sin login. Sin botones de aprobar. Sin copy de redes. Sin IDs de Meta.
- Texto de marco: dato oficial, espera autoridades, Mallanet no sustituye servicios de emergencia.

Entidad canonica: **evento**, no post.

### Capa interna (Autoposteo)

Oficio: publicar en redes con marca y cola hibrida. Audiencia: equipo Mallanet.

- Conserva el piloto: ingest, politica, plantilla, cola, aprobar/rechazar, dry-run, Telegram.
- Rutas bajo `/ops` (UI) y `/api/ops/*` (mutaciones).
- Los secretos (Meta, Telegram, `LOGIN_PASSWORD`, `SESSION_SECRET`) no participan en la capa publica.
- El cron sigue siendo de esta capa: escribe eventos (insumo del board) y posts (insumo de redes).

### Relacion entre capas

El ingest es compartido. La politica de **mostrar** y la de **postear** se separan:

| Decision | Capa publica | Capa interna |
| --- | --- | --- |
| Guardar evento | Si, si pasa umbral de catalogo | Igual (misma fila) |
| Crear post | No | Segun politica actual de redes |
| Mostrar demo | Nunca | Si, en `/ops` |
| Mostrar copy / Meta | Nunca | Si |
| Imagen 1080 | Opcional (no es el board) | Obligatoria para publicar |

v1: un solo Worker, un D1, un R2, aislamiento por rutas. Dividir Workers (service binding) solo si el trafico publico lo exige.

## 5. Decisiones de exploracion (propuestas, no codigo)

Estas decisiones alimentan el plan. Un humano puede cambiarlas antes de implementar.

1. **Hostname publico: `alertas.mallanet.org`.** Apunta a este Worker (Custom Domain). mallanet.org enlaza "Alertas" hacia ahi. Meter el board en `mallanet.org/alertas` exige el repo del sitio oficial y un proxy; se deja como evolucion, no como bloqueo de v1.
2. **UI interna: `alertas.mallanet.org/ops`.** Misma app, otra ruta. Luego Cloudflare Access delante de `/ops` y `/api/ops/*`.
3. **API publica: `GET /api/public/alerts`.** DTO allowlist, cache corta (`s-maxage` + ETag), query de filtros. Los despliegues de pais podran consumirla despues; v1 no los modifica.
4. **Columna `kind` desde el primer corte publico**, valor `earthquake`. Evita migrar el contrato cuando llegue el segundo tipo.
5. **Umbral de catalogo publico distinto del de redes.** Propuesta inicial: Latam M4.5+, mundo M5.5+ (o el feed USGS 4.5 y recorte mundo en lectura). Ajustable en settings, no solo en codigo.
6. **v1 no fusiona USGS+IGP en un solo evento.** El board muestra una fila por fuente. El filtro de fuente hace el trabajo. Una agrupacion espacial-temporal queda para una fase posterior.
7. **Eventos `demo` fuera del API publico.**
8. **PAGER y tsunami se muestran como dato de fuente**, con copy de "espera confirmacion". No se traduce PAGER a "zona destruida".
9. **El PNG social no es el hero del board publico.** El board es datos + fuente. La plantilla sigue siendo de la capa interna.
10. **Auth interna v1: la clave actual.** Access es fase de endurecimiento, no bloquea el corte de capas.

## 6. Expansion (fuera del primer corte)

Orden sugerido, no calendario:

1. Sismos (este plan).
2. Agrupacion multi-fuente del mismo sismo.
3. Mapa ligero en el board (coords ya estan).
4. Segundo tipo de alerta (volcan o hidrometeorologico), misma tabla `events.kind`, nueva fuente, nueva politica de posteo.
5. Consumo del API publico desde terremotocolombia / terremotovenezuela (unificar recortes de pais).
6. Cloudflare Access en `/ops`.
7. Workers separados si hace falta aislar trafico.

## 7. Riesgos encontrados en explore

- **Confundir board con cola.** Si se publica `listPosts` al publico, se filtran borradores y fallos. El contrato tiene que nacer de `events`.
- **Afirmar danos o evacuacion.** El copy interno ya tiene palabras prohibidas. El board publico no debe inventar impacto.
- **URL de media enumerable.** `/media/{uuid}.png` es opaco, no secreto. No poner ahi nada que no deba verse.
- **Login vacio.** Si `LOGIN_PASSWORD` esta vacio, `/api/login` acepta cualquier clave. En un hostname publico eso abre `/ops`. Hay que exigir clave en produccion.
- **DNS y el sitio oficial** no estan en este repo. El board puede existir en el Worker sin aparecer en mallanet.org hasta que alguien ponga el enlace y el Custom Domain.
- **IGP es Peru.** Un board "de red" con IGP sesga visibilidad a Peru frente a USGS global. Hay que etiquetar la fuente con claridad, no aparentar cobertura simetrica.

## 8. Criterio de "explore cerrado"

Explore esta cerrado cuando el plan responde:

- que se muestra al publico y que queda interno;
- de que tabla sale el board;
- como se filtra (incluyendo fuente);
- como se llega desde mallanet.org;
- que queda fuera del primer corte (otros tipos de alerta, Access, fusion de fuentes).

Eso vive en `docs/sdd/plan.md`.
