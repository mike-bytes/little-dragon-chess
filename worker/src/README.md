# Little Dragon Chess — AI Worker

This Cloudflare Worker provides AI-powered teaching explanations for Little Dragon Chess using the Google Gemini API.

It acts as a backend proxy between the frontend and Gemini. The Gemini API key is kept server-side and is never exposed to the browser.

## Responsibilities

- Receives chess puzzle context from the frontend.
- Validates incoming requests and puzzle data.
- Applies per-IP rate limiting.
- Sends valid requests to the Gemini API.
- Validates Gemini's response before returning it to the frontend.
- Returns generic errors to clients without exposing internal Gemini API error details.

## Configuration

The Worker requires the following Cloudflare configuration.

### Secret

| Name             | Description           |
| ---------------- | --------------------- |
| `GEMINI_API_KEY` | Google Gemini API key |

Add this under the Worker’s **Settings → Variables and Secrets** in the Cloudflare dashboard. Store it as a secret, not a plain-text variable.

### Rate Limiting Binding

| Binding name      | Purpose                                          |
| ----------------- | ------------------------------------------------ |
| `AI_RATE_LIMITER` | Limits requests based on the client's IP address |

Configure the rate-limiting binding in the Cloudflare dashboard to match the binding name used in `src/index.js`.

The Worker uses Cloudflare's `CF-Connecting-IP` header to identify the client.

**Note:** Per-IP rate limiting helps reduce abuse but is not a global usage limit. Requests from multiple IP addresses can still consume Gemini API quota.

## Allowed Origins

The Worker currently allows requests from:

- `https://mike-bytes.github.io`
- `http://localhost:5173` (local development)

Update the `ALLOWED_ORIGINS` array in `src/index.js` if the frontend's domain or local development port changes.

CORS restrictions are not authentication. They help control browser-based cross-origin access but do not prevent direct HTTP clients from calling a public Worker.

## API Behavior

The Worker accepts POST requests containing chess puzzle context and returns AI-generated teaching explanations.

It also handles OPTIONS requests for browser CORS preflight.

Invalid requests are rejected before calling Gemini. Requests that exceed the configured rate limit receive an HTTP 429 response.

Gemini API failures return a generic error to the client. Detailed upstream errors are logged server-side for debugging.

## Security Notes

- Never commit `GEMINI_API_KEY` or other credentials.
- Never expose the Gemini API key in frontend code.
- Keep request-size and solution-length validation enabled.
- Keep rate limiting enabled.
- Do not return raw Gemini API error details to clients.
- Monitor Gemini API usage and configure appropriate usage limits where available.

## Deployment

The Worker is deployed separately from the Vue frontend.

Deployment and configuration are managed through the Cloudflare dashboard.

The frontend is deployed independently through the repository's GitHub Pages workflow.

## Development

When testing locally, make sure `http://localhost:5173` is included in `ALLOWED_ORIGINS`.

The frontend should communicate with the deployed or locally running Worker endpoint, depending on the development setup.
