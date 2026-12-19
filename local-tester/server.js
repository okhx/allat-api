import express from 'express'
import { fileURLToPath } from 'node:url'
import { Readable, Writable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { StreamSpeed } from '../stream-speed.js'

const app = express()
const port = Number(process.env.TESTER_PORT || 3031)
const origin = 'http://127.0.0.1:' + port
const allowedHosts = new Set(['127.0.0.1:' + port, 'localhost:' + port])
const actions = {
  models: ['/models'],
  ping: ['/chat/completions', model => ({ model, messages: [{ role: 'user', content: 'Count from one to ten in words.' }],
    max_completion_tokens: 64, stream: true, stream_options: { include_usage: true } })],
  chat: ['/chat/completions', model => ({ model, messages: [{ role: 'user', content: 'Reply with OK.' }], max_completion_tokens: 32 })],
  responses: ['/responses', model => ({ model, input: 'Reply with OK.', max_output_tokens: 32 })],
  embeddings: ['/embeddings', model => ({ model, input: 'API connection test' })]
}

app.disable('x-powered-by')
app.use((req, res, next) => {
  res.set({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY' })
  if (!allowedHosts.has(req.get('host'))) return res.sendStatus(403)
  next()
})
app.get('/', (_req, res) => res.sendFile(fileURLToPath(new URL('./index.html', import.meta.url))))
app.post('/test', express.json({ limit: '16kb' }), async (req, res) => {
  if (req.get('origin') !== 'http://' + req.get('host')) return res.status(403).json({ error: 'Open the tester locally.' })
  const { url, key, action, model } = req.body || {}
  const selected = Object.hasOwn(actions, action) && actions[action]
  if (!selected || typeof key !== 'string' || !/^[!-~]{1,4096}$/.test(key) ||
    (selected[1] && (typeof model !== 'string' || !model.trim() || model.length > 512))) {
    return res.status(400).json({ error: 'Enter an API key and select a model for inference.' })
  }

  let base
  try {
    base = new URL(url)
    const local = base.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname)
    if ((!local && base.protocol !== 'https:') || base.username || base.password || base.search || base.hash) throw new Error()
  } catch {
    return res.status(400).json({ error: 'Enter an HTTPS base URL or a loopback HTTP URL. Include the API prefix, such as /v1.' })
  }

  const [path, payload] = selected
  const start = performance.now()
  try {
    const send = body => fetch(base.href.replace(/\/+$/, '') + path, {
      method: body ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(20_000),
      headers: { Authorization: 'Bearer ' + key, Accept: action === 'ping' ? 'text/event-stream' : 'application/json', 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined
    })
    let response = await send(payload?.(model))
    if (['chat', 'ping'].includes(action) && response.status === 400) {
      const first = await response.json().catch(() => null)
      if (/max_completion_tokens/i.test(first?.error?.message || '') && /unsupported|unknown|unrecognized|extra|unexpected|not support/i.test(first.error.message)) {
        const { max_completion_tokens: size, ...body } = payload(model)
        response = await send({ ...body, max_tokens: size })
      } else {
        return res.json({ status: response.status, error: first?.error?.message || 'The provider rejected the request.' })
      }
    }
    if (action === 'ping' && response.ok) {
      if (!response.body || !response.headers.get('content-type')?.includes('text/event-stream')) {
        await response.body?.cancel()
        return res.json({ status: response.status, error: 'This model did not return a streaming chat response.' })
      }
      const speed = new StreamSpeed()
      let size = 0
      const sink = new Writable({ write(chunk, _encoding, done) {
        size += chunk.length
        done(size > 4 * 1024 * 1024 ? new Error('Ping response exceeded 4 MB') : undefined)
      } })
      await pipeline(Readable.fromWeb(response.body), speed, sink)
      if (speed.firstOutputAt == null) return res.json({ status: response.status, error: 'The stream returned no model output.' })
      return res.json({ status: response.status, elapsed: Math.round(performance.now() - start),
        firstOutput: Math.round(speed.firstOutputAt - start), tps: speed.tokensPerSecond })
    }
    const chunks = []
    let length = 0
    for await (const chunk of response.body || []) {
      length += chunk.length
      if (length > 4 * 1024 * 1024) return res.status(502).json({ error: 'Upstream response exceeded 4 MB.' })
      chunks.push(chunk)
    }
    const data = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    const elapsed = Math.round(performance.now() - start)
    if (!response.ok) return res.json({ status: response.status, elapsed, error: data?.error?.message || 'The provider rejected the request.' })
    if (action === 'models') {
      if (!Array.isArray(data?.data)) return res.json({ status: response.status, error: 'The endpoint did not return an OpenAI-compatible model list.' })
      const models = [...new Set(data.data.map(item => item?.id).filter(id => typeof id === 'string' && id.trim()))].sort()
      return res.json({ status: response.status, elapsed, models })
    }
    const valid = action === 'chat' ? Array.isArray(data?.choices) && data.choices.length :
      action === 'embeddings' ? Array.isArray(data?.data?.[0]?.embedding) : Array.isArray(data?.output)
    if (!valid) return res.json({ status: response.status, elapsed, error: 'The provider did not return the expected inference response.' })
    res.json({ status: response.status, elapsed, data })
  } catch {
    res.status(502).json({ error: 'The upstream could not be reached or returned an unreadable response.' })
  }
})
app.listen(port, '127.0.0.1', () => console.log('Model tester running at ' + origin))
