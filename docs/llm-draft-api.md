# LLM draft API

The admin Worker exposes a separate server-to-server API at `https://cms-api.nautilusceramica.com/api/agent/v1`. It uses a bearer token in `LLM_CMS_API_TOKEN`; it does not use a browser session or Cloudflare Access JWT. The API can read drafts, create work and exhibition drafts, update existing drafts, and save editorial page drafts. It cannot publish, archive, edit already-published work, discard drafts, or access inquiries, media, or other admin routes.

## Configure

1. Generate a random secret with at least 32 characters. Keep the same value in the Cloudflare Worker secret and this workspace's ignored `.dev.vars` file.
2. Set the Worker secret:

   ```powershell
   pnpm exec wrangler secret put LLM_CMS_API_TOKEN --config workers/admin/wrangler.jsonc
   ```

3. Add these entries to `.dev.vars` (do not commit that file):

   ```dotenv
   LLM_CMS_API_TOKEN=<same-random-secret>
   LLM_CMS_API_URL=https://cms-api.nautilusceramica.com
   ```

4. Apply the new D1 migration and deploy the admin Worker:

   ```powershell
   pnpm exec wrangler d1 migrations apply nautilus-cms --remote --config workers/admin/wrangler.jsonc
   pnpm build:admin
   pnpm exec wrangler deploy --config workers/admin/wrangler.jsonc
   ```

The Wrangler config adds `cms-api.nautilusceramica.com` as a custom domain on the admin Worker. If a Cloudflare Access application already covers that hostname, configure it to allow server requests to reach the Worker; the API bearer token remains required.

## Endpoints

Every request must send `Authorization: Bearer <token>` and use HTTPS. Responses are `application/json` and `Cache-Control: no-store`.

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/agent/v1/drafts` | Lists work, exhibition, and editorial page drafts. |
| `POST` | `/api/agent/v1/drafts/works` | Creates a work draft from a full work object. |
| `PUT` | `/api/agent/v1/drafts/works/{id}` | Replaces an existing work draft. |
| `POST` | `/api/agent/v1/drafts/exhibitions` | Creates an exhibition draft from a full exhibition object. |
| `PUT` | `/api/agent/v1/drafts/exhibitions/{slug}` | Replaces an existing exhibition draft. |
| `PUT` | `/api/agent/v1/drafts/pages/{pageKey}` | Saves a page draft (`home`, `about`, `legal`, `cookies`, or `studio`). |

Work and exhibition writes accept complete objects matching the existing CMS schema. Omit `status` or set it to `draft`; other statuses are rejected. Page writes accept `{ "content": <full page content> }`. Draft validation uses the same schemas as the CMS editor. Work and exhibition changes are recorded in content revisions as `llm-service`; page draft saves are recorded in `editorial_draft_revisions` with the same actor.

## Use from this workspace

The local helper reads the token from the process environment or ignored `.dev.vars`, and never prints it:

```powershell
node tools/cms-agent-api.mjs drafts
node tools/cms-agent-api.mjs update-page home .\drafts\home.json
node tools/cms-agent-api.mjs update-work bol-de-mostra .\drafts\bol-de-mostra.json
```

It also supports `create-work`, `create-exhibition`, and `update-exhibition`. For updates, save a complete JSON payload to the indicated file. This helper is intended for use by the coding agent when you ask it to manage content; you do not need to operate the admin UI for those changes.
