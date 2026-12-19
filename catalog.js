const brands = [
  ['OpenAI', /^(openai|chatgpt|gpt|o[134](?:-|$)|text-embedding|dall-e|whisper|sora|omni-moderation)/i],
  ['Anthropic', /^(anthropic|claude)/i],
  ['DeepSeek', /^deepseek/i],
  ['Google', /^(google|gemini|gemma)/i],
  ['Meta', /^(meta(?:-llama)?|llama)/i],
  ['Mistral', /^(mistral|mixtral|codestral|devstral|pixtral)/i],
  ['Qwen', /^(qwen|qwq|qvq|alibaba|tongyi)/i],
  ['Z.ai', /^(?:(?:z[. _-]?ai|zhipu(?:[. _-]?ai)?)(?=$|[/:. _-])|(?:chat)?glm(?=$|[\d/:. _-]))/i],
  ['xAI', /^(x[-_]?ai|grok)/i],
  ['Cohere', /^(cohere|command[-_])/i],
  ['Perplexity', /^(perplexity|sonar)/i],
  ['Microsoft', /^(microsoft|phi[-_])/i],
  ['Amazon', /^(amazon|nova[-_])/i],
  ['NVIDIA', /^(nvidia|nemotron)/i]
]

export const fields = ['inputPrice', 'outputPrice', 'context', 'maxInput', 'maxOutput']

function metric(values, integer = false) {
  for (const value of values) {
    if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) continue
    const number = Number(value)
    if (Number.isFinite(number) && number >= 0 && (!integer || (number > 0 && Number.isSafeInteger(number)))) return number
  }
  return null
}

const perMillion = value => {
  const cost = metric([value])
  return cost === null || !Number.isFinite(cost * 1e6) ? null : Number((cost * 1e6).toPrecision(12))
}

export function detectModelCompany(id, name, owner) {
  const moonshot = /^(?:kimi|moonshot(?:[ _-]?ai)?)(?=$|[\d\s:/._-])/i
  if ([...id.split('/'), name].some(value => typeof value === 'string' && moonshot.test(value))) return 'Moonshot AI'
  const signals = [id, ...id.split('/').reverse(), name, owner]
  return signals.map(value => brands.find(([, pattern]) => typeof value === 'string' && pattern.test(value))?.[0]).find(Boolean)
}

export function normalizeModel(model, provider) {
  const id = model.id
  const name = typeof model.name === 'string' ? model.name.trim().slice(0, 160) : ''
  const company = detectModelCompany(id, name, model.owned_by) || provider
  const top = model.top_provider || {}
  const pricing = model.pricing || {}
  return {
    name: name.replace(/^[^:]+:\s*/g, '') || id.split('/').at(-1),
    company,
    inputPrice: metric([model.input_price_per_million, pricing.input_per_million, perMillion(pricing.prompt)]),
    outputPrice: metric([model.output_price_per_million, pricing.output_per_million, perMillion(pricing.completion)]),
    context: metric([model.context_length, model.context_window, top.context_length], true),
    maxInput: metric([model.max_input_tokens, model.input_token_limit, model.prompt_limit, top.max_prompt_tokens], true),
    maxOutput: metric([model.max_output_tokens, model.max_completion_tokens, model.output_token_limit, top.max_completion_tokens], true)
  }
}
