# Little Dragon Chess — AI Worker

This Cloudflare Worker provides AI-powered teaching explanations for Little Dragon Chess using the Google Gemini API.

It acts as a backend proxy between the Vue frontend and Gemini. The Gemini API key is stored server-side and is never exposed to the browser.

## Responsibilities

- Receives chess puzzle context from the frontend.
- Validates incoming requests and puzzle data.
- Applies per-IP rate limiting.
- Enforces a global daily request limit.
- Sends valid requests to the Gemini API.
- Validates Gemini's response before returning it to the frontend.
- Returns generic errors to clients without exposing internal implementation details.

## Architecture

The Worker uses two Cloudflare services to control API usage:

| Component           | Purpose                                                                          |
| ------------------- | -------------------------------------------------------------------------------- |
| `AI_RATE_LIMITER`   | Limits requests by client IP address.                                            |
| `DAILY_USAGE_LIMIT` | Enforces a shared daily request limit across all clients using a Durable Object. |

### Per-IP Rate Limiting

The Worker uses Cloudflare's `CF-Connecting-IP` header to identify the client.

The current configuration allows **10 requests per IP address per 60 seconds**.

This helps reduce repeated requests from individual clients.

### Global Daily Usage Limit

A SQLite-backed Cloudflare Durable Object tracks the total number of requests across all clients.

| Setting              | Value               |
| -------------------- | ------------------- |
| Binding              | `DAILY_USAGE_LIMIT` |
| Durable Object class | `DailyUsageLimit`   |
| Daily limit          | 1,000 requests      |
| Reset                | Daily at 00:00 UTC  |

All requests share the same Durable Object instance, ensuring the limit is global rather than per IP address.

Requests that reach the daily limit receive HTTP `429 Too Many Requests`.

The daily counter is incremented immediately before calling Gemini. Consequently, requests that subsequently fail at the Gemini API may still count toward the daily limit.

These limits provide application-level usage controls; they do not guarantee a specific Gemini billing limit.

## Configuration

Worker configuration is managed in `worker/wrangler.toml`.

### Secret

| Name             | Description           |
| ---------------- | --------------------- |
| `GEMINI_API_KEY` | Google Gemini API key |

Set the secret using Wrangler:

```bash
npx wrangler secret put GEMINI_API_KEY
```

Enter the API key when prompted.

Never store this key in `wrangler.toml`, frontend code, or source control.

### Cloudflare Bindings

The following bindings are declared in `wrangler.toml`:

| Binding             | Type           | Configuration              |
| ------------------- | -------------- | -------------------------- |
| `AI_RATE_LIMITER`   | Rate Limit     | 10 requests per 60 seconds |
| `DAILY_USAGE_LIMIT` | Durable Object | `DailyUsageLimit`          |

The Durable Object SQLite migration is also declared in `wrangler.toml`.

Keep the binding names consistent with the names referenced in `src/index.js`.

## Allowed Origins

The Worker currently allows these origins:

- `https://mike-bytes.github.io`
- `http://localhost:5173`

Update the `ALLOWED_ORIGINS` array in `src/index.js` if the frontend domain or local development port changes.

CORS restrictions are not authentication. They control browser-based cross-origin access but do not prevent direct HTTP clients from calling a public Worker.

## API Behavior

The Worker accepts POST requests containing chess puzzle context and returns AI-generated teaching explanations.

It also handles OPTIONS requests for browser CORS preflight.

Invalid requests are rejected before calling Gemini. Requests exceeding either usage limit receive HTTP `429 Too Many Requests`.

Gemini API failures return a generic error to the client. Detailed upstream errors are logged server-side for debugging.

## Security Notes

- Never commit `GEMINI_API_KEY` or other credentials.
- Never expose the Gemini API key in frontend code.
- Keep request-size and solution-length validation enabled.
- Keep both rate limiting and the global daily limit enabled.
- Do not expose internal Gemini API error details to clients.
- Monitor Gemini API usage and configure appropriate billing or usage limits with Google.
- Remember that CORS is not authentication or protection against direct API calls.

## Deployment

The Worker is deployed independently from the Vue frontend using Wrangler.

From the repository root, navigate to the Worker directory:

```bash
cd worker
```

Deploy to Cloudflare:

```bash
npx wrangler deploy
```

The deployment uses `worker/wrangler.toml` to configure the Worker, bindings, and Durable Object migration.

Set or update the Gemini API key separately when needed:

```bash
npx wrangler secret put GEMINI_API_KEY
```

The frontend is deployed independently through the repository's GitHub Pages workflow.

## Development

The Worker directory contains:

```text
worker/
├── src/
│   └── index.js
└── wrangler.toml
```

For local development:

- Include `http://localhost:5173` in `ALLOWED_ORIGINS`.
- Configure the required Gemini API secret for local testing.
- Use Wrangler to run the Worker locally:

```bash
npx wrangler dev
```

The frontend should communicate with the deployed or locally running Worker endpoint, depending on the development setup.
