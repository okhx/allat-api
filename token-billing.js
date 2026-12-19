import { HttpError } from './http-error.js'

const rateScale = 1_000_000_000_000n
const counters = value => Number.isSafeInteger(value) && value >= 0

export function meteredRates(model, status = 400) {
  const amounts = [model.inputPrice, model.outputPrice]
  if (amounts.some(rate => typeof rate !== 'number' || !Number.isFinite(rate) || rate < 0 || rate > 1_000_000)) {
    throw new HttpError(status, 'Set both input and output prices per million tokens before enabling token billing. Use 0 for a free direction.')
  }
  const [input, output] = amounts.map(rate => BigInt(rate.toFixed(12).replace('.', '')))
  if (!input && !output) throw new HttpError(status, 'Set a positive price per million tokens for at least one direction, or mark the model Free.')
  return { input, output }
}

export function tokenUsage(value, embeddings = false) {
  const usage = value?.response?.usage ?? value?.usage
  const input = usage?.input_tokens ?? usage?.prompt_tokens ?? (embeddings ? usage?.total_tokens : undefined)
  const output = embeddings ? 0 : usage?.output_tokens ?? usage?.completion_tokens
  return counters(input) && counters(output) ? { input, output } : null
}

export function tokenCharge(rates, usage, status = 502) {
  const numerator = BigInt(usage.input) * rates.input + BigInt(usage.output) * rates.output
  // Rates have 12 decimal places. Dividing by the rate scale yields microcredits
  // because each rate already applies to one million tokens.
  const charge = Number((numerator + rateScale - 1n) / rateScale)
  if (!Number.isSafeInteger(charge)) throw new HttpError(status, 'The token cost is outside the supported range.')
  return charge
}

export function prepareMeteredRequest(body, path, model, rates) {
  const request = { ...body }
  const embeddings = path === '/embeddings'
  let output = 0
  if (!embeddings) {
    const fields = path === '/responses' ? ['max_output_tokens'] :
      path === '/completions' ? ['max_tokens'] : ['max_completion_tokens', 'max_tokens']
    const supplied = fields.filter(field => body[field] != null)
    const cap = supplied.length ? Math.max(...supplied.map(field => {
      if (!Number.isSafeInteger(body[field]) || body[field] < 1) throw new HttpError(400, 'Set a positive output token limit.')
      return body[field]
    })) : Math.min(model.maxOutput || 1024, 1024)
    if (!supplied.length) {
      const modernChat = /(?:^|\/)(?:gpt-(?:[5-9]|oss)|o[134](?:-|$))/i.test(model.upstream_id)
      const field = path === '/chat/completions' && !modernChat ? 'max_tokens' : fields[0]
      request[field] = cap
    }
    const choices = Math.max(body.n ?? 1, body.best_of ?? 1)
    const prompts = path === '/completions' && Array.isArray(body.prompt) && typeof body.prompt[0] !== 'number'
      ? Math.max(1, body.prompt.length) : 1
    output = cap * choices * prompts
    if (!Number.isSafeInteger(output) || output < 1) throw new HttpError(400, 'The requested output limit is invalid.')
    if (body.stream === true && path !== '/responses') {
      request.stream_options = { ...body.stream_options, include_usage: true }
    }
  }
  const json = JSON.stringify(request)
  const maxInput = model.maxInput || model.context
  const expanded = body.previous_response_id || body.conversation || body.prompt?.id ||
    /"(?:input_image|image_url|input_audio|input_file|file_id)"\s*[:,]/.test(json)
  const estimated = expanded ? maxInput || 128_000 : Buffer.byteLength(json) + 256
  const input = maxInput ? Math.min(maxInput, estimated) : estimated
  return { json, reserve: Math.max(1, tokenCharge(rates, { input, output }, 400)), embeddings }
}
