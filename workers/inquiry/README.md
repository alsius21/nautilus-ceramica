# Desplegament unificat a Cloudflare (`nautilusceramica.com`)

Tot el projecte — tant les 87 rutes estàtiques prerenderitzades (`./dist`) com el formulari de sol·licituds (`/api/inquiry`) — es desplega conjuntament a **Cloudflare Workers + Static Assets** des del [`wrangler.jsonc`](../../wrangler.jsonc) de l'arrel, sense dependre de GitHub Pages ni de serveis externs.

- Les pàgines estàtiques, imatges, fonts i `404.html` se serveixen directament des de la CDN de Cloudflare sense invocar el Worker.
- Només `/api/*` passa pel Worker (`run_worker_first: ["/api/*"]`), que valida **Cloudflare Turnstile** i envia el correu per `send_email` al mateix domini (`/api/inquiry`).

## 1. Verificar l'adreça de destinació a Cloudflare Email Routing

Al pla gratuït de Cloudflare Workers, `send_email` només envia a **Destination addresses verificades** dins del teu compte:

- A **Cloudflare → nautilusceramica.com → Email → Email Routing → Destination addresses**, posa a `INQUIRY_TO_EMAIL` dins [`wrangler.jsonc`](../../wrangler.jsonc) l'adreça personal que ja tens verificada, o bé afegeix `info@nautilusceramica.com` mateix com a *Destination address* (Email Routing et reenviarà l'enllaç de verificació a la teva bústia).
- El correu surt amb `From: Nautilus Ceramica <info@nautilusceramica.com>` i `Reply-To` amb el nom i el correu del visitant.

## 2. Crear el widget de Cloudflare Turnstile

1. Ves a **Cloudflare Dashboard → Turnstile → Add widget**.
2. Afegeix els hostnames `nautilusceramica.com`, `www.nautilusceramica.com`, `localhost` i `127.0.0.1` (mode **Managed**).
3. Configura les dues claus:
   - **Site Key** → a `PUBLIC_TURNSTILE_SITE_KEY` dins `.env` (i a les variables de l'entorn de build si desplegues des de CI).
   - **Secret Key** → al Worker amb Wrangler:
     ```powershell
     pnpm dlx wrangler secret put TURNSTILE_SECRET_KEY
     ```

## 3. Provar en local (`http://localhost:5173/comanda/sollicitud/`)

1. Copia `.dev.vars.example` a `.dev.vars` a l'arrel del projecte (ja porta la clau secreta de prova oficial de Cloudflare).
2. A `.env`, si vols provar el widget en local abans de posar la clau definitiva, posa `PUBLIC_TURNSTILE_SITE_KEY=1x00000000000000000000AA`.
3. Arrenca el Worker local al port `8787` (Vite ja redirigeix `/api` cap a `127.0.0.1:8787` automàticament):
   ```powershell
   pnpm dlx wrangler dev --port 8787
   ```
   *(Afegeix `--remote` si vols provar l'enviament real de correu cap a la teva bústia).*

## 4. Desplegar a `nautilusceramica.com`

```powershell
pnpm cf:deploy
```

Com que `wrangler.jsonc` declara `nautilusceramica.com` i `www.nautilusceramica.com` amb `"custom_domain": true`, Cloudflare configurarà automàticament els registres DNS i els certificats SSL del domini.
