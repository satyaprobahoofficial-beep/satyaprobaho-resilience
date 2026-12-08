# Satyaprobaho Autonomous Agent Dashboard

Standalone operations dashboard for the Satyaprobaho recovery programme.

## Current implementation
- Evidence-first dashboard for GitHub, CircleCI, Cloudflare, TiDB, Supabase, Vercel, YouTube and Facebook.
- Read-only website / SEO probes for the public Worker.
- Server-side TiDB connectivity probe using the PostgreSQL-compatible endpoint and TLS certificate validation.
- TiDB credentials are read only from Vercel server-side environment variables; never sent to the browser or written to logs.
- The TiDB health route runs only read-only SELECT statements, returns aggregate newsroom/video/social queue counts, and closes the connection after each probe.
- Explicitly displays unverified integrations as pending; no fabricated connection states.
- Facebook and YouTube publishing remains manual-only.

## Required Vercel environment variables
- `TIDB_HOST`
- `TIDB_PORT` (5432)
- `TIDB_USER`
- `TIDB_PASSWORD` (sensitive secret)
- `TIDB_DATABASE`

Do not put credentials in source control, frontend code, query strings, or logs.

## Deployment
Deploy this folder as a separate Vercel project with root directory `autonomous-agent`. Install dependencies from `package.json`. The dashboard should be protected by Vercel SSO. API routes are read-only.

## Not yet implemented
No automated production repairs, schema migration, social publishing, or autonomous AI decision execution is enabled. Those actions require tested provider APIs, durable job state, backups, and approval gates.
