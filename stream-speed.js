import { Transform } from 'node:stream'
import { StringDecoder } from 'node:string_decoder'
import { tokenUsage } from './token-billing.js'

function hasToken(event) {
  if (/^response\.(?:output_text|refusal|reasoning_text|reasoning_summary_text|function_call_arguments|custom_tool_call_input)\.delta$/.test(event.type)) {
    return typeof event.delta === 'string' && event.delta.length > 0
  }
  return Array.isArray(event.choices) && event.choices.some(choice => {
    const delta = choice?.delta
    return Boolean(choice?.text || delta?.content || delta?.reasoning || delta?.reasoning_content ||
      delta?.refusal || delta?.function_call?.arguments || delta?.tool_calls?.some?.(call => call?.function?.arguments))
  })
}

export class StreamSpeed extends Transform {
  #decoder = new StringDecoder('utf8')
  #pending = ''
  #data = ''
  #skipping = false
  #first = null
  #sample = null
  #usage = null

  get tokensPerSecond() { return this.#sample }
  get firstOutputAt() { return this.#first }
  get usage() { return this.#usage }

  _transform(chunk, _encoding, done) {
    try {
      this.#readLines(this.#decoder.write(chunk))
    } catch {
      // Telemetry must never interfere with relaying a provider response.
      this.#skipping = true
      this.#sample = null
    }
    done(null, chunk)
  }

  _flush(done) {
    if (!this.#skipping) {
      try {
        this.#readLines(this.#decoder.end() + '\n\n')
      } catch {
        this.#sample = null
      }
    }
    done()
  }

  #readLines(text) {
    if (this.#skipping) return
    const lines = (this.#pending + text).split('\n')
    this.#pending = lines.pop()
    for (const line of lines) {
      if (line.startsWith('data:')) {
        this.#data += line.slice(5).trimStart() + '\n'
      } else if (!line.trim()) {
        this.#event(this.#data)
        this.#data = ''
      }
      if (this.#data.length > 262144) throw new Error('Large SSE event')
    }
    if (this.#pending.length > 262144) throw new Error('Large SSE line')
  }

  #event(data) {
    if (!data || data.trim() === '[DONE]') return
    let event
    try { event = JSON.parse(data) } catch { return }
    if (!event || typeof event !== 'object') return
    this.#usage = tokenUsage(event) || this.#usage
    if (this.#first === null && hasToken(event)) this.#first = performance.now()
    const usage = event.response?.usage ?? event.usage
    const output = usage?.output_tokens ?? usage?.completion_tokens
    if (this.#first === null || !Number.isSafeInteger(output) || output < 2) return
    const elapsed = performance.now() - this.#first
    // Ignore streams delivered in a single burst, where token timing cannot be estimated.
    if (elapsed >= 30) this.#sample = ((output - 1) * 1000) / elapsed
  }
}
