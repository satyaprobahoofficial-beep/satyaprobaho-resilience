# Satyaprobaho Autonomous Agent Dashboard

Standalone operations dashboard shell for the Satyaprobaho recovery programme.

## Current scope
- Evidence-first dashboard UI for GitHub, CircleCI, Cloudflare, TiDB, Supabase, Vercel, YouTube and Facebook.
- SEO / website check register and audit activity area.
- Explicitly displays unverified integrations as pending; it does not fabricate live connection status.
- No secrets, tokens, service-role keys or OAuth credentials are embedded in the frontend.

## Important: backend not yet activated
This is currently a static dashboard shell, not an autonomous repair agent. Live checks and repair actions require a separately deployed authenticated backend/agent runtime, provider credentials stored as server-side secrets, and an AI model connection. The frontend must never receive provider secrets.

## Safety requirements for the backend
- Admin authentication and role-based authorization.
- Secret redaction in all logs and outputs.
- Read-only audit by default; backups before changes.
- Human approval for production deploys, destructive database changes, paid services, DNS changes, token rotation, and external social publishing.
- Facebook and YouTube remain manual-publish only.
- Idempotent repair jobs, durable job state, retry limits, audit trail and rollback support.

## Hosting
This folder is intended to be deployed as a separate Vercel project with root directory autonomous-agent. Static output is the project root. No production project or custom domain is modified by this folder.
