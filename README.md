This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

# Hubz Upload — Multi‑host Video Uploader

Neobrutalism-styled web app to upload a single video to multiple hosts with reliability. Supports Doodstream, BigWarp, PixelDrain, and Streamtape. Built with Next.js App Router.

## Features
- __Multi-provider upload__: Doodstream, BigWarp, PixelDrain, Streamtape (Krakenfiles stubbed)
- __Direct + fallback__: Doodstream tries direct browser upload, then falls back to server if blocked (CORS/network)
- __Robust retries__: Exponential backoff, long timeouts, and fresh FormData per attempt
- __Headers tuned__: Adds Referer/Origin for providers that require browser-like requests
- __Verification__: Streamtape verifies uploaded file before declaring success
- __Modes__: Sequential, Parallel, or Auto (with adjustable concurrency)
- __Settings UI__: Manage provider API keys; securely stored at `.hubz/keys.json`

## Tech Stack
- Next.js 15 (Turbopack), React 19
- NextAuth (Credentials)
- TypeScript, ESLint

## Requirements
- Node.js 18+ (LTS recommended)

## Quick Start
1) Install dependencies
```bash
npm install
```

2) Run dev server
```bash
npm run dev
```
By default on http://localhost:3000 (if in use, falls back to 3001).

3) Login
- Default user from `users.json`:
  - Username: `user`
  - Password: `user`

4) Configure API keys
- Open `/settings` and paste your provider keys
- Click “Panduan API Keys” for step-by-step guide: `/settings/api-keys-guide`
- Keys are saved server-side at `.hubz/keys.json`

5) Upload
- Go to `/`
- Select a file, choose providers, pick an upload mode (Sequential/Parallel/Auto), then Launch Upload

## API Keys
Server stores keys in `.hubz/keys.json`. You can manage via Settings UI or edit manually.

Example manual file:
```json
{
  "doodstreamApiKey": "...",
  "bigwarpApiKey": "...",
  "pixeldrainApiKey": "...",
  "streamtapeLogin": "...",
  "streamtapeApiKey": "...",
  "krakenfilesApiKey": "..."
}
```

See in-app guide: `/settings/api-keys-guide`.

## Scripts
- `npm run dev` — start dev server (Turbopack)
- `npm run build` — production build
- `npm run start` — start production server
- `npm run lint` — run ESLint

## Project Structure (key files)
- `src/app/page.tsx` — upload UI and flow
- `src/app/api/upload/route.ts` — server upload handlers (Doodstream, BigWarp, PixelDrain, Streamtape)
- `src/app/settings/page.tsx` — Settings UI to manage keys
- `src/app/settings/api-keys-guide/page.tsx` — API key how-to guide
- `src/lib/server/settings.ts` — read/write `.hubz/keys.json`
- `src/auth.ts` — NextAuth (Credentials)

## Environment
- `AUTH_SECRET` or `NEXTAUTH_SECRET` (optional in dev; defaults to `dev-secret`)

## Provider Notes
- __Doodstream__: Uses `api_key` in multipart form-data. Tries direct upload; if CORS/network fails, falls back to server.
- __BigWarp__: Adds `Referer`/`Origin` headers; retries on 500/502/503/504/429.
- __PixelDrain__: Basic Auth as `apiKey:` (username is key, blank password). Uses `X-File-Name` header.
- __Streamtape__: Requires `streamtapeLogin` and `streamtapeApiKey`; includes post‑upload verification.

## Troubleshooting
- Port 3000 busy → dev uses 3001 (see console output)
- Upload fails
  - Check `/settings` keys
  - Try Sequential mode for flaky hosts
  - See terminal logs for server responses
- PixelDrain timeouts → confirm key format and long uploads are allowed; try again
- BigWarp 500 → retries are built-in; if persistent, switch to Sequential and re-try later

## Security
API keys are stored on the server and never accepted from clients. Settings endpoint persists to `.hubz/keys.json`.

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
