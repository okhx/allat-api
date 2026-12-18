const icons = {
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  key: '<circle cx="8" cy="15" r="5"/><path d="m11.5 11.5 8-8L22 6l-2 2-2-2m0 2-2 2"/>',
  book: '<path d="M12 7c-3-3-6-3-9-2v14c3-1 6-1 9 2 3-3 6-3 9-2V5c-3-1-6-1-9 2Zm0 0v14"/>',
  server: '<rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="14" width="18" height="7" rx="2"/><path d="M7 7.5h.01M7 17.5h.01M11 7.5h6m-6 10h6"/>',
  invite: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/>',
  arrowUp: '<path d="M7 17 17 7M7 7h10v10"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
  layers: '<path d="m3 8 9-5 9 5-9 5-9-5Zm0 4 9 5 9-5M3 16l9 5 9-5"/>',
  search: '<circle cx="10.7" cy="10.7" r="6.5"/><path d="m16 16 4 4"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>',
  logOut: '<path d="M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h5m-1-8h12m-4-4 4 4-4 4"/>',
  refresh: '<path d="M20 7v5h-5M4 17v-5h5"/><path d="M6.2 7a7 7 0 0 1 11.5-1L20 9M4 15l2.3 3A7 7 0 0 0 18 17"/>',
  edit: '<path d="m14 5 5 5m-14 9 1-5L16 4a2 2 0 0 1 3 0l1 1a2 2 0 0 1 0 3L10 18l-5 1Z"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13m-8 4v5m4-5v5"/>',
  sort: '<path d="m8 9 4-4 4 4m-8 6 4 4 4-4"/>',
  up: '<path d="m8 14 4-4 4 4"/>',
  down: '<path d="m8 10 4 4 4-4"/>',
  spark: '<path d="M12 2c.8 6.1 3.9 9.2 10 10-6.1.8-9.2 3.9-10 10C11.2 15.9 8.1 12.8 2 12c6.1-.8 9.2-3.9 10-10Z"/>',
  terminal: '<path d="m5 7 5 5-5 5m8 0h6"/>'
}
const icon = name => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]))
const e = escapeHtml
const app = document.querySelector('#app')
const dialog = document.querySelector('#dialog')
const toast = document.querySelector('#toast')
const base = location.origin + '/v1'

const logos = {
  OpenAI: 'openai', Anthropic: 'claude-color', DeepSeek: 'deepseek-color', Google: 'gemini-color',
  Meta: 'meta-color', Mistral: 'mistral-color', Qwen: 'qwen-color', xAI: 'xai',
  Cohere: 'cohere-color', Perplexity: 'perplexity-color', Microsoft: 'microsoft-color', NVIDIA: 'nvidia-color',
  Amazon: 'amazon'
}

const sampleModels = [
  ['GPT-4.1', 'gpt-4.1', 'OpenAI', 2, 8, 1047576, null, 32768],
  ['Claude Sonnet 4', 'anthropic/claude-sonnet-4', 'Anthropic', 3, 15, 200000, null, 64000],
  ['DeepSeek R1', 'deepseek/deepseek-r1', 'DeepSeek', 0.55, 2.19, 64000, null, 8000],
  ['Gemini 2.5 Pro', 'google/gemini-2.5-pro', 'Google', 1.25, 10, 1048576, null, 65536],
  ['GPT-4.1 Mini', 'gpt-4.1-mini', 'OpenAI', 0.40, 1.60, 1047576, null, 32768],
  ['DeepSeek V3', 'deepseek/deepseek-chat', 'DeepSeek', 0.28, 0.42, 64000, null, 8000],
  ['Claude Haiku 3.5', 'anthropic/claude-3.5-haiku', 'Anthropic', 0.80, 4, 200000, null, 8192],
  ['Gemini 2.5 Flash', 'google/gemini-2.5-flash', 'Google', 0.30, 2.50, 1048576, null, 65536]
].map(([name, id, company, inputPrice, outputPrice, context, maxInput, maxOutput]) => (
  { name, id, company, inputPrice, outputPrice, context, maxInput, maxOutput }
))

const columns = [
  ['inputPrice', 'Input / 1M', 'Input price in USD per million tokens'],
  ['outputPrice', 'Output / 1M', 'Output price in USD per million tokens'],
  ['context', 'Context', 'Context window'],
  ['maxInput', 'Max input', 'Maximum input tokens'],
  ['maxOutput', 'Max output', 'Maximum response tokens']
]
const pages = {
  models: ['Models', 'grid'], keys: ['API keys', 'key'], docs: ['API documentation', 'book'],
  providers: ['Providers', 'server'], invites: ['Invitations', 'invite']
}
const state = {
  user: null, setupRequired: false, sessionKnown: false, models: [], keys: [], providers: [], invites: [],
  company: '', search: '', sort: '', direction: 1, error: '', pending: false, bootError: ''
}
let loadVersion = 0
let toastTimer

function page() {
  const requested = location.hash.slice(1)
  return Object.hasOwn(pages, requested) ? requested : 'models'
}

async function api(path, method = 'GET', body) {
  const response = await fetch('/api/' + path, {
    method, headers: ['POST', 'PATCH'].includes(method) ? { 'Content-Type': 'application/json' } : {},
    body: body === undefined ? undefined : JSON.stringify(body)
  })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error?.message || 'The request failed.')
  return data
}

function button(label, name, { type = '', glyph, attrs = '' } = {}) {
  return `<button class="btn ${type}" type="button" data-action="${name}" ${attrs}>${glyph ? icon(glyph) : ''}${label}</button>`
}

function iconButton(label, name, glyph, attrs = '') {
  return `<button class="icon-btn" type="button" data-action="${name}" aria-label="${e(label)}" title="${e(label)}" ${attrs}>${icon(glyph)}</button>`
}

function nav(key) {
  const [label, glyph] = pages[key]
  return `<a href="#${key}" class="nav-link${page() === key ? ' active' : ''}" ${page() === key ? 'aria-current="page"' : ''}>${icon(glyph)}${key === 'docs' ? 'API docs' : label}${key === 'docs' ? icon('arrowUp').replace('ico', 'ico nav-end') : ''}</a>`
}

function sidebar() {
  return `<aside class="sidebar">
    <nav class="navigation" aria-label="Workspace">
      <p class="nav-section">Workspace</p>
      ${nav('models')}${nav('keys')}${nav('docs')}
      ${state.user?.role === 'admin' ? '<p class="nav-section">Manage</p>' + nav('providers') + nav('invites') : ''}
    </nav>
    <div class="sidebar-foot">
      ${state.user ? `<div class="identity"><span class="avatar">${e(state.user.username[0].toUpperCase())}</span><span><strong>${e(state.user.username)}</strong><small>${state.user.role === 'admin' ? 'Administrator' : 'Member'}</small></span></div>` : ''}
      <div class="access-note">${icon('lock')} Invitation-only access</div>
    </div>
  </aside>`
}

function topbar() {
  const actions = state.user
    ? button('Sign out', 'logout', { type: 'quiet', glyph: 'logOut' })
    : button('Sign in', 'login', { type: 'quiet' }) + (state.setupRequired
      ? button('Set up admin', 'setup', { type: 'primary', glyph: 'lock' })
      : button('Use invite', 'register', { type: 'primary', glyph: 'arrowUp' }))
  return `<header class="topbar">
    <div class="crumbs"><span>Workspace</span>${icon('chevron')}<strong>${pages[page()][0]}</strong></div>
    <div class="actions">${actions}</div>
  </header>`
}

function logoImg(company) {
  return Object.hasOwn(logos, company) ? `<img src="/brands/${logos[company]}.svg" alt="">` : ''
}

function brand(company, compact = false) {
  const image = logoImg(company)
  if (compact) return image
  const className = Object.hasOwn(logos, company) ? company.toLowerCase() : ''
  return `<span class="brand ${className}" aria-hidden="true">${image || e((company || '?')[0].toUpperCase())}</span>`
}

const numberFormat = new Intl.NumberFormat('en-US')
const priceFormat = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 6 })
function displayMetric(value, price) {
  if (value == null) return '<span class="subtle" title="Unavailable">—</span>'
  if (price) return '<span class="price">$' + (value > 0 && value < 0.000001 ? value.toPrecision(2) : priceFormat.format(value)) + '</span>'
  return numberFormat.format(value)
}

const currentModels = () => state.user ? state.models : sampleModels

function filteredModels() {
  const search = state.search.trim().toLowerCase()
  const list = currentModels().filter(model => (
    (!state.company || model.company === state.company) &&
    (!search || [model.name, model.id, model.company, model.provider].some(value => value?.toLowerCase().includes(search)))
  ))
  if (state.sort) list.sort((a, b) => {
    const first = a[state.sort]
    const second = b[state.sort]
    if (first == null) return second == null ? 0 : 1
    if (second == null) return -1
    const compared = typeof first === 'string' ? first.localeCompare(second) : first - second
    return compared * state.direction
  })
  return list
}

function modelRows() {
  const list = filteredModels()
  if (state.bootError || state.error || state.pending) return `<tr><td class="empty" colspan="8">${e(state.bootError || state.error || 'Loading models…')}</td></tr>`
  if (!list.length) {
    const hasModels = currentModels().length
    return `<tr><td class="empty" colspan="8"><h3>${hasModels ? 'No matching models' : 'No live models yet'}</h3>
      ${hasModels ? 'Try a different search or company.' : 'Models appear here when an administrator connects a provider.'}
      ${!hasModels && state.user?.role === 'admin' ? '<br><a class="btn primary" href="#providers">Manage providers</a>' : ''}
    </td></tr>`
  }
  return list.map(model => `<tr>
    <td><div class="model-cell">${brand(model.company)}<div><div class="model-title">${e(model.name)}</div><div class="model-id" title="${e(model.id)}">${e(model.id)}</div></div></div></td>
    <td class="company"><span class="company-label">${model.company === 'Google' ? '<img src="/brands/google-color.svg" alt="">' : logoImg(model.company)}${e(model.company)}</span></td>
    ${columns.map(([field], index) => `<td class="metric">${displayMetric(model[field], index < 2)}</td>`).join('')}
    <td><div class="row-actions">
      ${iconButton('Copy model ID', 'copy', 'copy', `data-value="${e(model.id)}"`)}
      ${state.user?.role === 'admin' ? iconButton('Edit model metadata', 'edit-model', 'edit', `data-id="${e(model.id)}"`) : ''}
    </div></td>
  </tr>`).join('')
}

function modelCount() {
  const count = filteredModels().length
  const total = currentModels().length
  return state.pending ? 'Loading models…' : count === total ? `${total} ${total === 1 ? 'model' : 'models'}` : `${count} of ${total} models`
}

function sortHeader(field, label, title = label) {
  const active = state.sort === field
  return `<th scope="col" ${active ? `aria-sort="${state.direction > 0 ? 'ascending' : 'descending'}"` : ''}><button type="button" data-action="sort" data-value="${field}" title="${title}">${label}${active ? icon(state.direction > 0 ? 'up' : 'down') : field === 'name' ? icon('sort') : ''}</button></th>`
}

function modelPage() {
  const companies = [...new Set(currentModels().map(model => model.company))]
  const tagline = 'Explore models, compare pricing and find the right fit.'
  return `<section class="hero" aria-labelledby="hero-title">
    <canvas id="orbit" aria-hidden="true"></canvas>
    <div class="hero-copy">
      <div class="eyebrow">${icon('spark')} ALLAT AI GATEWAY</div>
      <h1 id="hero-title">Many models. One API.</h1>
      <p>Explore and connect to AI models through a single endpoint.</p>
      <a class="btn" href="#docs">${icon('terminal')} API quickstart ${icon('arrow')}</a>
    </div>
  </section>
  <section class="section" aria-labelledby="catalog-title">
    <div class="section-heading"><div><h2 id="catalog-title">Model catalog</h2><p>${tagline}</p></div>
      ${state.user ? '<span class="pill live"><span class="dot"></span> Live catalog</span>' : '<span class="pill">Preview catalog</span>'}
    </div>
    <div class="toolbar">
      <div class="filters" aria-label="Filter by company">
        ${['', ...companies].map(company => `<button type="button" class="filter${state.company === company ? ' selected' : ''}" aria-pressed="${state.company === company}" data-action="filter" data-value="${e(company)}">${company ? brand(company, true) + e(company) : icon('layers') + 'All models'}</button>`).join('')}
      </div>
      <label class="search">${icon('search')}<input type="search" id="search" aria-label="Search models" placeholder="Search models…" value="${e(state.search)}"><kbd aria-hidden="true">/</kbd></label>
    </div>
    <div class="table-card">
      <div class="scroll-table">
        <table class="catalog-table" aria-label="AI models"><thead><tr>
          ${sortHeader('name', 'Model')}${sortHeader('company', 'Company')}
          ${columns.map(column => sortHeader(...column)).join('')}<th scope="col" aria-label="Actions"></th>
        </tr></thead><tbody id="model-rows">${modelRows()}</tbody></table>
      </div>
      <div class="table-foot"><span id="model-count" aria-live="polite">${modelCount()}</span><span>${state.user ? 'USD per 1M tokens · — means unavailable' : 'Example data · Prices in USD per 1M tokens'}</span></div>
    </div>
    <footer class="site-foot"><span>${state.user ? 'Catalog data comes from connected providers.' : 'Sign in to see models available through your gateway.'}</span>
    ${state.setupRequired ? '<button class="text-btn" type="button" data-action="setup">Set up administrator</button>' : '<a href="#docs">API reference</a>'}</footer>
  </section>`
}

function heading(title, description, action = '') {
  return `<div class="page-heading"><div><h1>${title}</h1><p>${description}</p></div>${action}</div>`
}

function date(value) {
  return value ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(value) : '—'
}

function table(label, headers, rows) {
  return `<div class="table-card"><div class="scroll-table"><table aria-label="${label}">
    <thead><tr>${headers.map(header => `<th scope="col">${header}</th>`).join('')}</tr></thead>
    <tbody>${rows}</tbody></table></div></div>`
}

function errorOrLoading() {
  return state.error || state.pending ? `<div class="panel"><p>${e(state.error || 'Loading…')}</p></div>` : ''
}

function signedOut(title, description) {
  return heading(title, description) + `<section class="panel"><h2>Sign in to your workspace</h2>
    <p>Use your account to manage access to the Allat gateway.</p>
    ${button('Sign in', 'login', { type: 'primary' })} ${button('Use invite', 'register')}
  </section>`
}

function keysPage() {
  if (!state.user) return signedOut('API keys', 'Create keys for your applications.')
  const rows = state.keys.map(key => `<tr>
    <td><strong>${e(key.label)}</strong></td><td class="mono">${e(key.hint)}…</td>
    <td>${date(key.created)}</td><td>${date(key.last_used)}</td>
    <td>${button('Revoke', 'revoke-key', { type: 'quiet danger', attrs: `data-id="${key.id}"` })}</td>
  </tr>`).join('')
  return heading('API keys', 'Create and revoke keys for your applications.',
    button('Create key', 'create-key', { type: 'primary', glyph: 'plus' })) + (errorOrLoading() || (rows ?
    table('API keys', ['Name', 'Key prefix', 'Created', 'Last used', '<span class="subtle">Action</span>'], rows) :
    '<section class="panel empty"><h3>No API keys yet</h3><p>Create a key to call the gateway from your code.</p></section>'))
}

function providerPage() {
  if (state.user?.role !== 'admin') return signedOut('Providers', 'Manage upstream provider connections as an administrator.')
  const rows = state.providers.map(provider => `<tr>
    <td><strong>${e(provider.name)}</strong></td><td class="mono">${e(provider.url)}</td>
    <td>${provider.model_count}</td><td>${date(provider.synced)}</td>
    <td><div class="row-actions">
      ${iconButton('Sync models', 'sync-provider', 'refresh', `data-id="${provider.id}"`)}
      ${iconButton('Edit provider', 'edit-provider', 'edit', `data-id="${provider.id}"`)}
      ${iconButton('Remove provider', 'remove-provider', 'trash', `data-id="${provider.id}"`)}
    </div></td>
  </tr>`).join('')
  return heading('Providers', 'Connect upstream APIs and sync their model catalogs.',
    button('Add provider', 'add-provider', { type: 'primary', glyph: 'plus' })) + (errorOrLoading() || (rows ?
    table('Providers', ['Provider', 'Base URL', 'Models', 'Last sync', 'Actions'], rows) :
    '<section class="panel empty"><h3>No providers connected</h3><p>Add an OpenAI-compatible base URL and API key to import its models.</p></section>'))
}

function invitesPage() {
  if (state.user?.role !== 'admin') return signedOut('Invitations', 'Manage invitations as an administrator.')
  const rows = state.invites.map(invite => {
    const status = invite.revoked ? 'Revoked' : invite.redeemed_by ? 'Redeemed' : invite.expires <= Date.now() ? 'Expired' : 'Active'
    return `<tr><td><strong>${e(invite.label)}</strong></td><td class="mono">${e(invite.hint)}…</td>
      <td><span class="pill${status === 'Active' ? ' live' : ''}">${status}</span></td>
      <td>${date(invite.expires)}</td><td>${e(invite.redeemed_by || '—')}</td>
      <td>${status === 'Active' ? button('Revoke', 'revoke-invite', { type: 'quiet danger', attrs: `data-id="${invite.id}"` }) : ''}</td></tr>`
  }).join('')
  return heading('Invitations', 'Create single-use codes for new members. Codes expire after seven days.',
    button('Create invite', 'create-invite', { type: 'primary', glyph: 'plus' })) + (errorOrLoading() || (rows ?
    table('Invitations', ['Name', 'Code prefix', 'Status', 'Expires', 'Redeemed by', 'Action'], rows) :
    '<section class="panel empty"><h3>No invitations yet</h3><p>Create an invite code and share it with the person you want to add.</p></section>'))
}

function docsPage() {
  const model = state.models[0]?.id || '<MODEL_ID>'
  const command = [
    'curl ' + base + '/chat/completions \\',
    '  -H "Authorization: Bearer $ALLAT_API_KEY" \\',
    '  -H "Content-Type: application/json" \\',
    "  -d '" + JSON.stringify({ model, messages: [{ role: 'user', content: 'Hello!' }] }).replace(/'/g, "'\\''") + "'"
  ].join('\n')
  return heading('API documentation', 'Connect to Allat with an OpenAI-compatible client.') +
    `<section class="panel"><h2>Base URL</h2><p>Use your Allat API key as a Bearer token.</p>
      <div class="code-line"><code>${e(base)}</code>${iconButton('Copy base URL', 'copy', 'copy', `data-value="${e(base)}"`)}</div>
      <a class="btn primary" href="#keys">${icon('key')} Go to API keys</a>
    </section>
    <section class="panel"><h2>Send a request</h2>
      <p>Set <code>ALLAT_API_KEY</code> in your shell and use a model ID from the live catalog.</p>
      <pre><code>${e(command)}</code></pre>${button('Copy example', 'copy', { glyph: 'copy', attrs: `data-example="true"` })}
    </section>
    <section class="panel"><h2>Endpoints</h2><dl class="route-list">
      <dt>GET /v1/models</dt><dd>List available models.</dd>
      <dt>GET /v1/models/{id}</dt><dd>Get an individual model. URL-encode its ID.</dd>
      <dt>POST /v1/chat/completions</dt><dd>Create a chat completion.</dd>
      <dt>POST /v1/responses</dt><dd>Create a response.</dd>
      <dt>POST /v1/embeddings</dt><dd>Generate embeddings.</dd>
      <dt>POST /v1/completions</dt><dd>Create a text completion.</dd>
    </dl><p>Inference endpoint and streaming support depend on the upstream model and provider.</p></section>`
}

const views = { models: modelPage, keys: keysPage, docs: docsPage, providers: providerPage, invites: invitesPage }

let orbitObserver
let renderedPage
function render() {
  orbitObserver?.disconnect()
  const activePage = page()
  const animate = state.sessionKnown && !state.pending && activePage !== renderedPage
  if (animate) renderedPage = activePage
  app.innerHTML = `<div class="shell">${sidebar()}<div>${topbar()}<main class="main${animate ? ' enter' : ''}" id="main">${views[activePage]()}</main></div></div>`
  document.title = pages[activePage][0] + ' · Allat'
  const canvas = document.querySelector('#orbit')
  if (canvas) {
    orbitObserver = new ResizeObserver(() => drawOrbit(canvas))
    orbitObserver.observe(canvas)
  }
}

async function load() {
  const version = ++loadVersion
  const current = page()
  state.error = ''
  const permitted = state.user && (['models', 'keys'].includes(current) || (state.user.role === 'admin' && ['providers', 'invites'].includes(current)))
  state.pending = Boolean(permitted && (current !== renderedPage || !state[current].length))
  render()
  if (!permitted) return
  try {
    const result = await api(current)
    if (version !== loadVersion) return
    state[current] = result[current]
    if (current === 'models' && !state.models.some(model => model.company === state.company)) state.company = ''
  } catch (error) {
    if (version !== loadVersion) return
    state.error = error.message
  }
  if (version === loadVersion) {
    state.pending = false
    render()
  }
}

function flash(message) {
  toast.textContent = message
  toast.classList.add('visible')
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => toast.classList.remove('visible'), 2600)
}

function openDialog(title, description, content) {
  dialog.innerHTML = `<div class="dialog-top"><h2 id="dialog-title">${title}</h2>${iconButton('Close dialog', 'close', 'x')}</div>
    ${description ? `<p class="dialog-body">${description}</p>` : ''}${content}`
  if (!dialog.open) dialog.showModal()
  dialog.querySelector('input')?.focus()
}

function formField(label, name, attributes = '') {
  return `<label>${label}<input name="${name}" ${attributes}></label>`
}

function formMarkup(action, fields, submit) {
  return `<form data-form="${action}">${fields}<p class="form-error" role="alert"></p>
    <div class="form-actions">${button('Cancel', 'close')}<button class="btn primary" type="submit">${submit}</button></div></form>`
}

function authDialog(mode) {
  const setup = mode === 'setup'
  const login = mode === 'login'
  const title = login ? 'Sign in' : setup ? 'Create administrator' : 'Join Allat'
  const description = login ? 'Sign in to your Allat workspace.' : setup
    ? 'Enter the setup code from the server terminal or the ADMIN_SETUP_TOKEN environment variable.'
    : 'Create an account with an invitation from your administrator.'
  const fields = formField('Username', 'username', 'required minlength="3" maxlength="32" autocomplete="username"') +
    formField('Password', 'password', `required type="password" ${login ? '' : 'minlength="8"'} maxlength="200" autocomplete="${login ? 'current' : 'new'}-password"`) +
    (login ? '' : formField(setup ? 'Setup code' : 'Invite code', 'code', 'required maxlength="200" autocomplete="off" spellcheck="false"'))
  const switchButton = login ? '<button class="text-btn" type="button" data-action="register">Have an invite?</button>' :
    '<button class="text-btn" type="button" data-action="login">Already have an account?</button>'
  const adminButton = !setup && state.setupRequired ? '<button class="text-btn" type="button" data-action="setup">First-time admin setup</button>' : ''
  openDialog(title, description, formMarkup(mode, fields, login ? title : 'Create account') +
    `<div class="dialog-footer">${switchButton}${adminButton}</div>`)
}

function providerDialog(provider) {
  const attributes = provider ? `data-id="${provider.id}"` : ''
  const fields = (provider ? '' : formField('Provider name', 'name', 'required maxlength="64" placeholder="OpenRouter"')) +
    formField('API base URL', 'url', `required type="url" maxlength="512" placeholder="https://openrouter.ai/api/v1" value="${e(provider?.url || '')}"`) +
    formField(provider ? 'New API key (optional)' : 'Upstream API key', 'key', `${provider ? '' : 'required'} type="password" maxlength="4096" autocomplete="new-password"`)
  openDialog(provider ? 'Edit provider' : 'Add a provider',
    'Enter an OpenAI-compatible base URL. Allat fetches its /models endpoint when you save.',
    formMarkup(provider ? 'edit-provider' : 'add-provider', fields + `<input type="hidden" name="id" value="${e(provider?.id || '')}" ${attributes}>`, provider ? 'Save and sync' : 'Connect and sync'))
}

function modelDialog(model) {
  if (!model) return
  const fields = columns.map(([field, , label], index) => formField(label, field,
    `type="number" min="${index < 2 ? 0 : 1}" step="${index < 2 ? 'any' : '1'}" value="${e(model.overrides?.[field] ?? '')}" placeholder="${e(model.upstream?.[field] ?? 'Unavailable')}"`
  )).join('')
  openDialog('Edit model metadata', `Set display values for ${e(model.name)}. Leave a field blank to use provider data.`,
    formMarkup('edit-model', fields + `<input type="hidden" name="id" value="${e(model.id)}">`, 'Save values'))
}

function showSecret(secret, type) {
  openDialog(type === 'key' ? 'API key created' : 'Invitation created',
    type === 'key' ? 'Copy this key now. Allat only displays it once.' : 'Copy this single-use code and share it with the invited member.',
    `<div class="code-line"><code>${e(secret)}</code>${iconButton('Copy secret', 'copy', 'copy', `data-value="${e(secret)}"`)}</div>
    <div class="dialog-footer">${button('Done', 'close', { type: 'primary' })}</div>`)
}

function confirmation(kind, id) {
  const details = {
    'revoke-key': ['Revoke API key?', 'Requests using this key will immediately lose access.', 'Revoke key'],
    'revoke-invite': ['Revoke invitation?', 'This invite code will stop working immediately.', 'Revoke invite'],
    'remove-provider': ['Remove provider?', 'This provider’s models will be removed from the catalog and stop routing.', 'Remove provider']
  }
  const [title, description, submit] = details[kind]
  openDialog(title, description, formMarkup(kind, `<input type="hidden" name="id" value="${e(id)}">`, submit))
}

const removalPaths = { 'revoke-key': 'keys', 'revoke-invite': 'invites', 'remove-provider': 'providers' }

dialog.addEventListener('submit', async event => {
  event.preventDefault()
  const form = event.target
  const operation = form.dataset.form
  const body = Object.fromEntries(new FormData(form))
  const errorText = form.querySelector('.form-error')
  const submit = form.querySelector('[type="submit"]')
  errorText.textContent = ''
  submit.disabled = true
  try {
    if (['login', 'register', 'setup'].includes(operation)) {
      const { user } = await api(operation, 'POST', body)
      state.user = user
      state.setupRequired = false
      state.company = ''
      state.bootError = ''
      dialog.close()
      if (page() === 'models') await load()
      else location.hash = 'models'
      return flash(`Signed in as ${user.username}`)
    }
    if (['create-key', 'create-invite'].includes(operation)) {
      const resource = operation === 'create-key' ? 'key' : 'invite'
      const { secret } = await api(resource + 's', 'POST', body)
      showSecret(secret, resource)
      return await load()
    }
    if (Object.hasOwn(removalPaths, operation)) {
      await api(removalPaths[operation] + '/' + body.id, 'DELETE')
      flash(operation === 'remove-provider' ? 'Provider removed' : 'Access revoked')
    }
    if (operation === 'add-provider' || operation === 'edit-provider') {
      const { count } = await api('providers' + (body.id ? '/' + body.id : ''), body.id ? 'PATCH' : 'POST', body)
      flash(`Synced ${count} ${count === 1 ? 'model' : 'models'}`)
    }
    if (operation === 'edit-model') {
      const overrides = Object.fromEntries(columns.map(([field]) => [field, body[field] === '' ? null : Number(body[field])]))
      await api('models/' + encodeURIComponent(body.id), 'PATCH', overrides)
      flash('Model metadata saved')
    }
    dialog.close()
    await load()
  } catch (error) {
    errorText.textContent = error.message
  } finally {
    submit.disabled = false
  }
})

document.addEventListener('click', async event => {
  const target = event.target.closest('[data-action]')
  if (!target) return
  const { action, value, id } = target.dataset
  try {
    if (['login', 'register', 'setup'].includes(action)) authDialog(action)
    if (action === 'close') dialog.close()
    if (action === 'logout') {
      await api('logout', 'POST')
      Object.assign(state, { user: null, models: [], keys: [], providers: [], invites: [], company: '', search: '' })
      if (page() === 'models') await load()
      else location.hash = 'models'
      flash('Signed out')
    }
    if (action === 'copy') {
      const text = target.dataset.example ? document.querySelector('pre code').textContent : value
      if (navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(text)
      else {
        const field = document.createElement('textarea')
        field.value = text
        ;(dialog.open ? dialog : document.body).append(field)
        field.select()
        const success = document.execCommand('copy')
        field.remove()
        if (!success) throw new Error('Copy was unavailable in this browser.')
      }
      flash('Copied to clipboard')
    }
    if (action === 'filter') {
      state.company = value
      document.querySelectorAll('.filter').forEach(filter => {
        const active = filter.dataset.value === value
        filter.classList.toggle('selected', active)
        filter.setAttribute('aria-pressed', active)
      })
      updateModelRows()
    }
    if (action === 'sort') {
      state.direction = state.sort === value ? -state.direction : 1
      state.sort = value
      render()
      document.querySelector(`[data-action="sort"][data-value="${value}"]`)?.focus()
    }
    if (Object.hasOwn(removalPaths, action)) confirmation(action, id)
    if (action === 'create-key' || action === 'create-invite') {
      const key = action === 'create-key'
      openDialog(key ? 'Create an API key' : 'Create an invitation',
        key ? 'Choose a name so you can identify this key later.' : 'Generate a single-use code for a new member.',
        formMarkup(action, formField(key ? 'Key name' : 'Invite name', 'label', `required maxlength="80" placeholder="${key ? 'My project' : 'e.g. Alex'}"`), key ? 'Create key' : 'Create invite'))
    }
    if (action === 'add-provider') providerDialog()
    if (action === 'edit-provider') providerDialog(state.providers.find(provider => provider.id === id))
    if (action === 'edit-model') modelDialog(state.models.find(model => model.id === id))
    if (action === 'sync-provider') {
      target.disabled = true
      try {
        const { count } = await api('providers/' + id + '/sync', 'POST')
        flash(`Synced ${count} ${count === 1 ? 'model' : 'models'}`)
        await load()
      } finally {
        target.disabled = false
      }
    }
  } catch (error) {
    flash(error.message)
  }
})

function updateModelRows() {
  document.querySelector('#model-rows').innerHTML = modelRows()
  document.querySelector('#model-count').textContent = modelCount()
}

app.addEventListener('input', event => {
  if (event.target.id !== 'search') return
  state.search = event.target.value
  updateModelRows()
})

document.addEventListener('keydown', event => {
  if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey || dialog.open || event.target.closest?.('input, textarea, [contenteditable]')) return
  const search = document.querySelector('#search')
  if (search) {
    event.preventDefault()
    search.focus()
  }
})

window.addEventListener('hashchange', () => {
  if (dialog.open) dialog.close()
  load()
})

function drawOrbit(canvas) {
  const width = canvas.clientWidth
  const height = canvas.clientHeight
  if (!width || !height) return
  const density = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = width * density
  canvas.height = height * density
  const ctx = canvas.getContext('2d')
  ctx.scale(density, density)
  const compact = width < 660
  const centerX = width * (compact ? .85 : .78)
  const centerY = height * .51
  const gradient = ctx.createLinearGradient(0, 0, width, height * .7)
  gradient.addColorStop(0, '#34182c')
  gradient.addColorStop(.43, '#4a1c39')
  gradient.addColorStop(1, '#752b50')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, width, height)
  const glow = ctx.createRadialGradient(centerX, centerY, 4, centerX, centerY, width * .39)
  glow.addColorStop(0, 'rgba(186,68,118,.66)')
  glow.addColorStop(.55, 'rgba(122,48,101,.26)')
  glow.addColorStop(1, 'rgba(63,20,49,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, width, height)
  ctx.strokeStyle = 'rgba(247,171,209,.125)'
  ctx.lineWidth = 1
  ctx.globalAlpha = compact ? .44 : 1
  for (let x = Math.floor(width * .42 / 21) * 21; x < width; x += 21) {
    for (let y = 12; y < height; y += 21) {
      if ((x - width * .4) * .85 < (y % 63)) continue
      ctx.beginPath()
      ctx.arc(x, y, .8, 0, Math.PI * 2)
      ctx.stroke()
    }
  }
  const size = Math.min(height * .59, width * .235)
  ctx.save()
  ctx.translate(centerX, centerY)
  ctx.rotate(-.42)
  for (let i = 0; i < 11; i++) {
    const rx = size * (.69 + i * .098)
    const ry = size * (.28 + i * .046)
    const ring = ctx.createLinearGradient(-rx, -ry, rx, ry)
    ring.addColorStop(0, i % 3 === 0 ? '#f6a9c6' : 'rgba(248,130,184,.16)')
    ring.addColorStop(.51, 'rgba(245,146,193,.47)')
    ring.addColorStop(.86, i % 3 === 0 ? '#a8ecda' : 'rgba(165,243,225,.42)')
    ring.addColorStop(1, 'rgba(254,184,214,.62)')
    ctx.strokeStyle = ring
    ctx.lineWidth = i % 4 === 0 ? 1.15 : .65
    ctx.beginPath()
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.restore()

  const radius = size * .32
  const sphere = ctx.createRadialGradient(centerX - radius * .36, centerY - radius * .53, 0, centerX, centerY, radius * 1.05)
  sphere.addColorStop(0, '#fff0e4')
  sphere.addColorStop(.28, '#f9aec4')
  sphere.addColorStop(.61, '#c9558a')
  sphere.addColorStop(.91, '#773451')
  sphere.addColorStop(1, '#70cbbb')
  ctx.shadowBlur = 29
  ctx.shadowColor = '#dd75a7'
  ctx.fillStyle = sphere
  ctx.beginPath()
  ctx.arc(centerX, centerY, radius, 0, 2 * Math.PI)
  ctx.fill()
  ctx.shadowBlur = 0

  function star(x, y, r, color) {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.moveTo(x, y - r)
    ctx.quadraticCurveTo(x + r * .19, y - r * .19, x + r, y)
    ctx.quadraticCurveTo(x + r * .19, y + r * .19, x, y + r)
    ctx.quadraticCurveTo(x - r * .19, y + r * .19, x - r, y)
    ctx.quadraticCurveTo(x - r * .19, y - r * .19, x, y - r)
    ctx.fill()
  }
  star(centerX + size * .84, centerY - size * .51, 9, '#b6f8e8')
  star(centerX - size * .92, centerY + size * .32, 7, '#b2ecdf')
  star(centerX + size * .38, centerY + size * .43, 6, '#ffbbd7')
  star(centerX - size * .8, centerY - size * .54, 5, '#ed9cbf')
  star(centerX + size * 1.12, centerY + size * .4, 4, '#eab3ce')
}

render()
try {
  const session = await api('session')
  Object.assign(state, session)
} catch (error) {
  state.bootError = 'Unable to load the workspace. ' + error.message
}
state.sessionKnown = true
await load()
