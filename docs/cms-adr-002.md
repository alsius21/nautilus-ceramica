# ADR-002: Media multi-resolució, SEO SSR real, correcció trilingüe i previsualització unificada

- **Estat:** Acceptat (implementació i desplegament continu sobre ADR-001)
- **Data:** 2026-12-06
- **Relació:** Amplia [docs/cms-adr.md](./cms-adr.md) preservant-ne totes les fronteres d'aïllament i seguretat.

---

## 1. Pipeline d'assets multi-resolució (`b`)

### Problema observat
El processador inicial (`src/admin/media-processor.ts`) només generava `full.webp` (màx. `1600 px`) i `small.webp` (`680 px`) amb un reescalat directe de Canvas 2D. En revisar les declaracions reals de `sizes` a `src/components.tsx`:
- Una miniatura d'exposició ocupa `240 px`, però havia de descarregar `680w`.
- Una vista mòbil `390 px @ 2× DPR` amb `sizes="89vw"` necessita `~694 px`; com que `680w < 694 px`, el navegador saltava fins a `1600w` (un salt de `2,35×`).
- El Canvas 2D directe sense gestió explícita d'orientació EXIF ni filtrat d'alta qualitat suavitzava o produïa artefactes en esmalts ceràmics fins.

### Decisió
1. **Processat al client en Web Worker amb Lanczos-3 separable + `createImageBitmap(..., { imageOrientation: 'from-image' })`** cap a objectes immutables a R2 amb hash SHA-256:
   - Escala geomètrica d'amplades `[360, 640, 960, 1280, 1600]` filtrada dinàmicament perquè cap variant no superi l'amplada retallada ni s'acosti massa a la mida `full` (`<= floor(fullW * 0.88)`).
   - Filtre Lanczos-3 en dues passades amb conversió sRGB ↔ lineal per preservar tonalitats i textures de gres/celadon sense halos.
   - Targeta Open Graph `1200×630` JPEG sobre paper d'estudi (`#f1ede4`) també reescalada amb Lanczos-3.
2. **Alternativa descartada — Cloudflare Image Transformations (`/cdn-cgi/image`)**: introduiria facturació addicional per transformació, trencaria la paritat amb el servidor local i E2E de Playwright, i complicaria la memòria cau immutable `CacheFirst` del Service Worker Workbox. Igualment, el compilador WASM (`@jsquash`) exigiria relaxar CSP o gestionar binaris externs; el Web Worker en TypeScript pur manté `script-src 'self'` sense `'wasm-unsafe-eval'`.
3. **Emmagatzematge extensible i neteja segura d'orfes**: `ContentImage.variants[]` conviu retrocompatiblement amb `smallR2Key`/`smallWidth` i amb les imatges estàtiques de `public/images/`. La neteja d'objectes R2 orfes (`POST /api/admin/media/cleanup`) escaneja tant `works`/`exhibitions` com `content_revisions` per no trencar mai una reversió d'historial.

---

## 2. Anàlisi tècnica SEO sobre l'HTML SSR real (`c`)

- En lloc de mètriques genèriques de densitat de paraules clau incompatibles amb la veu editorial mínima de `DESIGN.md`, l'analitzador reutilitza directament `metaFor()`, `renderHead()` i `buildStructuredData()` de `src/seo.ts`.
- S'exposa `meta` (`ca`/`es`/`en`) als formularis d'obres i exposicions per corregir la sobreescriptura silenciosa anterior, i s'emet `VisualArtwork` (galeria), `Product`/`Offer` (botiga) i `ExhibitionEvent` (exposicions) al JSON-LD real.
- L'auditoria mesura amplades reals de SERP en píxels (`20px`/`14px`), detecta còpies silencioses del català cap a `es`/`en`, duplicitats globals, cadenes a `slug_redirects` i resolució d'imatges OG (`1200×630`).

---

## 3. Correcció ortogràfica trilingüe (`d`)

- Cada camp editorial rep `lang="ca"|"es"|"en"` explícit i `spellcheck={false}` als camps tècnics (slugs, URLs, mides, correus).
- Per mantenir `connect-src 'self'` al domini d'admin i protegir claus/límits, el Worker d'admin exposa `POST /api/admin/spellcheck` amb proxy cap a l'API de Softcatalà/LanguageTool (amb *timeout* breu i *fallback* determinista local per a regles crítiques de català/castellà/anglès, com `l·l`, apòstrofs, diacrítics i castellanismes).
- Un diccionari propi del taller persistit a D1 (`studio_dictionary`) evita falsos positius en termes ceràmics i propis (`Hoji`, `Llotja`, `Argillà`, `celadon`, `xamota`, `gres`, `nautilusceramica`).

---

## 4. Previsualització real unificada amb edició visual (`a` + `e`)

- **Post-mortem de `feat/content-editor` i l'antic `src/editor.tsx`**: duplicar el markup amb `contentEditable` va provocar deriva visual respecte del redisseny `.studio-page`, corrupció de text pla en enganxar, i incapacitat d'editar metadades (`slugs`, `meta`, `alt`, estat de botiga).
- **Decisió**: el bundle d'admin (`dist-admin/`) construeix un segon punt d'entrada aïllat (`/preview.html`) que renderitza els **components públics reals** (`src/App.tsx` + `src/components.tsx` + `src/studio.css`) dins d'un `<iframe>` del mateix origen (`frame-ancestors 'self'` restringit únicament a `/preview.html`), hidratat en temps real via `postMessage` (`ContentProvider` + `MemoryRouter`).
- Les `@media` queries reals (`375px`, `768px`, `1440px`), `vw`/`dvh` i el tema clar/fosc s'executen amb fidelitat 1:1. Clicar qualsevol element sobre la pàgina envia l'identificador estructural al formulari per enfocar el camp corresponent, mantenint `dist/` totalment net de codi d'edició i els esborranys completament aïllats de `caches.default` i `sitemap-0.xml`.
