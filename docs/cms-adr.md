# ADR-001: Arquitectura del CMS Production-Ready i Backoffice de Nautilus Ceràmica

- **Estat:** Acceptat (implementació incremental en PR contínua)
- **Data:** 2026-12-06
- **Domini públic:** `https://nautilusceramica.com`
- **Domini d'administració:** `https://admin.nautilusceramica.com`

---

## 1. Context real del repositori

Nautilus Ceràmica és un lloc web bilingüe/trilingüe (`ca` per defecte a `/`, `es` a `/es/`, `en` a `/en/`) construït amb **React 19 + React Router 8 + Vite+** i desplegat a **Cloudflare Workers + Static Assets** (`wrangler.jsonc`).

Abans d'aquest canvi, el projecte tenia quatre restriccions estructurals crítiques:

1. **Prerenderització estàtica pura (`prerender.mjs`)**: genera ~87 rutes HTML estàtiques, targetes Open Graph `1200×630` JPEG en paper d'estudi (`#f1ede4`), `sitemap-0.xml` amb `hreflang` recíproc, capçaleres de seguretat amb **CSP estricte** (sense `'unsafe-inline'` a `script-src`, fent servir hash SHA-256 per a `themeBootstrap`) i un **Service Worker Workbox** (`sw.js`) amb estratègia `CacheFirst` per a imatges. Qualsevol CMS que carregués contingut només via `fetch()` al client destruiria l'HTML SEO, les previsualitzacions socials (WhatsApp/iMessage/Instagram) i la mètrica CLS.
2. **Editor local acoplat al bundle públic (`src/editor.tsx`, `tools/vite-content-editor.mjs`)**: només escrivia fitxers al disc en mode `vite dev` i deixava rutes `/contingut/` al `robots.txt` públic i codi d'edició importat des de `src/App.tsx`.
3. **Acoblaments ocults entre codi i contingut (`src/components.tsx`)**:
   - `STUDIO_PHOTOS` codificava a mà les dimensions (`width`, `height`, `small`) de cada fotografia.
   - `Welcome` seleccionava les dues obres de portada pels seus IDs fixos (`plat-de-taller`, `peces-descacs`).
   - `Gallery` excloïa explícitament `calabaza-a-la-llotja`.
   - Textos editorials de portada, botiga i contacte vivien barrejats amb claus estructurals de rutes i accessibilitat dins `src/i18n/index.ts`.
4. **Sol·licituds efímeres (`workers/inquiry/src/handler.mjs`)**: validava Turnstile amb *rate limiting* en memòria d'aïllat (`Map`) i enviava directament amb `env.EMAIL.send()`. Si l'enviament fallava, la sol·licitud del col·leccionista es perdia sense registre ni possibilitat de reintent, mentre que `legal.json` i `cookies.json` declaraven que no s'emmagatzemaven dades en cap base de dades.

---

## 2. Decisions d'arquitectura

### Decisió 1 — Font de veritat a Cloudflare D1 + R2 amb SSR a l'edge, invalidació per versió i *fallback* estàtic

- **Dades estructurades a Cloudflare D1**: les obres (`works`), exposicions (`exhibitions`), pàgines editorials tipades (`editorial_pages`), redireccions de slugs (`slug_redirects`), historial de revisions amb reversió en un clic (`content_revisions`), sol·licituds i registre de correus (`inquiries`, `inquiry_email_logs`), sessions (`admin_sessions`) i límits de peticions (`auth_rate_limits`) resideixen a D1.
- **Mitjans amb hash de contingut a Cloudflare R2**: les imatges processades al navegador des de l'admin (`full.webp` ≤ 1600 px, `small.webp` ≤ 680 px, `og.jpg` `1200×630`) s'emmagatzemen a R2 amb claus `<entitat>/<id>/<sha256_12>-{full,small,og}.{webp,jpg}` i se serveixen des de `/media/*` amb `Cache-Control: public, max-age=31536000, immutable`. Com que cada nova pujada o retall genera una clau nova, la memòria cau `CacheFirst` de Workbox mai serveix imatges obsoletes.
- **Renderitzat SSR al Worker (`src/ssr-worker.tsx` + `workers/site/`)**:
  - Quan `env.DB` està vinculat, el Worker públic consulta les redireccions `301` de `slug_redirects`, llegeix l'estat publicat i el `content_version` des de D1, comprova `caches.default` amb una clau sintètica versionada (`/v${version}${pathname}`), i si no hi és renderitza l'HTML complet amb `react-dom/server.edge` (incloent `<title>`, `<meta>`, `og:image`, JSON-LD, `hreflang` i `sitemap-0.xml` dinàmic).
  - La hidratació s'injecta en un `<script id="nautilus-cms-data" type="application/json">` (amb `<` escapat com a `\u003c`), mantenint el **CSP estricte sense `'unsafe-inline'`** a `script-src`.
  - Si `env.DB` no està vinculat (p. ex. abans d'executar el provisioning o en entorns purament estàtics), el Worker cau suaument cap a `env.ASSETS` amb les rutes prerenderitzades per `prerender.mjs`.
- **Alternativa descartada**: disparar una reconstrucció completa de GitHub Actions/CI per cada canvi. Afegiria ~2 minuts de latència per marcar una peça com a *Venuda* des del mòbil i obligaria a guardar un token d'escriptura de GitHub al Worker.

### Decisió 2 — Aïllament total d'origen i bundle a `admin.nautilusceramica.com`

- **Seguretat real, no pas `noindex` per obscuritat**: els logs públics de Certificate Transparency publiquen qualsevol subdomini en segons, i `robots.txt` al domini principal no ha d'anunciar mai cap ruta privada.
- **Separació física**:
  - `admin.html` + `src/admin/*` + `vite.admin.config.ts` → `dist-admin/` servit per un **Worker independent (`workers/admin/`)** sota `admin.nautilusceramica.com`.
  - El bundle públic (`dist/assets/*.js`) conté **zero** codi d'administració o edició; `nautilusceramica.com/robots.txt` conté **zero** referències a `/contingut` o `admin`.
  - L'origen d'admin no registra cap Service Worker, respon `/robots.txt` amb `Disallow: /`, i aplica a totes les respostes `X-Robots-Tag: noindex, nofollow, noarchive, nosnippet`, `Cache-Control: no-store, private`, `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff` i `Content-Security-Policy` amb `frame-ancestors 'none'`.
- **Autenticació *fail-closed* de doble opció**:
  1. **Cloudflare Access (Zero Trust)** com a opció recomanada: verificació criptogràfica RS256 del JWT `CF-Access-Jwt-Assertion` contra el JWKS del *Team Domain* (`aud`, `iss`, `exp`, i llista blanca `ALLOWED_ADMIN_EMAILS`).
  2. **Sessió pròpia endurida** quan CF Access no estigui actiu: credencial PBKDF2-SHA256 (`100 000` iteracions, salt aleatori, comparació constant-time), bloqueig durable a D1 (`auth_rate_limits`, màx. 5 intents fallits / 15 min), Turnstile opcional al login, galeta `__Host-nc_admin_session` (`HttpOnly; Secure; SameSite=Strict; Path=/`) desada com a hash SHA-256 a `admin_sessions`, i validació estricta d'`Origin` + capçalera `X-CSRF-Token` en totes les mutacions `/api/admin/*`.
  3. Si ni CF Access ni `ADMIN_PASSWORD_HASH` estan configurats, tota ruta d'admin falla tancada amb HTTP `503`.

### Decisió 3 — Frontera estricta entre text editorial dinàmic i estructura de codi

- El CMS edita únicament continguts editorials validats amb esquema en `ca`/`es`/`en`:
  - **Peces (`works`)** i **Exposicions (`exhibitions`)** amb cicle de vida `draft | published | archived` (sense esborrat destructiu en peces publicades), ordre (`sortOrder`), visibilitat a galeria (`showInGallery`), espais destacats de portada (`featuredSlot: primary | secondary`), dades de botiga (`available`, `status`, `price`, `dimensions`) i redireccions `301` automàtiques quan canvia un slug.
  - **Blocs editorials (`editorial_pages`)**: `home` (portada i capçaleres de secció), `about`, `legal`, `cookies` i `studio` (correu de contacte, Instagram, interruptor públic de botiga i avís de botiga tancada).
- Les claus estructurals de rutes (`gallery.path`, `shop.path`, etc.), etiquetes ARIA i diccionari d'interfície romanen a `src/i18n/index.ts` sota control de tipus TypeScript perquè cap edició pugui trencar enllaços `hreflang` ni accessibilitat.

### Decisió 4 — Backoffice transaccional de sol·licituds i compliment RGPD/LOPDGDD

- El Worker d'entrada (`/api/inquiry`) valida origen, *rate limit* durable per IP amb hash SHA-256 amb sal (mai IP en clar), *honeypot* i Cloudflare Turnstile.
- **Patró Outbox**: cada sol·licitud vàlida s'insereix primer a `inquiries` amb `email_status = 'pending'` i `retention_until = +365 dies`. Tot seguit s'intenta `env.EMAIL.send()` i es registra el resultat (`sent` o `failed` + detall d'error) a `inquiries` i `inquiry_email_logs`.
- Si el correu falla, la sol·licitud queda visible al backoffice per a reintent manual idempotent (`POST /api/admin/inquiries/:id/retry-email`, que refusa reenviar si ja consta com a `sent` o anonimitzada).
- El backoffice permet gestionar l'estat comercial (`new`, `replied`, `reserved`, `closed`, `spam`), notes internes, purga de registres caducats i **esborrat/anonimització RGPD** en un clic (`customer_name`, `customer_email`, `message` i `ip_hash` a `NULL`). `legal.json` i `cookies.json` s'actualitzen per reflectir amb exactitud aquesta conservació i els drets de les persones interessades.

---

## 3. Model d'amenaces (STRIDE)

| Categoria | Amenaça | Mitigació implementada |
|---|---|---|
| **Spoofing** | Accés no autoritzat a l'API d'admin o falsificació de sessió | CF Access JWT RS256 verificat amb JWKS (`aud`/`iss`/`exp`) o PBKDF2-SHA256 + galeta `__Host-` `HttpOnly; Secure; SameSite=Strict` + bloqueig durable a D1. |
| **Tampering** | CSRF contra accions d'admin o injecció XSS via contingut editorial | Comprovació estricta d'`Origin` + token `X-CSRF-Token` per sessió; textos renderitzats com a text pla React (zero `dangerouslySetInnerHTML`), validació de protocols `https?://` en enllaços, CSP sense `'unsafe-inline'` a `script-src`. |
| **Tampering (Media)** | Pujada de SVG/HTML amb JS maliciós disfressat d'imatge | Conversió en `<canvas>` al client + verificació estricta de *magic bytes* (`RIFF....WEBP`, `FF D8 FF`) i límits de mida al servidor + `X-Content-Type-Options: nosniff` + `Content-Type` explícit des d'R2. |
| **Repudiation** | Canvis accidentals o pèrdua de correus de clients sense rastre | Taula `content_revisions` amb instantània abans/després i reversió en un clic; `inquiry_email_logs` audita cada intent d'enviament i reintent. |
| **Information Disclosure** | Exposició d'admin en cercadors, PII de clients en repos o fuga al bundle públic | Bundle i Worker separats per a `admin.nautilusceramica.com`; `X-Robots-Tag: noindex, nofollow, noarchive, nosnippet`; `Cache-Control: no-store`; zero rutes d'admin a `robots.txt`/`sitemap`; IP hashejada amb sal; anonimització RGPD. |
| **Denial of Service** | Força bruta al login o spam massiu al formulari de sol·licituds | Límits durables a D1 (`auth_rate_limits`) amb *lockout* progressiu, Turnstile obligatori al formulari públic, límit de càrrega útil (`16 KB` sol·licituds, `10 MB` imatges) i memòria cau a l'edge versionada per a lectures públiques. |
| **Elevation of Privilege** | Desplegament accidental sense secrets d'autenticació | Modes *fail-closed*: sense secrets CF Access ni `ADMIN_PASSWORD_HASH`, `/api/admin/*` retorna `503 admin_auth_not_configured` i no accepta mai sessions buides. |

---

## 4. Guia de posada en producció a Cloudflare (Runbook)

Quan vulguis activar la persistència real a Cloudflare després de fusionar el PR:

1. **Crear D1 i R2:**
   ```powershell
   pnpm dlx wrangler d1 create nautilus-cms
   pnpm dlx wrangler r2 bucket create nautilus-media
   ```
2. **Aplicar migracions i dades inicials (a D1 remot):**
   ```powershell
   pnpm dlx wrangler d1 migrations apply nautilus-cms --remote
   ```
3. **Configurar els bindings `d1_databases` i `r2_buckets`** amb el `database_id` obtingut tant a `wrangler.jsonc` (arrel) com a `workers/admin/wrangler.jsonc` (seguint `wrangler.cms.example.jsonc`).
4. **Configurar secrets als Workers:**
   - **Worker públic (`wrangler.jsonc`)**: `TURNSTILE_SECRET_KEY`, `IP_HASH_SALT` (cadena aleatòria llarga).
   - **Worker d'admin (`workers/admin/wrangler.jsonc`)**:
     - Opció A (recomanada): protegir `admin.nautilusceramica.com` amb **Cloudflare Zero Trust → Access → Applications** i definir `CF_ACCESS_TEAM_DOMAIN`, `CF_ACCESS_AUD`, `ALLOWED_ADMIN_EMAILS`.
     - Opció B (sessió pròpia): generar el hash amb `node tools/hash-admin-password.mjs` i desar `ADMIN_EMAIL` (var) + `ADMIN_PASSWORD_HASH` (secret via `wrangler secret put ADMIN_PASSWORD_HASH --config workers/admin/wrangler.jsonc`) + `TURNSTILE_SECRET_KEY` (opcional).
     - En tots dos casos: configurar `IP_HASH_SALT` i verificar `INQUIRY_TO_EMAIL` a Cloudflare Email Routing.
5. **Desplegar els dos Workers:**
   ```powershell
   pnpm build
   pnpm dlx wrangler deploy
   pnpm build:admin
   pnpm dlx wrangler deploy --config workers/admin/wrangler.jsonc
   ```
   A GitHub Actions, activa la variable de repositori `CLOUDFLARE_ADMIN_ENABLED=true` per automatitzar el desplegament de `admin.nautilusceramica.com` en cada `push` a `main`. Les migracions remotes automàtiques de D1 en CI són opcionals i s'activen amb `CLOUDFLARE_D1_MIGRATIONS_ENABLED=true` un cop `CLOUDFLARE_API_TOKEN` tingui el permís **Account → D1: Edit** (altrament s'apliquen manualment amb `pnpm dlx wrangler d1 migrations apply nautilus-cms --remote`).
