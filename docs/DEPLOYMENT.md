# Production deployment guide

## Option A — Vercel (recommended for the web app)

The UI processes documents **in the browser**, so Vercel's serverless limits do not apply to the main workflow.

1. Push the repository to GitHub.
2. In Vercel: **Add New → Project →** import the repo. The framework preset is detected as Next.js.
3. Environment variables (Project → Settings → Environment Variables):
   - `NEXT_PUBLIC_MAX_UPLOAD_MB` (e.g. `25`)
   - `NEXT_PUBLIC_MAX_BATCH_FILES` (e.g. `20`)
   - `API_KEY` — **set this** if you leave `/api/*` reachable on a public domain
   - `API_MAX_UPLOAD_MB=4` — keep it under Vercel's 4.5 MB request body limit
4. Deploy. Optionally add a custom domain (Project → Settings → Domains).

**API caveat on Vercel:** `/api/format` and `/api/analyze` run as serverless functions with a **4.5 MB request body limit** and the function timeout of your plan (routes set `maxDuration = 60`). For larger files or heavy automation, use option B for the API.

## Option B — Docker (self-hosted, full API limits)

```bash
docker compose up -d --build
```

- Put it behind a reverse proxy (Caddy/Nginx/Traefik) with TLS.
- Set `client_max_body_size` (Nginx) ≥ `API_MAX_UPLOAD_MB`.
- Health check: `GET /api/health`.
- The container is stateless. Templates live in each user's browser, so there is nothing to back up.

Nginx snippet:

```nginx
server {
  server_name docs.example.com;
  client_max_body_size 30m;
  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}
```

## Option C — Hybrid

Use Vercel for the UI and a Docker instance for the API (e.g. `api.example.com`). The UI does not call the API, so no extra configuration is needed.

## Security checklist
- [ ] `API_KEY` set wherever `/api/*` is publicly reachable
- [ ] Upload limits set (`NEXT_PUBLIC_MAX_UPLOAD_MB`, `API_MAX_UPLOAD_MB`, proxy body size)
- [ ] TLS enabled
- [ ] Rate limiting at the proxy/WAF for `/api/*` (the app does not rate-limit on its own)
- [ ] If you need SSO/team access, put the app behind your identity-aware proxy (Cloudflare Access, Vercel password protection, etc.). The app has no user accounts.

## Moving templates to a shared database (PostgreSQL)

Templates are stored per browser by design. To share them across a team:
1. Add API routes `GET/PUT/DELETE /api/templates/:id` backed by PostgreSQL (one `templates` table with `id`, `name`, `json`, `updated_at`, `owner`).
2. Implement `TemplateRepository` (`src/lib/storage/db.ts`) against those routes.
3. Add authentication first. A shared template store without auth lets anyone overwrite the team's templates.
