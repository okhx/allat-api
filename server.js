import { createServer } from 'node:http'
import { createCipheriv, createDecipheriv, createHash, randomBytes, randomInt, randomUUID, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { createReadStream, mkdirSync, readFileSync, writeFileSync, statSync } from 'node:fs'
import { resolve, extname, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Readable, Writable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { waitUntil } from '@vercel/functions'
import { detectModelCompany, fields, normalizeModel } from './catalog.js'
import { openDatabase } from './database.js'
import { StreamSpeed } from './stream-speed.js'
import { HttpError } from './http-error.js'
import { addEntry, captureFunds, creditUnits, holdFunds } from './wallet.js'
import { meteredRates, prepareMeteredRequest, tokenCharge, tokenUsage } from './token-billing.js'
import { laveWebhook, topup, walletPage } from './lave-pay.js'

const root = fileURLToPath(new URL('.', import.meta.url))
const publicDir = resolve(root, 'public')
const dataDir = resolve(process.env.DATA_DIR || resolve(root, 'data'))
const databaseUrl = process.env.DATABASE_URL
const vercel = process.env.VERCEL === '1'
const port = Number(process.env.PORT || 3000)
const host = process.env.HOST || '0.0.0.0'
const publicUrl = process.env.PUBLIC_URL || (vercel && process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? 'https://' + process.env.VERCEL_PROJECT_PRODUCTION_URL
  : null)
const publicOrigin = publicUrl ? new URL(publicUrl).origin : null

if (vercel && !databaseUrl) throw new Error('Set DATABASE_URL to a pooled Neon connection string.')
if (vercel && !publicOrigin?.startsWith('https:')) throw new Error('Set PUBLIC_URL to your public HTTPS origin.')

function providerEncryptionKey() {
  if (databaseUrl) {
    const secret = process.env.PROVIDER_ENCRYPTION_KEY || ''
    if (!/^[a-f0-9]{64}$/i.test(secret)) throw new Error('PROVIDER_ENCRYPTION_KEY must be a 32-byte hexadecimal key.')
    return Buffer.from(secret, 'hex')
  }
  const keyFile = resolve(dataDir, 'provider-encryption.key')
  process.umask(0o077)
  mkdirSync(dataDir, { recursive: true, mode: 0o700 })
  try {
    writeFileSync(keyFile, randomBytes(32), { flag: 'wx', mode: 0o600 })
  } catch (error) {
    if (error.code !== 'EEXIST') throw error
  }
  const key = readFileSync(keyFile)
  if (key.length !== 32) throw new Error('Invalid provider encryption key')
  return key
}

const day = 86400_000
const encryptionKey = providerEncryptionKey()
const db = openDatabase({ dataDir, connectionString: databaseUrl, vercel })
const hasAdmin = async (connection = db) => Boolean(await connection.get("SELECT 1 FROM users WHERE role = 'admin'"))
const registrationOpen = async (connection = db) =>
  (await connection.get("SELECT value FROM workspace_settings WHERE name = 'invite_registration'"))?.value !== 0
const token = (prefix, bytes = 24) => prefix + randomBytes(bytes).toString('base64url')
const digest = value => createHash('sha256').update(value).digest('hex')
const derive = promisify(scrypt)
const limitBuckets = new Map()
const bootstrapToken = process.env.ADMIN_SETUP_TOKEN || (databaseUrl ? null : token('setup_', 24))
if (bootstrapToken && bootstrapToken.length < 16) throw new Error('ADMIN_SETUP_TOKEN must contain at least 16 characters')

function encrypt(value) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', encryptionKey, iv)
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64')
}

function decrypt(value) {
  const encoded = Buffer.from(value, 'base64')
  const cipher = createDecipheriv('aes-256-gcm', encryptionKey, encoded.subarray(0, 12))
  cipher.setAuthTag(encoded.subarray(12, 28))
  return Buffer.concat([cipher.update(encoded.subarray(28)), cipher.final()]).toString('utf8')
}

let nextRateLimitCleanup = 0
async function limit(key, max, window = 60_000) {
  const now = Date.now()
  if (databaseUrl) {
    if (nextRateLimitCleanup <= now) {
      nextRateLimitCleanup = now + 600_000
      await db.run('DELETE FROM rate_limits WHERE expires <= ?', now)
    }
    const bucket = await db.get(`INSERT INTO rate_limits (bucket_key, hits, expires) VALUES (?, 1, ?)
      ON CONFLICT (bucket_key) DO UPDATE SET
        hits = CASE WHEN rate_limits.expires <= ? THEN 1 ELSE LEAST(rate_limits.hits + 1, ?) END,
        expires = CASE WHEN rate_limits.expires <= ? THEN excluded.expires ELSE rate_limits.expires END
      RETURNING hits`, key, now + window, now, max + 1, now)
    if (bucket.hits > max) throw new HttpError(429, 'Too many requests. Try again shortly.')
    return
  }
  if (limitBuckets.size > 2000) {
    for (const [id, entry] of limitBuckets) if (entry.expires <= now) limitBuckets.delete(id)
  }
  let bucket = limitBuckets.get(key)
  if (!bucket || bucket.expires <= now) {
    bucket = { count: 0, expires: now + window }
    limitBuckets.set(key, bucket)
  }
  if (++bucket.count > max) throw new HttpError(429, 'Too many requests. Try again shortly.')
}

function json(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(data))
}

async function readBytes(stream, maximum, status = 413) {
  const chunks = []
  let size = 0
  // Keep the incoming HTTP connection writable when rejecting an oversized request.
  const iterator = stream.iterator ? stream.iterator({ destroyOnReturn: false }) : stream
  for await (const chunk of iterator) {
    size += chunk.length
    if (size > maximum) {
      if (stream.resume) stream.resume()
      else void stream.cancel().catch(() => {})
      throw new HttpError(status, status === 413 ? 'Request body is too large.' : 'The upstream response is too large.')
    }
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

async function parseJson(stream, maximum, status = 413) {
  const bytes = await readBytes(stream, maximum, status)
  let body
  try { body = JSON.parse(bytes.toString('utf8')) } catch {
    throw new HttpError(status === 413 ? 400 : 502, status === 413 ? 'Expected a JSON object.' : 'Provider returned invalid JSON.')
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new HttpError(status === 413 ? 400 : 502, 'Expected a JSON object.')
  }
  return body
}

function inputText(value, label, max, required = true) {
  const cleaned = typeof value === 'string' ? value.trim() : ''
  if ((required && !cleaned) || cleaned.length > max || cleaned.includes('\0')) {
    throw new HttpError(400, `${label} must contain ${required ? '1 to ' : 'at most '}${max} characters.`)
  }
  return cleaned
}

function credentials(body, creating) {
  const username = inputText(body.username, 'Username', 32)
  const password = body.password
  if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(username)) throw new HttpError(400, 'Use 3–32 letters, numbers, dots, dashes or underscores for your username.')
  if (typeof password !== 'string' || password.length > 200 || password.length < (creating ? 8 : 1)) {
    throw new HttpError(400, 'Use a password between 8 and 200 characters.')
  }
  return { username, password }
}

async function passwordHash(password, salt = randomBytes(16).toString('hex')) {
  return salt + ':' + (await derive(password, salt, 64)).toString('hex')
}

function same(first, second) {
  return timingSafeEqual(Buffer.from(digest(first), 'hex'), Buffer.from(digest(second), 'hex'))
}

async function member(req) {
  const session = req.headers.cookie?.match(/(?:^|;\s*)allat_session=([\w-]+)/)?.[1]
  if (!session) return null
  return await db.get(`SELECT users.id, username, role FROM users JOIN sessions ON users.id = user_id
    WHERE hash = ? AND expires > ?`, digest(session), Date.now()) || null
}

function sessionCookie(value, maxAge) {
  return `allat_session=${value}; Max-Age=${maxAge}; Path=/; HttpOnly; SameSite=Lax${publicOrigin?.startsWith('https:') ? '; Secure' : ''}`
}

async function signIn(res, user) {
  const session = token('ses_')
  await db.run('DELETE FROM sessions WHERE expires <= ?', Date.now())
  await db.run('INSERT INTO sessions VALUES (?, ?, ?)', digest(session), user.id, Date.now() + 7 * day)
  res.setHeader('Set-Cookie', sessionCookie(session, 7 * 86400))
  return json(res, 200, { user: { id: user.id, username: user.username, role: user.role } })
}

function localRunner(url) {
  return !vercel && process.env.ALLOW_LOCAL_UPSTREAMS === '1' &&
    ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) && url.protocol === 'http:'
}

function providerUrl(value) {
  let url
  try { url = new URL(inputText(value, 'Base URL', 512)) } catch { throw new HttpError(400, 'Enter a valid API base URL.') }
  if ((!localRunner(url) && url.protocol !== 'https:') || url.username || url.password || url.search || url.hash) {
    throw new HttpError(400, 'Use an HTTPS base URL with no credentials, query string or fragment.')
  }
  return url.href.replace(/\/+$/, '')
}

function providerKeys(secret) {
  return secret.startsWith('pool:') ? JSON.parse(decrypt(secret.slice(5))) : [decrypt(secret)].filter(Boolean)
}

function encryptProviderKeys(value, current = []) {
  const added = typeof value === 'string' ? value.split(/\r?\n/).map(key => key.trim()).filter(Boolean) : []
  const keys = [...new Set([...current, ...added])]
  if (keys.length > 10 || keys.some(key => !/^[!-~]{1,4096}$/.test(key))) {
    throw new HttpError(400, 'Use up to 10 API keys, one per line, with no spaces.')
  }
  return 'pool:' + encrypt(JSON.stringify(keys))
}

async function providerFetch(provider, path, options) {
  const keys = providerKeys(provider.secret)
  const start = keys.length > 1 ? randomInt(keys.length) : 0
  for (let offset = 0; offset < Math.max(1, keys.length); offset++) {
    const key = keys[(start + offset) % keys.length]
    const response = await fetch(provider.url + path, {
      ...options, redirect: 'error',
      headers: { ...options.headers, ...(key ? { Authorization: 'Bearer ' + key } : {}) }
    })
    if (response.status !== 401 || offset + 1 >= keys.length) return response
    await response.body?.cancel()
  }
}

async function discover(provider) {
  let response
  try {
    response = await providerFetch(provider, '/models', {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(20_000)
    })
  } catch { throw new HttpError(502, 'Could not reach the provider’s model endpoint.') }
  if (!response.ok) {
    await response.body?.cancel()
    throw new HttpError(502, `Provider returned HTTP ${response.status} when listing models.`)
  }
  if (!response.body) throw new HttpError(502, 'Provider returned an empty response.')
  let result
  try {
    result = await parseJson(response.body, 12 * 1024 * 1024, 502)
  } catch (error) {
    if (error instanceof HttpError) throw error
    throw new HttpError(502, 'The provider model list could not be read.')
  }
  if (!Array.isArray(result.data)) throw new HttpError(502, 'Provider must return a data array from GET /models.')
  const models = new Map()
  for (const model of result.data) {
    if (typeof model?.id !== 'string' || !model.id.trim() || model.id.length > 240 || /[\x00-\x1f\x7f]/.test(model.id)) continue
    models.set(model.id, normalizeModel(model, provider.name))
  }
  if (result.data.length && !models.size) throw new HttpError(502, 'Provider returned no valid model IDs.')
  return models
}

async function saveModels(connection, provider, models) {
  const timestamp = Math.max(Date.now(), (provider.synced || 0) + 1)
  const rows = await connection.all('SELECT id, provider_id, upstream_id, public_id FROM models LEFT JOIN model_aliases ON model_id = id')
  const taken = new Set(rows.flatMap(row => [row.id, row.public_id]))
  const existing = new Map(rows.filter(row => row.provider_id === provider.id).map(row => [row.upstream_id, row.id]))
  const alias = provider.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || provider.id
  const values = []
  for (const [upstreamId, metadata] of models) {
    let id = existing.get(upstreamId)
    if (!id) {
      id = upstreamId
      if (taken.has(id)) id = alias + ':' + upstreamId
      if (taken.has(id)) id = provider.id + ':' + upstreamId
      while (taken.has(id)) id = randomUUID() + ':' + upstreamId
    }
    taken.add(id)
    values.push([id, provider.id, upstreamId, JSON.stringify(metadata)])
  }
  await connection.run('UPDATE providers SET synced = ? WHERE id = ?', timestamp, provider.id)
  await connection.run('UPDATE models SET active = 0 WHERE provider_id = ? AND active = 1', provider.id)
  for (let start = 0; start < values.length; start += 200) {
    const batch = values.slice(start, start + 200)
    await connection.run(`INSERT INTO models (id, provider_id, upstream_id, metadata)
      VALUES ${batch.map(() => '(?, ?, ?, ?)').join(', ')}
      ON CONFLICT (provider_id, upstream_id) DO UPDATE SET metadata = excluded.metadata, active = 1`, ...batch.flat())
  }
  return { count: models.size, synced: timestamp }
}

const resolveModelId = 'COALESCE((SELECT model_id FROM model_aliases WHERE public_id = ?), ?)'

async function liveModels({ admin = false, publicCatalog = false, id } = {}) {
  const rows = await db.all(`SELECT models.id, upstream_id, providers.name AS provider, metadata, overrides,
      public_id, tokens_per_second, samples
    FROM models JOIN providers ON provider_id = providers.id
    LEFT JOIN model_aliases ON model_aliases.model_id = models.id
    LEFT JOIN model_speed ON model_speed.model_id = models.id
    WHERE active = 1${id === undefined ? '' : ' AND models.id = ' + resolveModelId}`, ...(id === undefined ? [] : [id, id]))
  return rows.map(row => {
    const upstream = JSON.parse(row.metadata)
    upstream.company = detectModelCompany(row.upstream_id, upstream.name, upstream.company) || (publicCatalog ? 'Other' : upstream.company)
    const overrides = JSON.parse(row.overrides)
    return {
      id: row.public_id || row.id, ...upstream, ...overrides, tps: row.tokens_per_second, tpsSamples: row.samples,
      ...(overrides.access === 'free' ? { inputPrice: 0, outputPrice: 0 } : {}),
      ...(!publicCatalog ? { provider: row.provider } : {}),
      ...(admin ? { key: row.id, alias: row.public_id, providerModelId: row.upstream_id, upstream, overrides } : {})
    }
  }).filter(model => admin || id !== undefined || model.hidden !== true)
    .sort((a, b) => a.company.localeCompare(b.company) || a.name.localeCompare(b.name))
}

const apiKeyFor = req => req.headers.authorization?.match(/^Bearer (allat_[\w-]+)$/i)?.[1]
const inferencePaths = new Set(['/chat/completions', '/responses', '/embeddings', '/completions'])

function background(work) {
  const promise = work.catch(error => console.error(error.code || error.name))
  if (vercel) waitUntil(promise)
}

function recordSpeed(id, tps) {
  return db.run(`INSERT INTO model_speed (model_id, tokens_per_second, samples)
    SELECT id, ?, 1 FROM models WHERE id = ?
    ON CONFLICT (model_id) DO UPDATE SET
      tokens_per_second = model_speed.tokens_per_second * 0.75 + excluded.tokens_per_second * 0.25,
      samples = model_speed.samples + 1`, tps, id)
}

async function probeModel(id, interval) {
  const model = await db.get(`SELECT models.id, upstream_id, url, secret FROM models JOIN providers ON provider_id = providers.id
    WHERE models.id = ? AND active = 1`, id)
  if (!model) return null
  const now = Date.now()
  if (!await db.run(`INSERT INTO model_probes VALUES (?, ?) ON CONFLICT (model_id) DO UPDATE SET attempted = excluded.attempted
    WHERE model_probes.attempted <= ?`, id, now, now - interval)) return null
  try {
    const signal = AbortSignal.timeout(15_000)
    const ping = tokenField => providerFetch(model, '/chat/completions', {
      method: 'POST', signal,
      headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
      body: JSON.stringify({ model: model.upstream_id, stream: true, [tokenField]: 48,
        stream_options: { include_usage: true }, messages: [{ role: 'user', content: 'Count from one to twenty in words, separated by commas.' }] })
    })
    let response = await ping('max_tokens')
    if (response.status === 400) {
      await response.body?.cancel()
      response = await ping('max_completion_tokens')
    }
    if (!response.ok || !response.body || !response.headers.get('content-type')?.includes('text/event-stream')) {
      await response.body?.cancel()
      return null
    }
    const speed = new StreamSpeed()
    await pipeline(Readable.fromWeb(response.body), speed, new Writable({ write(_chunk, _encoding, done) { done() } }))
    if (speed.tokensPerSecond != null) await recordSpeed(id, speed.tokensPerSecond)
    return speed.tokensPerSecond
  } catch {
    return null
  }
}

const autoProbes = process.env.AUTO_SPEED_PROBES === '1'
async function probeCatalog(providerId) {
  if (!autoProbes) return
  const rows = await db.all(`SELECT models.id FROM models LEFT JOIN model_probes ON model_id = models.id
    WHERE active = 1 AND (attempted IS NULL OR attempted <= ?)${providerId ? ' AND provider_id = ?' : ''}
    ORDER BY COALESCE(attempted, 0), models.id LIMIT 5`, Date.now() - day, ...(providerId ? [providerId] : []))
  await Promise.all(rows.map(row => probeModel(row.id, day)))
}

function inferenceHeaders(streaming) {
  return {
    'Content-Type': streaming ? 'text/event-stream; charset=utf-8' : 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Accel-Buffering': 'no'
  }
}

async function relayMetered(upstream, res, model, embeddings, charge) {
  if (!upstream.body) throw new HttpError(502, 'The upstream response contains no token usage.')
  const streaming = upstream.headers.get('content-type')?.includes('text/event-stream')
  if (!streaming) {
    const bytes = await readBytes(upstream.body, 16 * 1024 * 1024, 502)
    let payload
    try { payload = JSON.parse(bytes.toString('utf8')) } catch {
      throw new HttpError(502, 'The upstream returned invalid JSON.')
    }
    await charge(tokenUsage(payload, embeddings))
    if (!res.destroyed) {
      res.writeHead(upstream.status, inferenceHeaders(false))
      res.end(bytes)
    }
    return
  }
  const speed = new StreamSpeed()
  if (!res.destroyed) {
    res.writeHead(upstream.status, inferenceHeaders(true))
    res.flushHeaders()
  }
  const sink = new Writable({
    write(chunk, _encoding, done) {
      if (res.destroyed || res.writableEnded || res.write(chunk)) return done()
      function ready() {
        res.off('drain', ready)
        res.off('close', ready)
        done()
      }
      res.once('drain', ready)
      res.once('close', ready)
    }
  })
  try {
    await pipeline(Readable.fromWeb(upstream.body), speed, sink)
  } catch (error) {
    if (speed.usage) await charge(speed.usage)
    throw error
  }
  await charge(speed.usage)
  if (speed.tokensPerSecond != null) background(recordSpeed(model.id, speed.tokensPerSecond))
  if (!res.destroyed) res.end()
}

async function gateway(req, res, path) {
  const secret = apiKeyFor(req)
  const key = secret && await db.get('SELECT id, user_id, last_used FROM api_keys WHERE hash = ?', digest(secret))
  if (!key) throw new HttpError(401, 'Provide a valid Allat API key as a Bearer token.')
  await limit('api:' + key.user_id, 120)
  const now = Date.now()
  if (!key.last_used || now - key.last_used > 30_000) {
    background(db.run('UPDATE api_keys SET last_used = ? WHERE id = ? AND (last_used IS NULL OR last_used < ?)', now, key.id, now - 30_000))
  }
  if (req.method === 'GET' && path === '/models') {
    const data = (await liveModels()).map(model => ({
      id: model.id, object: 'model', created: 0, owned_by: model.company
    }))
    return json(res, 200, { object: 'list', data })
  }
  if (req.method === 'GET' && path.startsWith('/models/')) {
    let modelId
    try { modelId = decodeURIComponent(path.slice('/models/'.length)) } catch { throw new HttpError(400, 'Invalid model ID.') }
    if (modelId.includes('\0')) throw new HttpError(400, 'Invalid model ID.')
    const [model] = await liveModels({ id: modelId })
    if (!model) throw new HttpError(404, 'Model is not available.')
    return json(res, 200, { id: model.id, object: 'model', created: 0, owned_by: model.company })
  }
  if (req.method !== 'POST' || !inferencePaths.has(path)) throw new HttpError(404, 'API endpoint not found.')
  const body = await parseJson(req, 16 * 1024 * 1024)
  if (typeof body.model !== 'string' || body.model.includes('\0')) throw new HttpError(400, 'Specify a model ID from GET /v1/models.')
  const model = await db.get(`SELECT models.id, upstream_id, url, secret, metadata, overrides FROM models JOIN providers ON provider_id = providers.id
    WHERE models.id = ${resolveModelId} AND active = 1`, body.model, body.model)
  if (!model) throw new HttpError(404, 'Model is not available.')
  if (res.destroyed) return
  const access = JSON.parse(model.overrides)
  const byToken = access.access === 'metered'
  const metadata = byToken ? { ...JSON.parse(model.metadata), ...access, upstream_id: model.upstream_id } : null
  const rates = byToken ? meteredRates(metadata, 503) : null
  const upstreamBody = { ...body, model: model.upstream_id }
  const metered = byToken ? prepareMeteredRequest(upstreamBody, path, metadata, rates) : null
  const abort = new AbortController()
  // A metered stream may only report usage at the end, even after the client disconnects.
  if (!metered) res.once('close', () => abort.abort())
  const reservation = metered?.reserve ?? (access.access === 'paid' ? access.requestPrice : 0)
  const hold = reservation ? await holdFunds(db, key.user_id, reservation) : null
  let upstream
  let captured = false
  try {
    if (res.destroyed) throw new HttpError(499, 'The request was cancelled.')
    upstream = await providerFetch(model, path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
      body: metered?.json ?? JSON.stringify(upstreamBody),
      signal: AbortSignal.any([abort.signal, AbortSignal.timeout(vercel ? 285_000 : 300_000)])
    })
    if (!upstream.ok) {
      const status = upstream.status === 401 || upstream.status === 403 ? 502 : upstream.status
      const message = status === 429 ? 'The upstream provider is rate limited.' : `The upstream provider returned HTTP ${upstream.status}.`
      throw new HttpError(status, message)
    }
    if (abort.signal.aborted) throw new HttpError(499, 'The request was cancelled.')
    if (metered) {
      const relay = relayMetered(upstream, res, model, metered.embeddings, async usage => {
        if (!usage) throw new HttpError(502, 'The upstream response contains no token usage.')
        const label = `Model request: ${body.model} (${usage.input} input / ${usage.output} output tokens)`
        await captureFunds(db, key.user_id, hold, label, tokenCharge(rates, usage))
        captured = true
      })
      if (vercel) waitUntil(relay.catch(() => {}))
      return await relay
    }
    if (hold) {
      await captureFunds(db, key.user_id, hold, 'Model request: ' + body.model)
      captured = true
    }
  } catch (error) {
    if (upstream?.body) await upstream.body.cancel().catch(() => {})
    throw error instanceof HttpError ? error : new HttpError(502, 'The upstream request could not be completed.')
  } finally {
    if (hold && !captured) await db.run('DELETE FROM wallet_holds WHERE id = ?', hold)
  }
  const streaming = upstream.headers.get('content-type')?.includes('text/event-stream')
  res.writeHead(upstream.status, inferenceHeaders(streaming))
  if (!upstream.body) return res.end()
  const stream = Readable.fromWeb(upstream.body)
  if (!streaming) return pipeline(stream, res)
  res.flushHeaders()
  const speed = new StreamSpeed()
  const relay = pipeline(stream, speed, res)
  background(relay.then(() => {
    if (speed.tokensPerSecond != null) return recordSpeed(model.id, speed.tokensPerSecond)
  }, () => {}))
  await relay
}

const tokenUnits = { k: 1e3, m: 1e6, b: 1e9, t: 1e12 }

function parseOverrides(body) {
  const overrides = {}
  for (const [index, field] of fields.entries()) {
    const value = body[field]
    if (value == null || (typeof value === 'string' && !value.trim())) continue
    const tokens = index >= 2
    let number = value
    if (typeof value === 'string') {
      const match = value.trim().match(/^((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?|\.\d+)\s*([kmbt])?$/i)
      const unit = match?.[2]?.toLowerCase()
      number = match && (!unit || tokens) ? Number(match[1].replaceAll(',', '')) * (unit ? tokenUnits[unit] : 1) : NaN
    }
    if (typeof number !== 'number' || !Number.isFinite(number) || number < 0 || (tokens && (!Number.isSafeInteger(number) || number < 1))) {
      throw new HttpError(400, tokens ? 'Enter a positive whole token count, such as 128K or 1M.' : 'Enter a nonnegative numeric price per million tokens.')
    }
    overrides[field] = number
  }
  if (Object.hasOwn(body, 'access') && body.access !== '') {
    if (!['unpriced', 'free', 'paid', 'metered'].includes(body.access)) throw new HttpError(400, 'Choose a model access option.')
    overrides.access = body.access
    const price = body.access === 'paid' ? creditUnits(body.requestPrice) : null
    if (body.access === 'paid' && (!price || price > 1_000_000_000)) {
      throw new HttpError(400, 'Enter a price from 0.000001 to 1000 credits per request.')
    }
    overrides.requestPrice = price
  }
  return overrides
}

async function updateModel(id, body) {
  const overrides = parseOverrides(body)
  const name = inputText(body.name, 'Display name', 160, false)
  if (name) overrides.name = name
  let publicId
  if (Object.hasOwn(body, 'publicId')) {
    publicId = inputText(body.publicId, 'Public model ID', 320, false)
    if (publicId && (!/^[a-zA-Z0-9._~@:+-]+(?:\/[a-zA-Z0-9._~@:+-]+)*$/.test(publicId) ||
      publicId.split('/').some(segment => segment === '.' || segment === '..'))) {
      throw new HttpError(400, 'Use letters, numbers or . _ ~ @ : + - / in the public model ID.')
    }
  }
  await db.transaction('catalog', async connection => {
    const current = await connection.get('SELECT metadata, overrides FROM models WHERE id = ? AND active = 1', id)
    if (!current) throw new HttpError(404, 'Model not found.')
    const saved = JSON.parse(current.overrides)
    if (saved.hidden === true) overrides.hidden = true
    for (const field of [...fields, 'name']) {
      if (!Object.hasOwn(body, field) && Object.hasOwn(saved, field)) overrides[field] = saved[field]
    }
    if (!Object.hasOwn(overrides, 'access')) {
      if (saved.access) {
        overrides.access = saved.access
        overrides.requestPrice = saved.requestPrice
      }
    }
    if (overrides.access === 'metered') meteredRates({ ...JSON.parse(current.metadata), ...overrides })
    if (!await connection.run('UPDATE models SET overrides = ? WHERE id = ? AND active = 1', JSON.stringify(overrides), id)) {
      throw new HttpError(404, 'Model not found.')
    }
    if (publicId === undefined) return
    if (!publicId || publicId === id) {
      await connection.run('DELETE FROM model_aliases WHERE model_id = ?', id)
      return
    }
    if (await connection.get(`SELECT id FROM models WHERE id = ?
      UNION ALL SELECT model_id AS id FROM model_aliases WHERE public_id = ? AND model_id <> ?`, publicId, publicId, id)) {
      throw new HttpError(409, 'That model ID is already in use.')
    }
    await connection.run(`INSERT INTO model_aliases (model_id, public_id) VALUES (?, ?)
      ON CONFLICT (model_id) DO UPDATE SET public_id = excluded.public_id`, id, publicId)
  })
}

async function bulkUpdateModels(body) {
  if (!Array.isArray(body.ids) || !body.ids.length || body.ids.length > 5000 ||
    body.ids.some(id => typeof id !== 'string' || !id || id.length > 320 || id.includes('\0'))) {
    throw new HttpError(400, 'Select between 1 and 5,000 models.')
  }
  const ids = [...new Set(body.ids)]
  const overrides = parseOverrides(body)
  if (!Object.keys(overrides).length) throw new HttpError(400, 'Enter at least one value to update.')
  await db.transaction('catalog', async connection => {
    for (let start = 0; start < ids.length; start += 200) {
      const batch = ids.slice(start, start + 200)
      const inList = batch.map(() => '?').join(', ')
      const models = await connection.all(`SELECT id, metadata, overrides FROM models WHERE active = 1 AND id IN (${inList})`, ...batch)
      if (models.length !== batch.length) throw new HttpError(409, 'A selected model is unavailable. Refresh the catalog and try again.')
      const values = models.map(model => {
        const updated = { ...JSON.parse(model.overrides), ...overrides }
        if (updated.access === 'metered') meteredRates({ ...JSON.parse(model.metadata), ...updated })
        return [model.id, JSON.stringify(updated)]
      })
      await connection.run(`UPDATE models SET overrides = CASE id ${models.map(() => 'WHEN ? THEN CAST(? AS TEXT)').join(' ')}
        END WHERE id IN (${inList})`, ...values.flat(), ...batch)
    }
  })
  return ids.length
}

async function dashboard(req, res, path) {
  const method = req.method
  if (method === 'POST' && path === '/lave-pay/webhook') {
    await laveWebhook(db, req.headers, await readBytes(req, 64 * 1024))
    return json(res, 200, { ok: true })
  }
  if (method === 'GET' && path === '/speed-probes') {
    const configured = process.env.CRON_SECRET
    if (!configured || !same(req.headers.authorization || '', 'Bearer ' + configured)) throw new HttpError(401, 'Invalid scheduler credential.')
    await probeCatalog()
    return json(res, 200, { ok: true })
  }
  if (method === 'GET' && path === '/catalog') return json(res, 200, { models: await liveModels({ publicCatalog: true }) })
  if (method !== 'GET') {
    const expected = publicOrigin || (req.headers.host ? 'http://' + req.headers.host : '')
    if ((req.headers.origin && req.headers.origin !== expected) || req.headers['sec-fetch-site'] === 'cross-site') {
      throw new HttpError(403, 'Cross-site requests are not allowed.')
    }
    if (['POST', 'PATCH'].includes(method) && !/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) {
      throw new HttpError(415, 'Use application/json for this request.')
    }
  }

  const user = await member(req)
  if (method === 'GET' && path === '/session') return json(res, 200, {
    user, setupRequired: !user && !await hasAdmin(), registrationOpen: await registrationOpen()
  })

  if (method === 'POST' && ['/setup', '/register', '/login'].includes(path)) {
    const clientIp = (vercel && req.headers['x-vercel-forwarded-for']) || req.socket.remoteAddress
    await limit('auth:' + digest(String(clientIp)), 20, 5 * 60_000)
    const body = await parseJson(req, 8192)
    const { username, password } = credentials(body, path !== '/login')
    if (path === '/login') {
      const account = await db.get('SELECT * FROM users WHERE lower(username) = lower(?)', username)
      const encoded = await passwordHash(password, account?.password.split(':')[0] || 'allat-login-placeholder')
      if (!account || !same(encoded, account.password)) throw new HttpError(401, 'Username or password is incorrect.')
      return signIn(res, account)
    }
    const code = inputText(body.code, path === '/setup' ? 'Setup code' : 'Invite code', 200)
    const account = { id: randomUUID(), username, role: path === '/setup' ? 'admin' : 'member' }
    const encoded = await passwordHash(password)
    await db.transaction('accounts', async connection => {
      let invite
      if (path === '/setup') {
        if (await hasAdmin(connection)) throw new HttpError(409, 'The administrator account is already set up.')
        if (!bootstrapToken) throw new HttpError(503, 'Set ADMIN_SETUP_TOKEN on the server before claiming the workspace.')
        if (!same(bootstrapToken, code)) throw new HttpError(403, 'Setup code is incorrect.')
      } else {
        if (!await registrationOpen(connection)) throw new HttpError(403, 'Invite registration is currently closed.')
        invite = await connection.get('SELECT id FROM invites WHERE hash = ? AND expires > ? AND redeemed_by IS NULL AND revoked IS NULL', digest(code), Date.now())
        if (!invite) throw new HttpError(403, 'This invite is invalid, expired or already used.')
      }
      if (await connection.get('SELECT 1 FROM users WHERE lower(username) = lower(?)', username)) throw new HttpError(409, 'That username is already in use.')
      await connection.run('INSERT INTO users VALUES (?, ?, ?, ?, ?)', account.id, username, encoded, account.role, Date.now())
      if (invite && !await connection.run(`UPDATE invites SET redeemed_by = ?
        WHERE id = ? AND revoked IS NULL AND redeemed_by IS NULL AND expires > ?`, account.id, invite.id, Date.now())) {
        throw new HttpError(403, 'This invite is invalid, expired or already used.')
      }
    })
    return signIn(res, account)
  }
  if (method === 'POST' && path === '/logout') {
    const session = req.headers.cookie?.match(/(?:^|;\s*)allat_session=([\w-]+)/)?.[1]
    if (session) await db.run('DELETE FROM sessions WHERE hash = ?', digest(session))
    res.setHeader('Set-Cookie', sessionCookie('', 0))
    return json(res, 200, {})
  }
  if (!user) throw new HttpError(401, 'Sign in to access the workspace.')
  if (path === '/wallet' && method === 'GET') return json(res, 200, await walletPage(db, user.id))
  if (path === '/promos/redeem' && method === 'POST') {
    await limit('promo-redeem:' + user.id, 10)
    const code = inputText((await parseJson(req, 8192)).code, 'Promo code', 100)
    const amount = await db.transaction('wallet:' + user.id, async connection => {
      const promo = await connection.get('SELECT id, amount FROM promo_codes WHERE hash = ?', digest(code))
      if (!promo) throw new HttpError(404, 'Promo code not found.')
      if (!await connection.run('INSERT INTO promo_redemptions VALUES (?, ?) ON CONFLICT DO NOTHING', promo.id, user.id)) {
        throw new HttpError(409, 'You already redeemed this promo code.')
      }
      if (!await connection.run('UPDATE promo_codes SET uses = uses + 1 WHERE id = ? AND revoked = 0 AND uses < max_uses', promo.id)) {
        throw new HttpError(409, 'This promo code is no longer available.')
      }
      await addEntry(connection, 'promo:' + promo.id + ':' + user.id, user.id, promo.amount, 'Promo code redeemed')
      return promo.amount
    })
    return json(res, 200, { amount })
  }
  if (path === '/topups' && method === 'POST') {
    await limit('topup:' + user.id, 8)
    const body = await parseJson(req, 8192)
    if (typeof body.amount !== 'string') throw new HttpError(400, 'Enter a top-up amount.')
    return json(res, 201, { topup: await topup(db, user.id, body.id, body.amount, body.method) })
  }
  const checkTopup = path.match(/^\/topups\/([a-f0-9-]{36})\/check$/)
  if (checkTopup && method === 'POST') {
    await limit('topup-status:' + user.id, 25)
    return json(res, 200, { topup: await topup(db, user.id, checkTopup[1]) })
  }
  if (method === 'GET' && path === '/models') return json(res, 200, { models: await liveModels({ admin: user.role === 'admin' }) })

  if (path === '/keys' && method === 'GET') {
    const keys = await db.all('SELECT id, label, hint, created, last_used FROM api_keys WHERE user_id = ? ORDER BY created DESC', user.id)
    return json(res, 200, { keys })
  }
  if (path === '/keys' && method === 'POST') {
    const label = inputText((await parseJson(req, 8192)).label, 'Key name', 80)
    const secret = await db.transaction('keys:' + user.id, async connection => {
      const { total } = await connection.get('SELECT count(*) AS total FROM api_keys WHERE user_id = ?', user.id)
      if (total >= 25) throw new HttpError(409, 'Revoke an existing key before creating another.')
      const generated = token('allat_', 32)
      await connection.run('INSERT INTO api_keys VALUES (?, ?, ?, ?, ?, ?, NULL)', randomUUID(), digest(generated), generated.slice(0, 13), label, user.id, Date.now())
      return generated
    })
    return json(res, 201, { secret })
  }
  const keyId = path.match(/^\/keys\/([\w-]+)$/)?.[1]
  if (keyId && method === 'DELETE') {
    if (!await db.run('DELETE FROM api_keys WHERE id = ? AND user_id = ?', keyId, user.id)) throw new HttpError(404, 'Key not found.')
    return json(res, 200, {})
  }

  if (user.role !== 'admin') throw new HttpError(403, 'Administrator access is required.')

  if (path === '/invites' && method === 'GET') {
    const invites = await db.all(`SELECT invites.id, label, hint, invites.created, expires, revoked, username AS redeemed_by
      FROM invites LEFT JOIN users ON users.id = invites.redeemed_by ORDER BY invites.created DESC`)
    const promos = await db.all('SELECT id, hint, label, amount, uses, max_uses, revoked FROM promo_codes ORDER BY created DESC')
    return json(res, 200, { invites, promos, registrationOpen: await registrationOpen() })
  }
  if (path === '/invite-registration' && method === 'PATCH') {
    const { open } = await parseJson(req, 8192)
    if (typeof open !== 'boolean') throw new HttpError(400, 'Specify whether invite registration is open.')
    await db.transaction('accounts', connection => connection.run(`INSERT INTO workspace_settings VALUES ('invite_registration', ?)
      ON CONFLICT (name) DO UPDATE SET value = excluded.value`, Number(open)))
    return json(res, 200, { registrationOpen: open })
  }
  if (path === '/promos' && method === 'POST') {
    const body = await parseJson(req, 8192)
    const label = inputText(body.label, 'Promo name', 80)
    const amount = creditUnits(body.amount)
    const maxUses = Number(body.maxUses)
    if (!amount || amount > 5_000_000_000) throw new HttpError(400, 'Enter between 0.000001 and 5,000 credits.')
    if (!Number.isInteger(maxUses) || maxUses < 1 || maxUses > 10000) throw new HttpError(400, 'Enter a redemption limit between 1 and 10,000.')
    const secret = token('promo_', 18)
    await db.run('INSERT INTO promo_codes (id, hash, hint, label, amount, max_uses, created) VALUES (?, ?, ?, ?, ?, ?, ?)',
      randomUUID(), digest(secret), secret.slice(0, 12), label, amount, maxUses, Date.now())
    return json(res, 201, { secret })
  }
  const promoId = path.match(/^\/promos\/([\w-]+)$/)?.[1]
  if (promoId && method === 'DELETE') {
    if (!await db.run('UPDATE promo_codes SET revoked = 1 WHERE id = ? AND revoked = 0', promoId)) {
      throw new HttpError(404, 'Active promo code not found.')
    }
    return json(res, 200, {})
  }
  if (path === '/invites' && method === 'POST') {
    const label = inputText((await parseJson(req, 8192)).label, 'Invite name', 80)
    const secret = token('invite_', 16)
    const now = Date.now()
    await db.run('INSERT INTO invites VALUES (?, ?, ?, ?, ?, ?, NULL, NULL)', randomUUID(), digest(secret), secret.slice(0, 13), label, now, now + 7 * day)
    return json(res, 201, { secret })
  }
  const inviteId = path.match(/^\/invites\/([\w-]+)$/)?.[1]
  if (inviteId && method === 'DELETE') {
    if (!await db.run('UPDATE invites SET revoked = ? WHERE id = ? AND redeemed_by IS NULL AND revoked IS NULL', Date.now(), inviteId)) {
      throw new HttpError(404, 'Active invite not found.')
    }
    return json(res, 200, {})
  }

  if (path === '/providers' && method === 'GET') {
    const rows = await db.all(`SELECT providers.id, providers.name, url, synced, secret, count(models.id) AS model_count
      FROM providers LEFT JOIN models ON provider_id = providers.id AND active = 1 GROUP BY providers.id ORDER BY providers.name`)
    const providers = rows.map(({ secret, ...row }) => ({ ...row, key_count: providerKeys(secret).length }))
    return json(res, 200, { providers })
  }
  if (path === '/providers' && method === 'POST') {
    const body = await parseJson(req, 64 * 1024)
    const url = providerUrl(body.url)
    const provider = {
      id: randomUUID(), name: inputText(body.name, 'Provider name', 64),
      url, secret: encryptProviderKeys(body.keys ?? body.key)
    }
    if (!localRunner(new URL(url)) && !providerKeys(provider.secret).length) throw new HttpError(400, 'Enter an upstream API key.')
    const models = await discover(provider)
    const result = await db.transaction('catalog', async connection => {
      if (await connection.get('SELECT 1 FROM providers WHERE lower(name) = lower(?)', provider.name)) throw new HttpError(409, 'A provider with this name already exists.')
      await connection.run('INSERT INTO providers VALUES (?, ?, ?, ?, ?)', provider.id, provider.name, provider.url, provider.secret, 0)
      return saveModels(connection, provider, models)
    })
    if (autoProbes) background(probeCatalog(provider.id))
    return json(res, 201, result)
  }
  const providerMatch = path.match(/^\/providers\/([\w-]+)(\/sync)?$/)
  if (providerMatch) {
    const [, id, sync] = providerMatch
    const provider = await db.get('SELECT * FROM providers WHERE id = ?', id)
    if (!provider) throw new HttpError(404, 'Provider not found.')
    if (method === 'DELETE' && !sync) {
      await db.transaction('catalog', connection => connection.run('DELETE FROM providers WHERE id = ?', id))
      return json(res, 200, {})
    }
    if ((method === 'POST' && sync) || (method === 'PATCH' && !sync)) {
      let updated = provider
      if (method === 'PATCH') {
        const body = await parseJson(req, 64 * 1024)
        updated = { ...provider, url: providerUrl(body.url) }
        const changedOrigin = new URL(updated.url).origin !== new URL(provider.url).origin
        const added = body.keys ?? body.key
        if (changedOrigin || body.keyMode === 'replace' || (typeof added === 'string' && added.trim())) {
          const existing = !changedOrigin && body.keyMode !== 'replace' && body.keys !== undefined ? providerKeys(provider.secret) : []
          updated.secret = encryptProviderKeys(added, existing)
        }
        if (!localRunner(new URL(updated.url)) && !providerKeys(updated.secret).length) {
          throw new HttpError(400, 'Enter an API key when changing the provider host.')
        }
      }
      const models = await discover(updated)
      const result = await db.transaction('catalog', async connection => {
        const current = await connection.get('SELECT * FROM providers WHERE id = ?', id)
        if (!current || current.url !== provider.url || current.secret !== provider.secret || current.synced !== provider.synced) {
          throw new HttpError(409, 'This provider changed while syncing. Refresh and try again.')
        }
        if (method === 'PATCH') await connection.run('UPDATE providers SET url = ?, secret = ? WHERE id = ?', updated.url, updated.secret, id)
        return saveModels(connection, updated, models)
      })
      if (autoProbes) background(probeCatalog(id))
      return json(res, 200, result)
    }
  }

  if (path === '/models' && method === 'PATCH') {
    return json(res, 200, { count: await bulkUpdateModels(await parseJson(req, 2 * 1024 * 1024)) })
  }
  if (path === '/model-visibility' && method === 'PATCH') {
    const body = await parseJson(req, 8192)
    const id = inputText(body.id, 'Model ID', 320)
    if (typeof body.hidden !== 'boolean') throw new HttpError(400, 'Specify whether to hide this model.')
    await db.transaction('catalog', async connection => {
      const model = await connection.get('SELECT overrides FROM models WHERE id = ? AND active = 1', id)
      if (!model) throw new HttpError(404, 'Model not found.')
      const overrides = JSON.parse(model.overrides)
      if (body.hidden) overrides.hidden = true
      else delete overrides.hidden
      await connection.run('UPDATE models SET overrides = ? WHERE id = ?', JSON.stringify(overrides), id)
    })
    return json(res, 200, { hidden: body.hidden })
  }
  if (path === '/probe' && method === 'POST') {
    await limit('probe:' + user.id, 8)
    const id = inputText((await parseJson(req, 8192)).id, 'Model ID', 320)
    return json(res, 200, { tps: await probeModel(id, 60_000) })
  }
  if (path.startsWith('/models/') && method === 'PATCH') {
    let id
    try { id = decodeURIComponent(path.slice('/models/'.length)) } catch { throw new HttpError(400, 'Invalid model ID.') }
    if (id.includes('\0')) throw new HttpError(400, 'Invalid model ID.')
    await updateModel(id, await parseJson(req, 8192))
    return json(res, 200, {})
  }
  throw new HttpError(404, 'Endpoint not found.')
}

const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' }

export async function serve(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'same-origin')
  res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; frame-ancestors 'none'; form-action 'self'; base-uri 'none'")
  try {
    let path
    try { path = new URL(req.url, 'http://localhost').pathname } catch { throw new HttpError(400, 'Invalid request URL.') }
    if (path.startsWith('/api/')) return await dashboard(req, res, path.slice(4))
    if (path === '/v1' || path.startsWith('/v1/')) return await gateway(req, res, path.slice(3))
    if (!['GET', 'HEAD'].includes(req.method)) throw new HttpError(405, 'Method not allowed.')
    const file = resolve(publicDir, '.' + (path === '/' ? '/index.html' : path))
    const type = mime[extname(file)]
    if (!file.startsWith(publicDir + sep) || !type) throw new HttpError(404, 'Page not found.')
    const stat = statSync(file, { throwIfNoEntry: false })
    if (!stat?.isFile()) throw new HttpError(404, 'Page not found.')
    res.writeHead(200, {
      'Content-Type': type + (type === 'font/woff2' ? '' : '; charset=utf-8'),
      'Content-Length': stat.size,
      'Cache-Control': 'no-cache'
    })
    if (req.method === 'HEAD') return res.end()
    await pipeline(createReadStream(file), res)
  } catch (error) {
    if (res.destroyed) return
    if (res.headersSent) return res.destroy()
    const status = error instanceof HttpError ? error.status : 500
    if (status === 500) console.error(error.message)
    const message = status === 500
      ? (databaseUrl && error.code === '42P01' ? 'Database schema is missing. Run schema.sql in your database.' : 'Something went wrong on the server.')
      : error.message
    return json(res, status, { error: { message, type: status >= 500 ? 'server_error' : 'invalid_request_error' } })
  }
}

if (import.meta.main) {
  const setupRequired = !await hasAdmin()
  createServer(serve).listen(port, host, () => {
    console.log(`Allat API listening on ${publicOrigin || 'http://localhost:' + port}`)
    if (setupRequired && bootstrapToken) {
      console.log(process.env.ADMIN_SETUP_TOKEN ? 'Set up the first administrator with ADMIN_SETUP_TOKEN.' : 'First administrator setup code: ' + bootstrapToken)
    } else if (setupRequired) {
      console.log('Set ADMIN_SETUP_TOKEN to enable first-time administrator setup.')
    }
  })
}
