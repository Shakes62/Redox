# WhatsApp bot configuration

The website and WhatsApp bot run as separate applications. The only website-side setting is `STORE_INTEGRATION_SECRET` in the website's server environment, plus the read-only `/api/integrations/catalog` endpoint. No WhatsApp bot controls live in the website admin.

Configure the bot's own `Bot/.env` using [the bot setup guide](../Bot/README.md). Set the hosting service root directory to `Bot` so only the bot service is delivered. You need:

- `STORE_URL` and the same `STORE_INTEGRATION_SECRET` used on the website.
- `AI_PROVIDER=claude` with `ANTHROPIC_API_KEY`, or `AI_PROVIDER=gemini` with `GEMINI_API_KEY`. Do not set both providers active. `AI_MODEL` is optional.
- `KAPSO_API_KEY`, `KAPSO_PHONE_NUMBER_ID=1522336220952708`, and a fresh `KAPSO_WEBHOOK_SECRET` that you also set in Kapso.
- `BOT_ENABLED=true` only after all required values are configured.

`BOT_ACCESS_SECRET` is optional; it is only for clients that need the separate `/mcp` tool endpoint. It is not used for WhatsApp webhooks. The bot replies in everyday, friendly language, identifies itself as AI when asked, and gets live stock and product details from the website. It will not invent missing store policies.
