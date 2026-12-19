# Allat AI Gateway

Allat is an invitation-only website and API gateway for OpenAI-compatible upstream providers. It runs on Node.js 24 or newer. Local development defaults to SQLite. Set `DATABASE_URL` to use Neon Postgres.

## Run locally

```sh
npm ci
npm start
```

1. Open [http://localhost:3000](http://localhost:3000) and select **Set up admin**. Enter a username, password and the setup code printed in the server terminal. You can also set `ADMIN_SETUP_TOKEN` before starting the server.
2. Open **Providers**, select **Add provider**, and enter the upstream API base URL and API key. For example, use `https://openrouter.ai/api/v1` for an OpenRouter account. The base URL is the prefix immediately before `/models` and any inference paths.
3. Open **Invitations** and create a code. Share it with the intended member. The code can be used once within seven days. Members can register on the website with a username, password and invite code.
4. Open **API keys** to create a personal Allat key. Copy it when it appears.

## Catalog and routing

Allat imports a provider's `GET /models` catalog when you connect it, edit it or select **Sync models**. The homepage shows the active model catalog publicly. Members still need an Allat key to make inference requests. The catalog detects model companies from IDs, names and ownership metadata.

Prices are shown in USD per million tokens. The catalog shows separate context, input and output limits when available. Administrators can edit one model or select multiple rows and use **Edit selected** to apply shared prices and token limits. Token fields accept shorthand such as `128K`, `1M` and `1.5M`. Blank bulk fields leave the existing values in place. The connected provider meters inference and determines the actual charges.

Administrators can set a public model ID and display name for each model. **Public model ID** is the value clients send to Allat. Allat forwards the provider's own ID to the upstream, and passes the provider's response through. The model's original Allat ID remains accepted for existing clients. Aliases and display overrides persist across syncs.

```sh
curl http://localhost:3000/v1/models \
  -H "Authorization: Bearer $ALLAT_API_KEY"
```

Use the same base URL and key in an OpenAI-compatible client. The gateway forwards chat completions, responses, embeddings and text completions where supported. Streaming responses pass through as server-sent events. The site includes a quickstart with examples for the current domain.

### Output speed

The catalog shows a moving average of the output tokens per second Allat observed on streams that reported usage. It starts after the first streamed output and excludes time waiting for that output. With compatible chat providers, send `"stream": true` and `"stream_options": {"include_usage": true}` to supply the token count. Rows without a usable sample show a dash. Allat forwards chunks as they arrive. The upstream model and hardware determine token generation speed. [OpenAI streaming usage](https://developers.openai.com/api/reference/resources/chat/subresources/completions/streaming-events/)

### Connect a self-hosted runner

Run an OpenAI-compatible server such as Ollama or vLLM on your own machine or GPU host. In Allat, go to **Providers → Connect runner** and enter its `/v1` base URL and bearer key. Allat imports the models the runner serves. [Ollama compatibility](https://docs.ollama.com/api/openai-compatibility), [vLLM server](https://docs.vllm.ai/en/latest/serving/online_serving/openai_compatible_server/)

For an Ollama runner on the same machine as a standalone Allat server, start Ollama, pull a model with `ollama pull qwen3:8b`, and start Allat with `ALLOW_LOCAL_UPSTREAMS=1 npm start`. Enter `http://127.0.0.1:11434/v1` in the runner form. For Vercel, use a reachable HTTPS runner protected by a bearer key. If you use Ollama, put the bearer check on the HTTPS reverse proxy in front of it.

## Run on your domain

Set `PUBLIC_URL` to your HTTPS origin, for example `https://api.example.com`. Route that origin to the Allat server through an HTTPS reverse proxy. Disable proxy response buffering for `/v1/` so streaming responses reach clients as they arrive. Set `HOST=127.0.0.1` when the proxy runs on the same host and `PORT` if you need a different port.

Keep a persistent `DATA_DIR` for the SQLite database and its provider encryption key. It defaults to `data/` alongside the code. Back up both together. Use environment variables in your process manager to configure the server. Keep the first-admin setup code private until it has been used.

## Deploy on Vercel with Neon

Vercel serves the website and runs the gateway, including the dashboard API under `/api` and inference under `/v1`. Neon stores accounts, sessions, invitations, API keys, providers, and model metadata. [Express on Vercel](https://vercel.com/docs/frameworks/backend/express)

### 1. Create the database

1. Open **SQL Editor** in Neon and select the branch and database you want Allat to use.
2. Paste and run the entire [schema.sql](schema.sql). For an existing Allat database, rerun the same file before deploying this update. It adds the alias and speed tables without moving existing accounts or models. Local SQLite creates the new tables on startup.
3. In Neon, click **Connect**, enable **Connection pooling**, and copy the connection string for the same branch and database. [Neon connection pooling](https://neon.com/docs/connect/connection-pooling)

### 2. Set production environment variables

Import the repository into Vercel with the **Express** framework preset. Use the checked-in `vercel.json`. If you imported an older version using the **Other** preset, reset the build and output directory overrides to their defaults.

Set these values in Vercel under **Settings → Environment Variables → Production**. Redeploy after changing them. [Vercel environment variables](https://vercel.com/docs/environment-variables)

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | The pooled Neon connection string from **Connect**. The Neon integration may already supply it. |
| `ADMIN_SETUP_TOKEN` | Your private first-admin token. Use the one you already added, or generate one with `openssl rand -hex 32`. |
| `PROVIDER_ENCRYPTION_KEY` | A separate secret. Run `openssl rand -hex 32` and save the resulting 64 hexadecimal characters. Keep this key stable across deployments so Allat can decrypt saved upstream keys. |
| `PUBLIC_URL` | The exact HTTPS origin you plan to use, such as `https://allat.example.com`. When omitted, Allat uses `VERCEL_PROJECT_PRODUCTION_URL` if Vercel exposes it. |

### 3. Claim and test the gateway

Deploy, open the production URL, and select **Set up admin**. Enter your setup token to claim the admin account. Add your upstream API key in **Providers** and create an Allat key under **API keys**.

```sh
curl https://allat.example.com/v1/models \
  -H "Authorization: Bearer $ALLAT_API_KEY"
```

The same Neon configuration also works with `npm start` on a Node host. Set the variables through your shell or process manager. When running Vercel previews with a gateway, use a separate Neon branch and set `PUBLIC_URL` to the preview origin.

Brand marks are from [LobeHub Icons](https://github.com/lobehub/lobe-icons). The font is [Bai Jamjuree](https://fonts.google.com/specimen/Bai+Jamjuree).
