# Trading Desk — starter prototype

A dark, modular Next.js workspace scaffold for a multi-provider AI trading research desk.

## Included in this first increment

- Responsive dashboard shell and navigation
- AI Hub UI for provider catalog and task routing
- MCP Hub UI for registering MCP server endpoints
- Data Hub UI for market-data provider selection
- Planned Trade Journal and ICT/CRT Playbook sections
- Clear demo-state labels; no fake live market quotes
- Server-only environment variable template

## Important implementation status

This is a **front-end prototype**, not a production trading platform.
The forms currently maintain local UI state only. They do not store API keys,
authenticate with providers, execute MCP calls, or fetch market data.

TradingView MCP must be integrated through a server-side MCP client and its
supported OAuth flow. Do not assume MCP access grants chart-library rights or
unrestricted historical/real-time data. Verify the current TradingView terms,
subscription entitlements, and tool list before enabling a connector.

## Run locally

Requirements: Node.js 20+ and npm.

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## Private single-owner access

The app is configured for one owner, not public sign-up or multiple accounts. Middleware protects the workspace and API routes with a signed, HTTP-only session cookie. Set DESKAI_ACCESS_PASSWORD (12+ characters) and DESKAI_AUTH_SECRET (32+ random characters) in the hosting environment before opening the app. If either value is missing or too short, the workspace fails closed and redirects to the setup/login screen. No password or secret belongs in Git.

Sessions expire after 7 days; sign out clears the session cookie. This is an initial single-password gate, not a full identity provider. Keep the deployment private to your use and do not share the password. The repository itself may still be publicly readable if its GitHub visibility is public.

## AI screenshot review

Set `AI_API_KEY`, `AI_BASE_URL`, and `AI_MODEL` in the hosting provider's server-side environment settings. Never use a `NEXT_PUBLIC_` prefix for the key. The endpoint accepts PNG, JPEG, and WebP images up to 4 MB, sends them to an OpenAI-compatible vision endpoint from the server, and stores only the resulting text and image metadata in Supabase. Uploaded image bytes are not persisted. The output is limited to educational visual description and does not provide trade recommendations.

Apply `supabase/migrations/0002_login_limits_and_screenshot_analyses.sql` in the Supabase SQL Editor before enabling the login rate limiter and screenshot history. Login is limited to five failed attempts per IP in a 15-minute window, followed by a 15-minute lockout.

## Next engineering milestones

1. Add Supabase Auth and Postgres schema.
2. Add encrypted provider credential storage and server-side AI adapters.
3. Implement provider/model registry and task router.
4. Implement MCP client gateway, OAuth callback, tool allowlist, audit log,
   and read-only permissions by default.
5. Implement market-data adapter interface and source provenance metadata.
6. Integrate TradingView MCP where supported; separately implement chart
   embedding/datafeed according to TradingView licensing.
7. Add journal, chart upload, AI analysis, and data-quality tests.

## Security rules

- Never commit `.env.local`.
- Never put secrets in browser code or `NEXT_PUBLIC_*`.
- Never allow arbitrary MCP tool execution without per-tool approval.
- Keep integrations read-only until permissions and audit controls are tested.
- Do not place broker order execution in the initial release.
