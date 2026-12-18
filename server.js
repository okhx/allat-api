import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { createReadStream, mkdirSync, readFileSync, writeFileSync, statSync } from 'node:fs'
import { resolve, extname, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { fields, normalizeModel } from './catalog.js'

const root = fileURLToPath(new URL('.', import.meta.url))
const publicDir = resolve(root, 'public')
const dataDir = resolve(process.env.DATA_DIR || resolve(root, 'data'))
const port = Number(process.env.PORT || 3000)
const host = process.env.HOST || '0.0.0.0'
const publicOrigin = process.env.PUBLIC_URL ? new URL(process.env.PUBLIC_URL).origin : null
const day = 86400_000
const keyFile = resolve(dataDir, 'provider-encryption.key')
process.umask(0o077)
mkdirSync(dataDir, { recursive: true, mode: 0o700 })
try {
  writeFileSync(keyFile, randomBytes(32), { flag: 'wx', mode: 0o600 })
} catch (error) {
  if (error.code !== 'EEXIST') throw error
}
const encryptionKey = readFileSync(keyFile)
if (encryptionKey.length !== 32) throw new Error('Invalid provider encryption key')
const db = new DatabaseSync(resolve(dataDir, 'allat.sqlite'))
db.exec(`
  PRAGMA foreign_keys = ON;
  PRAGMA journal_mode = WAL;
  PRAGMA busy_timeout = 5000;
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password TEXT NOT NULL, role TEXT NOT NULL, created INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sessions (
    hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), expires INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS invites (
    id TEXT PRIMARY KEY, hash TEXT NOT NULL UNIQUE, hint TEXT NOT NULL, label TEXT NOT NULL,
    created INTEGER NOT NULL, expires INTEGER NOT NULL, redeemed_by TEXT REFERENCES users(id), revoked INTEGER
  );
  CREATE TABLE IF NOT EXISTS api_keys (
    id TEXT PRIMARY KEY, hash TEXT NOT NULL UNIQUE, hint TEXT NOT NULL, label TEXT NOT NULL,
    user_id TEXT NOT NULL REFERENCES users(id), created INTEGER NOT NULL, last_used INTEGER
  );
  CREATE TABLE IF NOT EXISTS providers (
    id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, url TEXT NOT NULL,
    secret TEXT NOT NULL, synced INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS models (
    id TEXT PRIMARY KEY, provider_id TEXT NOT NULL REFERENCES providers(id) ON DELETE CASCADE,
    upstream_id TEXT NOT NULL, metadata TEXT NOT NULL, overrides TEXT NOT NULL DEFAULT '{}',
    active INTEGER NOT NULL DEFAULT 1,
    UNIQUE (provider_id, upstream_id)
  );
`)
const query = sql => db.prepare(sql)
const hasAdmin = () => Boolean(query("SELECT 1 FROM users WHERE role = 'admin'").get())
const token = (prefix, bytes = 24) => prefix + randomBytes(bytes).toString('base64url')
const digest = value => createHash('sha256').update(value).digest('hex')
const derive = promisify(scrypt)
const limitBuckets = new Map()
let bootstrapToken = hasAdmin() ? null : process.env.ADMIN_SETUP_TOKEN || token('setup_', 24)
if (bootstrapToken && bootstrapToken.length < 16) throw new Error('ADMIN_SETUP_TOKEN must contain at least 16 characters')

class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

function transaction(work) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = work()
    db.exec('COMMIT')
    return result
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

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

function limit(key, max, window = 60_000) {
  const now = Date.now()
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

async function parseJson(stream, maximum, status = 413) {
  const chunks = []
  let size = 0
  // Keep the incoming HTTP connection writable when rejecting an oversized request.
  const iterator = stream.iterator ? stream.iterator({ destroyOnReturn: false }) : stream
  for await (const chunk of iterator) {
    size += chunk.length
    if (size > maximum) {
      if (stream.resume) stream.resume()
      else void stream.cancel().catch(() => {})
      throw new HttpError(status, status === 413 ? 'Request body is too large.' : 'Provider model list is too large.')
    }
    chunks.push(chunk)
  }
  let body
  try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')) } catch {
    throw new HttpError(status === 413 ? 400 : 502, status === 413 ? 'Expected a JSON object.' : 'Provider returned invalid JSON.')
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new HttpError(status === 413 ? 400 : 502, 'Expected a JSON object.')
  }
  return body
}

function inputText(value, label, max, required = true) {
  const cleaned = typeof value === 'string' ? value.trim() : ''
  if ((required && !cleaned) || cleaned.length > max) {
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

function member(req) {
  const session = req.headers.cookie?.match(/(?:^|;\s*)allat_session=([\w-]+)/)?.[1]
  if (!session) return null
  return query(`SELECT users.id, username, role FROM users JOIN sessions ON users.id = user_id
    WHERE hash = ? AND expires > ?`).get(digest(session), Date.now()) || null
}

function sessionCookie(value, maxAge) {
  return `allat_session=${value}; Max-Age=${maxAge}; Path=/; HttpOnly; SameSite=Lax${publicOrigin?.startsWith('https:') ? '; Secure' : ''}`
}

function signIn(res, user) {
  const session = token('ses_')
  query('DELETE FROM sessions WHERE expires <= ?').run(Date.now())
  query('INSERT INTO sessions VALUES (?, ?, ?)').run(digest(session), user.id, Date.now() + 7 * day)
  res.setHeader('Set-Cookie', sessionCookie(session, 7 * 86400))
  return json(res, 200, { user: { id: user.id, username: user.username, role: user.role } })
}

function providerUrl(value) {
  let url
  try { url = new URL(inputText(value, 'Base URL', 512)) } catch { throw new HttpError(400, 'Enter a valid API base URL.') }
  const loopback = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
  const local = process.env.ALLOW_LOCAL_UPSTREAMS === '1' && loopback && url.protocol === 'http:'
  if ((!local && url.protocol !== 'https:') || url.username || url.password || url.search || url.hash) {
    throw new HttpError(400, 'Use an HTTPS base URL with no credentials, query string or fragment.')
  }
  return url.href.replace(/\/+$/, '')
}

async function discover(provider) {
  let response
  try {
    response = await fetch(provider.url + '/models', {
      headers: { Authorization: 'Bearer ' + decrypt(provider.secret), Accept: 'application/json' },
      signal: AbortSignal.timeout(20_000),
      redirect: 'error'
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

function saveModels(provider, models) {
  const timestamp = Date.now()
  query('UPDATE providers SET synced = ? WHERE id = ?').run(timestamp, provider.id)
  query('UPDATE models SET active = 0 WHERE provider_id = ?').run(provider.id)
  const existing = query('SELECT id FROM models WHERE provider_id = ? AND upstream_id = ?')
  const taken = query('SELECT 1 FROM models WHERE id = ?')
  const insert = query('INSERT INTO models (id, provider_id, upstream_id, metadata) VALUES (?, ?, ?, ?)')
  const update = query('UPDATE models SET metadata = ?, active = 1 WHERE id = ?')
  for (const [upstreamId, metadata] of models) {
    const previous = existing.get(provider.id, upstreamId)
    if (previous) {
      update.run(JSON.stringify(metadata), previous.id)
      continue
    }
    let id = upstreamId
    if (taken.get(id)) {
      id = provider.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + ':' + upstreamId
      if (taken.get(id)) id = provider.id + ':' + upstreamId
      while (taken.get(id)) id = randomUUID() + ':' + upstreamId
    }
    insert.run(id, provider.id, upstreamId, JSON.stringify(metadata))
  }
  return { count: models.size, synced: timestamp }
}

function liveModels(admin = false) {
  return query(`SELECT models.id, providers.name AS provider, metadata, overrides
    FROM models JOIN providers ON provider_id = providers.id WHERE active = 1`).all().map(row => {
    const upstream = JSON.parse(row.metadata)
    const overrides = JSON.parse(row.overrides)
    return { id: row.id, ...upstream, ...overrides, provider: row.provider, ...(admin ? { upstream, overrides } : {}) }
  }).sort((a, b) => a.company.localeCompare(b.company) || a.name.localeCompare(b.name))
}

const apiKeyFor = req => req.headers.authorization?.match(/^Bearer (allat_[\w-]+)$/i)?.[1]
const inferencePaths = new Set(['/chat/completions', '/responses', '/embeddings', '/completions'])

async function gateway(req, res, path) {
  const secret = apiKeyFor(req)
  const key = secret && query('SELECT id, user_id FROM api_keys WHERE hash = ?').get(digest(secret))
  if (!key) throw new HttpError(401, 'Provide a valid Allat API key as a Bearer token.')
  limit('api:' + key.user_id, 120)
  query('UPDATE api_keys SET last_used = ? WHERE id = ?').run(Date.now(), key.id)
  if (req.method === 'GET' && path === '/models') {
    const data = liveModels().map(model => ({
      id: model.id, object: 'model', created: 0, owned_by: model.company
    }))
    return json(res, 200, { object: 'list', data })
  }
  if (req.method === 'GET' && path.startsWith('/models/')) {
    let modelId
    try { modelId = decodeURIComponent(path.slice('/models/'.length)) } catch { throw new HttpError(400, 'Invalid model ID.') }
    const model = liveModels().find(row => row.id === modelId)
    if (!model) throw new HttpError(404, 'Model is not available.')
    return json(res, 200, { id: model.id, object: 'model', created: 0, owned_by: model.company })
  }
  if (req.method !== 'POST' || !inferencePaths.has(path)) throw new HttpError(404, 'API endpoint not found.')
  const body = await parseJson(req, 16 * 1024 * 1024)
  if (typeof body.model !== 'string') throw new HttpError(400, 'Specify a model ID from GET /v1/models.')
  const model = query(`SELECT upstream_id, url, secret FROM models JOIN providers ON provider_id = providers.id
    WHERE models.id = ? AND active = 1`).get(body.model)
  if (!model) throw new HttpError(404, 'Model is not available.')
  const abort = new AbortController()
  res.once('close', () => abort.abort())
  let upstream
  try {
    upstream = await fetch(model.url + path, {
      method: 'POST', redirect: 'error',
      headers: { Authorization: 'Bearer ' + decrypt(model.secret), 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
      body: JSON.stringify({ ...body, model: model.upstream_id }),
      signal: AbortSignal.any([abort.signal, AbortSignal.timeout(300_000)])
    })
  } catch { throw new HttpError(502, 'The upstream provider did not respond.') }
  if (!upstream.ok) {
    await upstream.body?.cancel()
    const status = upstream.status === 401 || upstream.status === 403 ? 502 : upstream.status
    const message = status === 429 ? 'The upstream provider is rate limited.' : `The upstream provider returned HTTP ${upstream.status}.`
    throw new HttpError(status, message)
  }
  const streaming = upstream.headers.get('content-type')?.includes('text/event-stream')
  res.writeHead(upstream.status, {
    'Content-Type': streaming ? 'text/event-stream; charset=utf-8' : 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Accel-Buffering': 'no'
  })
  if (upstream.body) await pipeline(Readable.fromWeb(upstream.body), res)
  else res.end()
}

async function dashboard(req, res, path) {
  const method = req.method
  if (method !== 'GET') {
    const expected = publicOrigin || (req.headers.host ? 'http://' + req.headers.host : '')
    if ((req.headers.origin && req.headers.origin !== expected) || req.headers['sec-fetch-site'] === 'cross-site') {
      throw new HttpError(403, 'Cross-site requests are not allowed.')
    }
    if (['POST', 'PATCH'].includes(method) && !/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) {
      throw new HttpError(415, 'Use application/json for this request.')
    }
  }

  const user = member(req)
  if (method === 'GET' && path === '/session') return json(res, 200, { user, setupRequired: !hasAdmin() })

  if (method === 'POST' && ['/setup', '/register', '/login'].includes(path)) {
    // The direct peer address is used so callers cannot bypass the limit with a spoofed proxy header.
    limit('auth:' + req.socket.remoteAddress, 20, 5 * 60_000)
    const body = await parseJson(req, 8192)
    const { username, password } = credentials(body, path !== '/login')
    if (path === '/login') {
      const account = query('SELECT * FROM users WHERE username = ?').get(username)
      const encoded = await passwordHash(password, account?.password.split(':')[0] || 'allat-login-placeholder')
      if (!account || !same(encoded, account.password)) throw new HttpError(401, 'Username or password is incorrect.')
      return signIn(res, account)
    }
    const code = inputText(body.code, path === '/setup' ? 'Setup code' : 'Invite code', 200)
    const account = { id: randomUUID(), username, role: path === '/setup' ? 'admin' : 'member' }
    const encoded = await passwordHash(password)
    transaction(() => {
      let invite
      if (path === '/setup') {
        if (hasAdmin() || !bootstrapToken) throw new HttpError(409, 'The administrator account is already set up.')
        if (!same(bootstrapToken, code)) throw new HttpError(403, 'Setup code is incorrect.')
      } else {
        invite = query('SELECT id FROM invites WHERE hash = ? AND expires > ? AND redeemed_by IS NULL AND revoked IS NULL').get(digest(code), Date.now())
        if (!invite) throw new HttpError(403, 'This invite is invalid, expired or already used.')
      }
      if (query('SELECT 1 FROM users WHERE username = ?').get(username)) throw new HttpError(409, 'That username is already in use.')
      query('INSERT INTO users VALUES (?, ?, ?, ?, ?)').run(account.id, username, encoded, account.role, Date.now())
      if (invite) query('UPDATE invites SET redeemed_by = ? WHERE id = ?').run(account.id, invite.id)
    })
    if (path === '/setup') bootstrapToken = null
    return signIn(res, account)
  }
  if (method === 'POST' && path === '/logout') {
    const session = req.headers.cookie?.match(/(?:^|;\s*)allat_session=([\w-]+)/)?.[1]
    if (session) query('DELETE FROM sessions WHERE hash = ?').run(digest(session))
    res.setHeader('Set-Cookie', sessionCookie('', 0))
    return json(res, 200, {})
  }
  if (!user) throw new HttpError(401, 'Sign in to access the workspace.')
  if (method === 'GET' && path === '/models') return json(res, 200, { models: liveModels(user.role === 'admin') })

  if (path === '/keys' && method === 'GET') {
    const keys = query('SELECT id, label, hint, created, last_used FROM api_keys WHERE user_id = ? ORDER BY created DESC').all(user.id)
    return json(res, 200, { keys })
  }
  if (path === '/keys' && method === 'POST') {
    const label = inputText((await parseJson(req, 8192)).label, 'Key name', 80)
    if (query('SELECT count(*) AS total FROM api_keys WHERE user_id = ?').get(user.id).total >= 25) {
      throw new HttpError(409, 'Revoke an existing key before creating another.')
    }
    const secret = token('allat_', 32)
    query('INSERT INTO api_keys VALUES (?, ?, ?, ?, ?, ?, NULL)').run(randomUUID(), digest(secret), secret.slice(0, 13), label, user.id, Date.now())
    return json(res, 201, { secret })
  }
  const keyId = path.match(/^\/keys\/([\w-]+)$/)?.[1]
  if (keyId && method === 'DELETE') {
    if (!query('DELETE FROM api_keys WHERE id = ? AND user_id = ?').run(keyId, user.id).changes) throw new HttpError(404, 'Key not found.')
    return json(res, 200, {})
  }

  if (user.role !== 'admin') throw new HttpError(403, 'Administrator access is required.')

  if (path === '/invites' && method === 'GET') {
    const invites = query(`SELECT invites.id, label, hint, created, expires, revoked, username AS redeemed_by
      FROM invites LEFT JOIN users ON users.id = invites.redeemed_by ORDER BY created DESC`).all()
    return json(res, 200, { invites })
  }
  if (path === '/invites' && method === 'POST') {
    const label = inputText((await parseJson(req, 8192)).label, 'Invite name', 80)
    const secret = token('invite_', 16)
    const now = Date.now()
    query('INSERT INTO invites VALUES (?, ?, ?, ?, ?, ?, NULL, NULL)').run(randomUUID(), digest(secret), secret.slice(0, 13), label, now, now + 7 * day)
    return json(res, 201, { secret })
  }
  const inviteId = path.match(/^\/invites\/([\w-]+)$/)?.[1]
  if (inviteId && method === 'DELETE') {
    if (!query('UPDATE invites SET revoked = ? WHERE id = ? AND redeemed_by IS NULL AND revoked IS NULL').run(Date.now(), inviteId).changes) {
      throw new HttpError(404, 'Active invite not found.')
    }
    return json(res, 200, {})
  }

  if (path === '/providers' && method === 'GET') {
    const providers = query(`SELECT providers.id, providers.name, url, synced, count(models.id) AS model_count
      FROM providers LEFT JOIN models ON provider_id = providers.id AND active = 1 GROUP BY providers.id ORDER BY providers.name`).all()
    return json(res, 200, { providers })
  }
  if (path === '/providers' && method === 'POST') {
    const body = await parseJson(req, 8192)
    const provider = {
      id: randomUUID(), name: inputText(body.name, 'Provider name', 64),
      url: providerUrl(body.url), secret: encrypt(inputText(body.key, 'API key', 4096))
    }
    const models = await discover(provider)
    const result = transaction(() => {
      if (query('SELECT 1 FROM providers WHERE name = ?').get(provider.name)) throw new HttpError(409, 'A provider with this name already exists.')
      query('INSERT INTO providers VALUES (?, ?, ?, ?, ?)').run(provider.id, provider.name, provider.url, provider.secret, 0)
      return saveModels(provider, models)
    })
    return json(res, 201, result)
  }
  const providerMatch = path.match(/^\/providers\/([\w-]+)(\/sync)?$/)
  if (providerMatch) {
    const [, id, sync] = providerMatch
    const provider = query('SELECT * FROM providers WHERE id = ?').get(id)
    if (!provider) throw new HttpError(404, 'Provider not found.')
    if (method === 'DELETE' && !sync) {
      query('DELETE FROM providers WHERE id = ?').run(id)
      return json(res, 200, {})
    }
    if ((method === 'POST' && sync) || (method === 'PATCH' && !sync)) {
      let updated = provider
      if (method === 'PATCH') {
        const body = await parseJson(req, 8192)
        updated = { ...provider, url: providerUrl(body.url) }
        const key = inputText(body.key, 'API key', 4096, false)
        if (!key && new URL(updated.url).origin !== new URL(provider.url).origin) {
          throw new HttpError(400, 'Enter an API key when changing the provider host.')
        }
        if (key) updated.secret = encrypt(key)
      }
      const models = await discover(updated)
      const result = transaction(() => {
        const current = query('SELECT * FROM providers WHERE id = ?').get(id)
        if (!current || current.url !== provider.url || current.secret !== provider.secret || current.synced !== provider.synced) {
          throw new HttpError(409, 'This provider changed while syncing. Refresh and try again.')
        }
        if (method === 'PATCH') query('UPDATE providers SET url = ?, secret = ? WHERE id = ?').run(updated.url, updated.secret, id)
        return saveModels(updated, models)
      })
      return json(res, 200, result)
    }
  }

  if (path.startsWith('/models/') && method === 'PATCH') {
    let id
    try { id = decodeURIComponent(path.slice('/models/'.length)) } catch { throw new HttpError(400, 'Invalid model ID.') }
    const body = await parseJson(req, 8192)
    const overrides = {}
    for (const [index, field] of fields.entries()) {
      if (body[field] === null || body[field] === undefined) continue
      const value = body[field]
      if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || (index >= 2 && (!Number.isSafeInteger(value) || !value))) {
        throw new HttpError(400, 'Use nonnegative prices and positive whole token limits.')
      }
      overrides[field] = value
    }
    if (!query('UPDATE models SET overrides = ? WHERE id = ? AND active = 1').run(JSON.stringify(overrides), id).changes) {
      throw new HttpError(404, 'Model not found.')
    }
    return json(res, 200, {})
  }
  throw new HttpError(404, 'Endpoint not found.')
}

const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' }

async function serve(req, res) {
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
    const message = status === 500 ? 'Something went wrong on the server.' : error.message
    return json(res, status, { error: { message, type: status >= 500 ? 'server_error' : 'invalid_request_error' } })
  }
}

createServer(serve).listen(port, host, () => {
  console.log(`Allat API listening on ${publicOrigin || 'http://localhost:' + port}`)
  if (bootstrapToken) console.log(process.env.ADMIN_SETUP_TOKEN ? 'Set up the first administrator with ADMIN_SETUP_TOKEN.' : 'First administrator setup code: ' + bootstrapToken)
})
