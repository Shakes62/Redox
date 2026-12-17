# REDOX WhatsApp bot

This is a separate service from the REDOX website. It uses the website's protected, read-only catalogue endpoint for live prices and availability, and uses the AI provider you select to write replies. The website admin has no bot controls.

The bot is told to sound friendly and relaxed, use everyday English and short WhatsApp replies, and never pretend to be human. It says it is an AI helper if asked. It only uses live product results and the approved text in `policies.md`; if information is missing, it says so and gives the support contact. Chat history is kept in memory for up to 24 hours and is cleared if the bot restarts.

## Choose Claude or Gemini

Copy `.env.example` to `.env`. Pick one provider and add its API key:

```dotenv
AI_PROVIDER=claude
ANTHROPIC_API_KEY=your_anthropic_key
GEMINI_API_KEY=
```

To use Gemini instead:

```dotenv
AI_PROVIDER=gemini
GEMINI_API_KEY=your_google_ai_studio_key
ANTHROPIC_API_KEY=
```

Only the selected provider key is used. Claude defaults to `claude-haiku-5-5`; Gemini defaults to `gemini-3.8-flash`. You can override either with `AI_MODEL`. Model names change over time, so use a model your provider account can access. Claude calls the Anthropic Messages API; Gemini calls the Gemini `generateContent` API. This uses API keys and API billing, not a Claude Pro/Claude Code or Gemini consumer subscription.

## Environment keys

| Key | Required | Where it comes from |
| --- | --- | --- |
| `AI_PROVIDER` | Yes when bot enabled | Set to `claude` or `gemini` |
| `AI_MODEL` | No | Optional provider model ID; defaults are listed above |
| `ANTHROPIC_API_KEY` | Claude only | Anthropic Console API key |
| `GEMINI_API_KEY` | Gemini only | Google AI Studio API key |
| `PORT` | No | Bot port, defaults to `3200` |
| `HOST` | No | Bind address, defaults to `127.0.0.1` behind a proxy |
| `STORE_URL` | Yes | Website origin, e.g. local `http://127.0.0.1:3100`; production must use HTTPS |
| `STORE_INTEGRATION_SECRET` | Yes | Generate a random 32-byte secret. Set the same value in website `.env.local` / production environment and bot `.env` |
| `BOT_ENABLED` | Yes | Keep `false` until all keys and webhook settings are ready; set `true` to answer messages |
| `SUPPORT_CONTACT` | Recommended | A real email, phone or support channel for questions the bot cannot answer |
| `KAPSO_API_KEY` | Yes for WhatsApp | Create in Kapso Integrations → API keys |
| `KAPSO_PHONE_NUMBER_ID` | Yes for WhatsApp | Phone number ID from Kapso; the provided ID is `1522336220952708`. It is different from the display number `+1 555-824-9204` |
| `KAPSO_BUSINESS_PHONE_NUMBER` | Optional | Connected business display number (defaults to `+1 555-824-9204` for this setup). The bot blocks replies to its own number |
| `KAPSO_WEBHOOK_SECRET` | Yes for WhatsApp | Set this in the Kapso webhook and here; use a fresh random secret |
| `KAPSO_BASE_URL` | No | Defaults to `https://api.kapso.ai/meta/whatsapp` |
| `BOT_ACCESS_SECRET` | Only for `/mcp` | Separate random 32-byte secret if you expose MCP to an external coding agent or client; it is not the website secret or webhook secret |

Create independent secrets with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Keep real keys in local `.env` and your server secret manager. Never paste them into source files, browser variables, screenshots or chat. If a real key was ever committed or shared, rotate it in its provider dashboard.

## Run locally

Use Node 22.15 or newer. Keep the website and bot terminals separate:

```sh
# Terminal 1, repository root
npm run dev -- --port 3100

# Terminal 2, bot/
npm ci
npm start
```

Copy the bot's `.env.example` to `.env`, set the matching `STORE_INTEGRATION_SECRET` in the website `.env.local` and bot `.env`, and set `STORE_URL=http://127.0.0.1:3100`. The website needs its configured Neon development database to return live products. Never use the production database as a local test database.

Start with `BOT_ENABLED=false` while adding keys. After both services start, set it to `true` and restart the bot. The bot MCP endpoint is `http://127.0.0.1:3200/mcp`; it requires `BOT_ACCESS_SECRET` and can also be attached to tools in Claude or Gemini agent builders.

## Connect Kapso WhatsApp

In Kapso, add a phone-number webhook for `whatsapp.message.received` with the URL `https://YOUR_BOT_HOST/webhooks/kapso`. Use the same `KAPSO_WEBHOOK_SECRET` in Kapso's webhook setup and the bot environment. The bot checks Kapso's raw-body HMAC signature before reading each event. The service acknowledges the webhook, then gets current products/policies, asks the selected model, and sends the reply through the Kapso API. Route the number to this webhook bot only; turn off any other auto-reply workflow or hosted agent that would answer the same messages twice.

Use an HTTPS development tunnel to test local WhatsApp messages. Kapso cannot call a localhost URL. A WhatsApp user must message first for a normal free-form reply; outside Meta's 24-hour customer service window, an approved template is required.

The first version replies to text messages. Images, audio, voice notes, order lookups, automatic order placement, payment and refunds are not supported. Conversation history is process memory rather than a persistent database. A teammate handoff requires a separately configured Kapso inbox/workflow; the bot does not claim that a human was notified.

## Deploy the bot on its own server

Deploy this folder as the service root (`Bot/`) so the website is not bundled with the bot. Run `npm ci --omit=dev`, then `npm start` under a process supervisor. Put TLS reverse proxy in front, preserve `X-Webhook-Signature` and `Authorization`, and set a request body limit. Set production `STORE_URL` to the website HTTPS origin and use the same store secret on both services. Set all provider and Kapso secrets in the server's secret manager, not in the website's `.env`.

To deploy from source, set the hosting service root directory to `Bot`, use `npm ci --omit=dev` as the install command and `npm start` as the start command. The service uses the platform's `PORT` and must be reachable over HTTPS. Add every required environment variable from the table above in the hosting dashboard before starting it. Do not turn on `BOT_ENABLED` until the store endpoint, provider API key, Kapso webhook, and phone ID are configured.

The folder also includes a `Dockerfile` if your host deploys containers. Build from the repository root with `docker build -t redox-whatsapp-bot ./Bot`, then run it with the variables from `Bot/.env` and expose the platform's `PORT` over HTTPS.

The bot reads the catalogue from the website for each message. The bridge is authenticated, read-only, does not cache responses, excludes hidden products and exact stock counts, and fails closed when the website or database is unavailable. The bot will say it cannot check products when that happens.
