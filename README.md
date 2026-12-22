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
