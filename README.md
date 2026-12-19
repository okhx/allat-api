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

## Invite registration and promo codes

Administrators can open or close invite registration under **Invitations**. Closing it pauses new sign-ups while existing members can still sign in. Unused invite codes keep their original expiry dates.

Use **Invitations → Create promo code** to set the credits per redemption and the total redemption limit. Members enter the code under **Balance → Redeem promo code**. Each account can redeem a given code once. Administrators can revoke a code to prevent future redemptions.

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

Admins can use **Probe model speed** in a model row to send a short streaming prompt. To probe automatically, set `AUTO_SPEED_PROBES=1`. Provider syncs and the daily Vercel job each probe up to five eligible models, with the oldest attempts first. Set `CRON_SECRET` to a random secret in Vercel for the daily job. The provider can bill these probe requests. Models that do not support the probe or omit stream usage will show no new reading.

### Provider keys

Paste up to ten API keys for a provider, one per line. Allat encrypts the pool, selects a key for each upstream request, and tries another key on a credential rejection (HTTP 401). Keep keys with equivalent model access in the same pool. Use **Edit provider** to append new keys or replace the pool.

### Model access and crypto top-ups

In **Models → Edit model metadata**, choose **Paid per 1M tokens** to bill the catalog's input and output prices. Both rates are required, with zero allowed for one direction. Bulk edits can switch several models to token billing while keeping their individual rates.

For example, at 2 credits per million input tokens and 8 credits per million output tokens, a request with 1,000 input and 500 output tokens costs 0.006 credits. Allat reserves estimated funds during the request, settles from the provider's reported token counts, and releases the unused hold. Charges round up to the nearest millionth of a credit. If actual usage exceeds the estimate, Allat records the actual charge and future paid requests require a sufficient balance. Token-priced generation defaults to an output cap of 1,024 tokens, or a lower catalog limit, when the client supplies no cap.

Providers must report token usage for token billing. Allat requests usage on compatible streams and can continue reading an accepted stream after a client disconnects to settle reported usage. If usage is unavailable, Allat reports an upstream error and releases the hold. [OpenAI token usage](https://developers.openai.com/api/docs/guides/token-counting)

**Free** models use zero credits. **Paid per request** uses an explicit flat price when the upstream accepts the request. Existing unpriced models continue routing at zero credit cost until configured. All requests require an Allat API key.

1. Set `LAVE_PAY_API_KEY` to the Lave Pay merchant key. Set `LAVE_PAY_WEBHOOK_SECRET` to the merchant's webhook signing secret. Add both to Vercel Production, then redeploy. [Lave Pay merchant API](https://laveshka.io/docs/lave-pay)
2. In Lave Pay, set the webhook URL to `https://YOUR-ALLAT-DOMAIN/api/lave-pay/webhook` and run the merchant's webhook test.
3. In Allat, open **Balance → Top up with crypto**. Enter the credit amount and select a coin and network. Lave Pay quotes the exact transfer amount. Allat credits the invoice's USD face value at one credit per US dollar after confirmation. Use **Check payment** for a status refresh.

Top-ups support USDT on TRON, BNB Smart Chain, Ethereum, TON and Solana, plus GRAM on TON, TRX, SOL, BNB, ETH and LTC on their supported networks. Lave Pay uses `GRAM` for the native asset and accepts `TON` as a network alias. Follow the exact amount and network on the invoice. Litecoin payments use standard on-chain transfers. Existing USDT/TRON invoices continue using their original terms. [Lave Pay payment methods](https://laveshka.io/docs/lave-pay#seamless)

Paid or refunded notifications are authenticated and processed once. A merchant refund reverses the original Allat credits and can leave a negative balance if they were used. Keep merchant credentials in the server environment.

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
2. Paste and run the entire [schema.sql](schema.sql). For an existing Allat database, rerun the same file before deploying this update. It adds the wallet, payment, and probe tables while preserving existing records. Local SQLite creates the new tables on startup.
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
