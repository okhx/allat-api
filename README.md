# Allat AI Gateway

Allat is an invitation-only website and API gateway for OpenAI-compatible upstream providers. It runs on Node.js 24 or newer and stores its data in SQLite. There are no packages to install.

## Run locally

```sh
npm start
```

1. Open [http://localhost:3000](http://localhost:3000) and select **Set up admin**. Enter a username, password and the setup code printed in the server terminal. You can also set `ADMIN_SETUP_TOKEN` before starting the server.
2. Open **Providers**, select **Add provider**, and enter the upstream API base URL and API key. For example, use `https://openrouter.ai/api/v1` for an OpenRouter account. The base URL is the prefix immediately before `/models` and any inference paths.
3. Open **Invitations** and create a code. Share it with the intended member. The code can be used once within seven days. Members can register on the website with a username, password and invite code.
4. Open **API keys** to create a personal Allat key. Copy it when it appears.

## Catalog and routing

Allat imports a provider's `GET /models` catalog when you connect it, edit it or select **Sync models**. It detects model companies from model IDs, names and ownership metadata. Known companies and model families use brand marks. Unrecognized companies use a monogram.

Prices are shown in USD per million tokens. Providers that report per-token prices are converted automatically. Context and maximum input and output values are distinct fields. If an upstream omits a field, the catalog shows a dash. Administrators can supply or correct display values from the model catalog. These overrides persist across syncs. The connected provider meters inference and determines the actual charges.

When providers share an upstream model ID, the first keeps the original ID and additional routes get distinct IDs. Use the public ID shown in the live catalog.

```sh
curl http://localhost:3000/v1/models \
  -H "Authorization: Bearer $ALLAT_API_KEY"
```

Use the same base URL and key in an OpenAI-compatible client. The gateway forwards chat completions, responses, embeddings and text completions where supported. Streaming responses pass through as server-sent events. The site includes a quickstart with examples for the current domain.

## Run on your domain

Set `PUBLIC_URL` to your HTTPS origin, for example `https://api.example.com`. Route that origin to the Allat server through an HTTPS reverse proxy. Disable proxy response buffering for `/v1/` so streaming responses reach clients as they arrive. Set `HOST=127.0.0.1` when the proxy runs on the same host and `PORT` if you need a different port.

Keep a persistent `DATA_DIR` for the SQLite database and its provider encryption key. It defaults to `data/` alongside the code. Back up both together. Use environment variables in your process manager to configure the server. Keep the first-admin setup code private until it has been used.

## Host the website on Vercel

This walkthrough serves the website from Vercel and runs the Node.js gateway on Railway. Members use one public domain for the dashboard and `/v1` API. SQLite stays on the gateway's persistent volume, so this setup needs a Vercel project, a Railway service and volume, and an upstream provider account with an API key. You can start with a `vercel.app` domain. [Vercel external rewrites](https://vercel.com/docs/routing/rewrites)

### 1. Deploy the gateway and attach storage

1. Push the project to a Git repository. The local `data/` directory is ignored by Git.
2. Create a Railway service from that repository. Use Node.js 24 or newer and set the start command to `npm start`.
3. Attach a volume mounted at `/app/data`. Keep the SQLite database and `provider-encryption.key` together when backing up or restoring data. [Railway volumes](https://docs.railway.com/volumes)
4. Under **Networking → Public Networking**, select **Generate Domain**. Save the resulting HTTPS URL for the rewrite configuration. [Railway domains](https://docs.railway.com/networking/domains/working-with-domains)

Set these variables on the **Railway service**.

| Variable | Value |
| --- | --- |
| `DATA_DIR` | `/app/data`, the persistent volume mount path |
| `PUBLIC_URL` | The exact Vercel production origin, such as `https://allat-example.vercel.app` or `https://api.example.com`. This controls the dashboard's origin check and secure session cookies. |
| `ADMIN_SETUP_TOKEN` | A private, one-time setup value. Generate one with `openssl rand -hex 32`. You can remove the variable after claiming the admin account. |

Railway provides the port and Allat listens on `0.0.0.0` by default. Enter upstream API keys in the Allat **Providers** dashboard. Allat creates the SQLite database and encryption key when the gateway first starts on the volume.

### 2. Deploy the frontend

1. Add a `vercel.json` file at the root of your repository. Replace both instances of `allat-origin.up.railway.app` with the Railway hostname from step 1.

   ```json
   {
     "$schema": "https://openapi.vercel.sh/vercel.json",
     "framework": null,
     "outputDirectory": "public",
     "rewrites": [
       {
         "source": "/api/:path*",
         "destination": "https://allat-origin.up.railway.app/api/:path*"
       },
       {
         "source": "/v1/:path*",
         "destination": "https://allat-origin.up.railway.app/v1/:path*"
       }
     ],
     "headers": [
       {
         "source": "/",
         "headers": [
           {
             "key": "Content-Security-Policy",
             "value": "default-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; frame-ancestors 'none'; form-action 'self'; base-uri 'none'"
           }
         ]
       }
     ]
   }
   ```

2. Push the configuration and import the repository into Vercel. Choose **Other** as the framework preset and leave the build command empty. The frontend uses zero Vercel environment variables in this setup. [Vercel build settings](https://vercel.com/docs/builds/configure-a-build)
3. Use the assigned production `vercel.app` hostname, or add your domain in **Settings → Domains** and follow the DNS instructions. Set Railway's `PUBLIC_URL` to that exact HTTPS origin and let Railway redeploy. Use the production URL for sign-in and setup. [Vercel custom domains](https://vercel.com/docs/domains/working-with-domains/add-a-domain)

### 3. Verify the deployment

Open the Vercel production URL and select **Set up admin**. Use your setup token, connect a provider, create a key, and call the public Vercel domain.

```sh
curl https://allat-example.vercel.app/v1/models \
  -H "Authorization: Bearer $ALLAT_API_KEY"
```

Vercel's proxy allows up to 120 seconds before the first byte and between chunks. Test a short streaming request as well as model listing. [Vercel proxy timeouts](https://vercel.com/changelog/cdn-origin-timeout-increased-to-two-minutes)

### Run everything on Vercel Functions

A Vercel-only deployment requires porting the Node server to a Vercel Function handler and migrating the SQLite data layer to a persistent database such as Neon Postgres. That port would also need the database connection string and a stable provider encryption key in Vercel's server environment. Vercel Functions provide a read-only filesystem with temporary scratch space. The walkthrough above uses the existing gateway and storage code. [Vercel runtimes](https://vercel.com/docs/functions/runtimes), [Postgres on Vercel](https://vercel.com/docs/postgres)

Brand marks are from [LobeHub Icons](https://github.com/lobehub/lobe-icons). The font is [Bai Jamjuree](https://fonts.google.com/specimen/Bai+Jamjuree).
