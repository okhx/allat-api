const icons = {
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  key: '<circle cx="8" cy="15" r="5"/><path d="m11.5 11.5 8-8L22 6l-2 2-2-2m0 2-2 2"/>',
  wallet: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M21 9h-5a3 3 0 0 0 0 6h5m-5-3h.01"/>',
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
  eye: '<path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.5"/>',
  eyeOff: '<path d="m3 3 18 18M9.4 6.4A11 11 0 0 1 12 6c6.4 0 10 6 10 6a14 14 0 0 1-3 3.3M6.5 7.6A14 14 0 0 0 2 12s3.6 6 10 6c1.4 0 2.7-.3 3.9-.8"/>',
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
  Amazon: 'amazon', 'Z.ai': 'chatglm-color', 'Moonshot AI': 'kimi-color'
}
const companyLogos = { Google: 'google-color', 'Z.ai': 'zai', 'Moonshot AI': 'moonshot' }

const columns = [
  ['inputPrice', 'Input / 1M', 'Input price in USD per million tokens'],
  ['outputPrice', 'Output / 1M', 'Output price in USD per million tokens'],
  ['context', 'Context', 'Context window'],
  ['maxInput', 'Max input', 'Maximum input tokens'],
  ['maxOutput', 'Max output', 'Maximum response tokens']
]
const pages = {
  models: ['Models', 'grid'], keys: ['API keys', 'key'], docs: ['API documentation', 'book'],
  wallet: ['Balance', 'wallet'], providers: ['Providers', 'server'], invites: ['Invitations', 'invite']
}
const state = {
  user: null, setupRequired: false, registrationOpen: true, sessionKnown: false, models: [], keys: [], providers: [], invites: [], promos: [], wallet: null,
  company: '', search: '', sort: '', direction: 1, error: '', pending: false, bootError: '', selected: new Set()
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
      ${nav('models')}${nav('keys')}${state.user ? nav('wallet') : ''}${nav('docs')}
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
      : state.registrationOpen ? button('Use invite', 'register', { type: 'primary', glyph: 'arrowUp' }) : '')
  return `<header class="topbar">
    <div class="crumbs"><span>Workspace</span>${icon('chevron')}<strong>${pages[page()][0]}</strong></div>
    <div class="actions">${actions}</div>
  </header>`
}

function logoImg(company, companyMark = false) {
  if (!Object.hasOwn(logos, company)) return ''
  const logo = companyMark && Object.hasOwn(companyLogos, company) ? companyLogos[company] : logos[company]
  return `<img src="/brands/${logo}.svg" alt="">`
}

function brand(company) {
  const image = logoImg(company)
  const className = image ? company.toLowerCase().replace(/[^a-z0-9]/g, '') : ''
  return `<span class="brand ${className}" aria-hidden="true">${image || e((company || '?')[0].toUpperCase())}</span>`
}

const numberFormat = new Intl.NumberFormat('en-US')
const priceFormat = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 6 })
const speedFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })
const credits = value => priceFormat.format(value / 1_000_000)
const coinIcons = { USDT: 'usdt', GRAM: 'gram', TRX: 'trx', SOL: 'sol', BNB: 'bnb', ETH: 'eth', LTC: 'ltc' }
const networkIcons = { TRX: 'tron', BSC: 'bnb', ETH: 'ethereum', GRAM: 'ton', SOL: 'sol', LTC: 'ltc' }

function paymentIcons(method) {
  const coin = Object.hasOwn(coinIcons, method?.asset) ? coinIcons[method.asset] : ''
  const network = Object.hasOwn(networkIcons, method?.networkCode) ? networkIcons[method.networkCode] : ''
  return [coin, network].filter(Boolean).map(asset => `<img src="/payment-icons/${asset}.svg" alt="" width="18" height="18">`).join('')
}

function paymentMethodLabel(method) {
  return `<span class="payment-method-label"><span class="payment-icons" aria-hidden="true">${paymentIcons(method)}</span>
    <span>${e(method.asset)} <span class="subtle">· ${e(method.network)}</span></span></span>`
}
function displayMetric(value, price) {
  if (value == null) return '<span class="subtle" title="Unavailable">—</span>'
  if (price) return '<span class="price">$' + (value > 0 && value < 0.000001 ? value.toPrecision(2) : priceFormat.format(value)) + '</span>'
  return numberFormat.format(value)
}

function filteredModels() {
  const search = state.search.trim().toLowerCase()
  const list = state.models.filter(model => (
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
  const admin = state.user?.role === 'admin'
  const span = admin ? 11 : 10
  if (state.bootError || state.error || state.pending || !state.sessionKnown) return `<tr><td class="empty" colspan="${span}">${e(state.bootError || state.error || 'Loading models…')}</td></tr>`
  if (!list.length) {
    const hasModels = state.models.length
    return `<tr><td class="empty" colspan="${span}"><h3>${hasModels ? 'No matching models' : 'No live models yet'}</h3>
      ${hasModels ? 'Try a different search or company.' : 'Models appear here when an administrator connects a provider.'}
      ${!hasModels && state.user?.role === 'admin' ? '<br><a class="btn primary" href="#providers">Manage providers</a>' : ''}
    </td></tr>`
  }
  return list.map(model => `<tr>
    ${admin ? `<td class="selection-cell"><input type="checkbox" data-select-model="${e(model.key)}" aria-label="Select ${e(model.name)}" ${state.selected.has(model.key) ? 'checked' : ''}></td>` : ''}
    <td><div class="model-cell">${brand(model.company)}<div><div class="model-title">${e(model.name)}${admin && model.hidden ? ' <span class="pill">Hidden</span>' : ''}</div><div class="model-id" title="${e(model.id)}">${e(model.id)}</div></div></div></td>
    <td class="company"><span class="company-label">${logoImg(model.company, true)}${e(model.company)}</span></td>
    <td>${model.access === 'free' ? '<span class="pill live">Free</span>' : model.access === 'paid' ?
      `<span class="pill" title="Credits per request">${credits(model.requestPrice)} / request</span>` : model.access === 'metered' ?
      '<span class="pill" title="Billed from the input and output rates shown in this row">Per 1M tokens</span>' : '<span class="subtle">—</span>'}</td>
    ${columns.map(([field], index) => `<td class="metric">${displayMetric(model[field], index < 2)}</td>`).join('')}
    <td class="metric" title="${model.tpsSamples ? 'Measured across ' + numberFormat.format(model.tpsSamples) + ' streams with usage data' : 'Waiting for a stream with usage data'}">
      ${model.tps == null ? '<span class="subtle">—</span>' : '<span class="measured-speed">' + speedFormat.format(model.tps) + '</span>'}
    </td>
    <td><div class="row-actions">
      ${iconButton('Copy model ID', 'copy', 'copy', `data-value="${e(model.id)}"`)}
      ${admin ? iconButton('Probe model speed', 'probe-model', 'refresh', `data-id="${e(model.key)}"`) : ''}
      ${admin ? iconButton('Edit model metadata', 'edit-model', 'edit', `data-id="${e(model.key)}"`) : ''}
      ${admin ? iconButton(model.hidden ? 'Show model in catalog' : 'Hide model from catalog', 'toggle-model-visibility', model.hidden ? 'eye' : 'eyeOff', `data-id="${e(model.key)}"`) : ''}
    </div></td>
  </tr>`).join('')
}

function modelCount() {
  const count = filteredModels().length
  const total = state.models.length
  return state.pending ? 'Loading models…' : count === total ? `${total} ${total === 1 ? 'model' : 'models'}` : `${count} of ${total} models`
}

function sortHeader(field, label, title = label) {
  const active = state.sort === field
  return `<th scope="col" ${active ? `aria-sort="${state.direction > 0 ? 'ascending' : 'descending'}"` : ''}><button type="button" data-action="sort" data-value="${field}" title="${title}">${label}${active ? icon(state.direction > 0 ? 'up' : 'down') : field === 'name' ? icon('sort') : ''}</button></th>`
}

function modelPage() {
  const admin = state.user?.role === 'admin'
  const hero = `<section class="hero" aria-labelledby="hero-title">
    <canvas id="orbit" aria-hidden="true"></canvas>
    <div class="hero-copy">
      <div class="eyebrow">${icon('spark')} ALLAT AI GATEWAY</div>
      <h1 id="hero-title">Many models. One API.</h1>
      <p>Browse the live catalog. Use one API key to call any connected model.</p>
      <a class="btn" href="#docs">${icon('terminal')} API quickstart ${icon('arrow')}</a>
    </div>
  </section>`
  const companies = [...new Set(state.models.map(model => model.company))]
  return hero + `
  <section class="section" aria-labelledby="catalog-title">
    <div class="section-heading"><div><h2 id="catalog-title">Model catalog</h2><p>Explore models, compare pricing and find the right fit.</p></div>
      <span class="pill live"><span class="dot"></span> Live catalog</span>
    </div>
    <div class="toolbar">
      <div class="filters" aria-label="Filter by company">
        ${['', ...companies].map(company => `<button type="button" class="filter${state.company === company ? ' selected' : ''}" aria-pressed="${state.company === company}" data-action="filter" data-value="${e(company)}">${company ? logoImg(company, true) + e(company) : icon('layers') + 'All models'}</button>`).join('')}
      </div>
      <label class="search">${icon('search')}<input type="search" id="search" aria-label="Search models" placeholder="Search models…" value="${e(state.search)}"><kbd aria-hidden="true">/</kbd></label>
    </div>
    ${admin ? `<div class="bulk-toolbar" id="bulk-toolbar" hidden>
      <span id="selection-count" aria-live="polite"></span>
      <div class="actions">${button('Clear selection', 'clear-selection', { type: 'quiet' })}${button('Edit selected', 'edit-selected', { type: 'primary', glyph: 'edit' })}</div>
    </div>` : ''}
    <div class="table-card">
      <div class="scroll-table">
        <table class="catalog-table" aria-label="AI models"><thead><tr>
          ${admin ? '<th class="selection-cell" scope="col"><input type="checkbox" id="select-visible" aria-label="Select all filtered models"></th>' : ''}
          ${sortHeader('name', 'Model')}${sortHeader('company', 'Company')}<th scope="col">Access</th>
          ${columns.map(column => sortHeader(...column)).join('')}${sortHeader('tps', 'TPS', 'Measured output tokens per second')}<th scope="col" aria-label="Actions"></th>
        </tr></thead><tbody id="model-rows">${modelRows()}</tbody></table>
      </div>
      <div class="table-foot"><span id="model-count" aria-live="polite">${modelCount()}</span><span>USD per 1M tokens · TPS = output tokens per second</span></div>
    </div>
    <footer class="site-foot"><span>Catalog data comes from connected providers.</span><a href="#docs">API reference</a></footer>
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
    ${button('Sign in', 'login', { type: 'primary' })} ${state.registrationOpen ? button('Use invite', 'register') : ''}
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

function walletView() {
  if (!state.user) return signedOut('Balance', 'Top up your account to use paid models.')
  if (state.error || state.pending || !state.wallet) {
    return heading('Balance', 'Top up your account to use paid models.') + errorOrLoading()
  }
  const { balance, paymentsEnabled, topups, ledger } = state.wallet
  const invoices = topups.map(invoice => `<tr>
    <td>${date(invoice.created)}</td><td class="mono">${credits(invoice.amount)}</td>
    <td>${paymentMethodLabel(invoice)}</td>
    <td><span class="pill${invoice.status === 'paid' ? ' live' : ''}">${e(invoice.payment?.status === 'confirming' ? 'Confirming' : invoice.status)}</span></td>
    <td>${['active', 'creating'].includes(invoice.status) ? button('View top-up', 'view-topup', { attrs: `data-id="${e(invoice.id)}"` }) : ''}</td>
  </tr>`).join('')
  const entries = ledger.map(entry => `<tr><td>${date(entry.created)}</td><td>${e(entry.label)}</td>
    <td class="mono">${entry.amount > 0 ? '+' : ''}${credits(entry.amount)}</td></tr>`).join('')
  return heading('Balance', 'Use credits for paid model requests.',
    `<div class="actions provider-actions">${button('Redeem promo code', 'redeem-promo')}${paymentsEnabled ? button('Top up with crypto', 'create-topup', { type: 'primary', glyph: 'plus' }) : ''}</div>`) +
    `<section class="panel balance-panel"><p>Available balance</p><h2>${credits(balance)} <span>credits</span></h2>
    ${paymentsEnabled ? '<p>Top-ups are priced in USD. Each US dollar adds one Allat credit.</p>' : '<p>Crypto top-ups are unavailable.</p>'}</section>
    <section class="section wallet-section"><h2>Top-ups</h2>${invoices ? table('Top-ups', ['Created', 'Credits', 'Payment method', 'Status', 'Action'], invoices) : '<p class="subtle">No top-ups yet.</p>'}</section>
    ${entries ? `<section class="section wallet-section"><h2>Activity</h2>${table('Activity', ['Date', 'Description', 'Credits'], entries)}</section>` : ''}`
}

function providerPage() {
  if (state.user?.role !== 'admin') return signedOut('Providers', 'Manage upstream provider connections as an administrator.')
  const rows = state.providers.map(provider => `<tr>
    <td><strong>${e(provider.name)}</strong></td><td class="mono">${e(provider.url)}</td>
    <td>${provider.model_count}</td><td>${provider.key_count}</td><td>${date(provider.synced)}</td>
    <td><div class="row-actions">
      ${iconButton('Sync models', 'sync-provider', 'refresh', `data-id="${provider.id}"`)}
      ${iconButton('Edit provider', 'edit-provider', 'edit', `data-id="${provider.id}"`)}
      ${iconButton('Remove provider', 'remove-provider', 'trash', `data-id="${provider.id}"`)}
    </div></td>
  </tr>`).join('')
  return heading('Providers', 'Connect upstream APIs and sync their model catalogs.',
    `<div class="actions provider-actions">${button('Connect runner', 'connect-runner', { glyph: 'server' })}${button('Add provider', 'add-provider', { type: 'primary', glyph: 'plus' })}</div>`) + (errorOrLoading() || (rows ?
    table('Providers', ['Provider', 'Base URL', 'Models', 'Keys', 'Last sync', 'Actions'], rows) :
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
  const promoRows = state.promos.map(promo => `<tr><td>${e(promo.label)}</td><td class="mono">${e(promo.hint)}…</td>
    <td>${credits(promo.amount)}</td><td>${promo.uses} / ${promo.max_uses}</td>
    <td>${promo.revoked ? 'Revoked' : promo.uses >= promo.max_uses ? 'Used up' : button('Revoke', 'revoke-promo', { type: 'quiet danger', attrs: `data-id="${e(promo.id)}"` })}</td></tr>`).join('')
  return heading('Invitations', 'Create single-use codes for new members. Codes expire after seven days.',
    button('Create invite', 'create-invite', { type: 'primary', glyph: 'plus' })) + (errorOrLoading() || (
    `<section class="panel"><h2>Invite registration is ${state.registrationOpen ? 'open' : 'closed'}</h2>
      <p>Closing registration pauses invite sign-ups. Existing members can still sign in.</p>
      ${button(state.registrationOpen ? 'Close registration' : 'Open registration', 'toggle-registration')}</section>` + (rows ?
    table('Invitations', ['Name', 'Code prefix', 'Status', 'Expires', 'Redeemed by', 'Action'], rows) :
    '<section class="panel empty"><h3>No invitations yet</h3><p>Create an invite code and share it with the person you want to add.</p></section>') +
    `<section class="section"><div class="page-heading"><div><h2>Promo codes</h2><p>Give members credits they can redeem once per code.</p></div>
    ${button('Create promo code', 'create-promo', { type: 'primary', glyph: 'plus' })}</div>
    ${promoRows ? table('Promo codes', ['Name', 'Code prefix', 'Credits', 'Redemptions', 'Status'], promoRows) : '<p class="subtle">No promo codes yet.</p>'}</section>`))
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
    </dl><p>Inference endpoint and streaming support depend on the upstream model and provider.</p></section>
    <section class="panel"><h2>Streaming speed</h2><p>Allat measures output tokens per second from short probes and completed streams that report usage. For compatible chat providers, send <code>stream: true</code> and <code>stream_options: { "include_usage": true }</code>.</p></section>
    <section class="panel"><h2>Balance and access</h2><p>Free models require an Allat API key and use zero credits. Token-priced models multiply the catalog's input and output rates by actual reported usage. Fixed-price models use the charge in the Access column. Use Balance to top up with crypto.</p></section>`
}

const views = { models: modelPage, keys: keysPage, docs: docsPage, wallet: walletView, providers: providerPage, invites: invitesPage }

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
  updateSelection()
}

async function load() {
  const version = ++loadVersion
  const current = page()
  state.error = ''
  const permitted = current === 'models' || (state.user && (['keys', 'wallet'].includes(current) || (state.user.role === 'admin' && ['providers', 'invites'].includes(current))))
  const hasData = current === 'wallet' ? Boolean(state.wallet) : Boolean(state[current]?.length)
  state.pending = Boolean(permitted && (current !== renderedPage || !hasData))
  render()
  if (!permitted) return
  try {
    const result = await api(current === 'models' && !state.user ? 'catalog' : current)
    if (version !== loadVersion) return
    state[current] = current === 'wallet' ? result : result[current]
    if (current === 'invites') {
      state.registrationOpen = result.registrationOpen
      state.promos = result.promos
    }
    if (current === 'models') {
      if (!state.models.some(model => model.company === state.company)) state.company = ''
      const keys = new Set(state.models.map(model => model.key))
      state.selected = new Set([...state.selected].filter(id => keys.has(id)))
    }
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
  if (mode === 'register' && !state.registrationOpen) {
    flash('Invite registration is currently closed.')
    return
  }
  const setup = mode === 'setup'
  const login = mode === 'login'
  const title = login ? 'Sign in' : setup ? 'Create administrator' : 'Join Allat'
  const description = login ? 'Sign in to your Allat workspace.' : setup
    ? 'Enter the setup code from the server terminal or the ADMIN_SETUP_TOKEN environment variable.'
    : 'Create an account with an invitation from your administrator.'
  const fields = formField('Username', 'username', 'required minlength="3" maxlength="32" autocomplete="username"') +
    formField('Password', 'password', `required type="password" ${login ? '' : 'minlength="8"'} maxlength="200" autocomplete="${login ? 'current' : 'new'}-password"`) +
    (login ? '' : formField(setup ? 'Setup code' : 'Invite code', 'code', 'required maxlength="200" autocomplete="off" spellcheck="false"'))
  const switchButton = login ? (state.registrationOpen ? '<button class="text-btn" type="button" data-action="register">Have an invite?</button>' : '') :
    '<button class="text-btn" type="button" data-action="login">Already have an account?</button>'
  const adminButton = !setup && state.setupRequired ? '<button class="text-btn" type="button" data-action="setup">First-time admin setup</button>' : ''
  openDialog(title, description, formMarkup(mode, fields, login ? title : 'Create account') +
    `<div class="dialog-footer">${switchButton}${adminButton}</div>`)
}

function providerDialog(provider, runner = false) {
  const placeholder = runner ? 'https://runner.example.com/v1' : 'https://openrouter.ai/api/v1'
  const fields = (provider ? '' : formField('Provider name', 'name', `required maxlength="64" placeholder="${runner ? 'Ollama or vLLM' : 'OpenRouter'}"`)) +
    formField('API base URL', 'url', `required type="url" maxlength="512" placeholder="${placeholder}" value="${e(provider?.url || '')}"`) +
    `<label>Upstream API keys<textarea name="keys" ${provider || runner ? '' : 'required'} rows="3" maxlength="42000"
      autocomplete="off" spellcheck="false" placeholder="One key per line"></textarea></label>` +
    (provider ? '<label>Key update<select name="keyMode"><option value="append">Keep existing and append</option><option value="replace">Replace all keys</option></select></label>' : '')
  openDialog(provider ? 'Edit provider' : runner ? 'Connect a self-hosted runner' : 'Add a provider',
    runner ? 'Connect an Ollama or vLLM server you run. Enter the HTTPS /v1 URL and its API key. A local Allat server can also use a loopback runner when enabled.' :
      'Enter an OpenAI-compatible base URL. Allat fetches its /models endpoint when you save.',
    formMarkup(provider ? 'edit-provider' : 'add-provider', fields + `<input type="hidden" name="id" value="${e(provider?.id || '')}">`, provider ? 'Save and sync' : 'Connect and sync'))
}

function metricFields(model) {
  return columns.map(([field, , label], index) => {
    const example = ['0.25', '1.50', '1M', '128K', '32K'][index]
    return formField(label, field, `type="text" ${index < 2 ? 'inputmode="decimal"' : 'spellcheck="false"'} maxlength="32"
      value="${e(model?.overrides?.[field] ?? '')}" placeholder="${e(model?.upstream?.[field] ?? example)}"`)
  }).join('')
}

function accessFields(model, bulk = false) {
  const mode = model?.access || (bulk ? '' : 'unpriced')
  const choices = [...(bulk ? [['', 'Keep current access']] : []), ['unpriced', 'Unpriced'], ['free', 'Free'], ['metered', 'Paid per 1M tokens'], ['paid', 'Paid per request']]
  return `<div class="metric-fields"><label>Model access<select name="access" aria-describedby="token-price-hint">
    ${choices.map(([value, label]) => `<option value="${value}"${mode === value ? ' selected' : ''}>${label}</option>`).join('')}
    </select></label><div id="request-price-field" ${mode === 'paid' ? '' : 'hidden'}>
    ${formField('Credits per paid request', 'requestPrice', `inputmode="decimal" maxlength="13" placeholder="0.0025"
      value="${e(model?.requestPrice ? (model.requestPrice / 1_000_000).toFixed(6).replace(/0+$/, '').replace(/\.$/, '') : '')}"`)}</div></div>
    <p class="subtle" id="token-price-hint" ${mode === 'metered' ? '' : 'hidden'}>Uses the input and output prices below. Credit charges are proportional to tokens used.</p>`
}

function modelDialog(model) {
  if (!model) return
  const fields = formField('Public model ID', 'publicId', `maxlength="320" spellcheck="false" value="${e(model.alias ?? '')}" placeholder="${e(model.key)}"`) +
    formField('Display name', 'name', `maxlength="160" value="${e(model.overrides?.name ?? '')}" placeholder="${e(model.upstream?.name ?? '')}"`) +
    accessFields(model) + `<div class="metric-fields">${metricFields(model)}</div>`
  openDialog('Edit model metadata',
    `Provider model ID <code>${e(model.providerModelId)}</code>. Leave a field blank to use its default. Token limits accept values like <code>128K</code> or <code>1M</code>.`,
    formMarkup('edit-model', fields + `<input type="hidden" name="id" value="${e(model.key)}">`, 'Save values'))
}

function bulkModelDialog() {
  openDialog(`Edit ${numberFormat.format(state.selected.size)} selected models`,
    'Fill in the values you want to change. Leave other fields blank. Token limits accept values like 128K and 1M.',
    formMarkup('edit-selected', accessFields(null, true) + `<div class="metric-fields">${metricFields()}</div>`, 'Apply to selected'))
}

function paymentDialog(order) {
  const payment = order.payment
  const title = e(order.asset) + ' top-up'
  if (!payment?.address) {
    openDialog(title, `Top-up status: ${e(order.status)}.`,
      `<div class="dialog-footer">${button('Done', 'close', { type: 'primary' })}</div>`)
    return
  }
  const code = (label, value) => `<p class="payment-label">${label}</p><div class="code-line"><code>${e(value)}</code>
    ${iconButton('Copy ' + label.toLowerCase(), 'copy', 'copy', `data-value="${e(value)}"`)}</div>`
  openDialog(title,
    `Send exactly the displayed ${e(payment.asset)} amount on ${e(payment.network)}. Allat adds ${credits(order.amount)} credits after confirmation.` +
    (payment.asset === 'LTC' ? ' Use a standard Litecoin transfer. Lave Pay does not accept MWEB transfers.' : ''),
    `<p class="payment-label">${paymentMethodLabel(order)}</p>` +
    code('Exact amount', payment.amount) + code('Recipient address', payment.address) +
    `<p class="dialog-body">${payment.status === 'confirming' ? 'Transfer detected. Awaiting network confirmations.' :
      'Invoice expires ' + e(new Date(payment.expires).toLocaleString()) + '.'}</p>
      <div class="dialog-footer">${button('Check payment', 'check-topup', { type: 'primary', attrs: `data-id="${e(order.id)}"` })}${button('Done', 'close')}</div>`)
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
    'revoke-promo': ['Revoke promo code?', 'Members can no longer redeem this code. Previously added credits stay in their balances.', 'Revoke promo code'],
    'remove-provider': ['Remove provider?', 'This provider’s models will be removed from the catalog and stop routing.', 'Remove provider']
  }
  const [title, description, submit] = details[kind]
  openDialog(title, description, formMarkup(kind, `<input type="hidden" name="id" value="${e(id)}">`, submit))
}

const removalPaths = { 'revoke-key': 'keys', 'revoke-invite': 'invites', 'revoke-promo': 'promos', 'remove-provider': 'providers' }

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
      state.models = []
      state.selected.clear()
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
    if (operation === 'create-topup') {
      const attempt = body.amount + ':' + body.method
      if (form.dataset.attempt && form.dataset.attempt !== attempt) {
        body.id = crypto.randomUUID()
        form.elements.id.value = body.id
      }
      form.dataset.attempt = attempt
      const result = await api('topups', 'POST', body)
      paymentDialog(result.topup)
      return await load()
    }
    if (operation === 'create-promo') {
      const { secret } = await api('promos', 'POST', body)
      openDialog('Promo code created', 'Copy this code to share it with members.',
        `<div class="code-line"><code>${e(secret)}</code>${iconButton('Copy promo code', 'copy', 'copy', `data-value="${e(secret)}"`)}</div>
        <div class="dialog-footer">${button('Done', 'close', { type: 'primary' })}</div>`)
      return await load()
    }
    if (operation === 'redeem-promo') {
      const { amount } = await api('promos/redeem', 'POST', body)
      flash(`Added ${credits(amount)} credits`)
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
      const { id, ...overrides } = body
      await api('models/' + encodeURIComponent(id), 'PATCH', overrides)
      flash('Model metadata saved')
    }
    if (operation === 'edit-selected') {
      const { count } = await api('models', 'PATCH', { ids: [...state.selected], ...body })
      state.selected.clear()
      flash(`Updated ${count} ${count === 1 ? 'model' : 'models'}`)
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
      Object.assign(state, { user: null, models: [], keys: [], providers: [], invites: [], wallet: null, company: '', search: '' })
      state.selected.clear()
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
    if (action === 'toggle-registration') {
      target.disabled = true
      try {
        const { registrationOpen } = await api('invite-registration', 'PATCH', { open: !state.registrationOpen })
        state.registrationOpen = registrationOpen
        flash(registrationOpen ? 'Invite registration opened' : 'Invite registration closed')
        await load()
      } finally { target.disabled = false }
    }
    if (action === 'create-promo') {
      openDialog('Create a promo code', 'Each member can redeem the code once, up to the total redemption limit.',
        formMarkup(action, formField('Promo name', 'label', 'required maxlength="80"') +
          formField('Credits per redemption', 'amount', 'required inputmode="decimal" placeholder="5.00"') +
          formField('Total redemptions', 'maxUses', 'required type="number" min="1" max="10000" value="1"'), 'Create promo code'))
    }
    if (action === 'redeem-promo') {
      openDialog('Redeem a promo code', 'Credits are added to your Allat balance.',
        formMarkup(action, formField('Promo code', 'code', 'required maxlength="100" autocomplete="off" spellcheck="false"'), 'Redeem'))
    }
    if (action === 'create-key' || action === 'create-invite') {
      const key = action === 'create-key'
      openDialog(key ? 'Create an API key' : 'Create an invitation',
        key ? 'Choose a name so you can identify this key later.' : 'Generate a single-use code for a new member.',
        formMarkup(action, formField(key ? 'Key name' : 'Invite name', 'label', `required maxlength="80" placeholder="${key ? 'My project' : 'e.g. Alex'}"`), key ? 'Create key' : 'Create invite'))
    }
    if (action === 'add-provider') providerDialog()
    if (action === 'connect-runner') providerDialog(null, true)
    if (action === 'edit-provider') providerDialog(state.providers.find(provider => provider.id === id))
    if (action === 'edit-model') modelDialog(state.models.find(model => model.key === id))
    if (action === 'toggle-model-visibility') {
      const model = state.models.find(model => model.key === id)
      if (!model) return
      target.disabled = true
      try {
        const { hidden } = await api('model-visibility', 'PATCH', { id, hidden: !model.hidden })
        flash(hidden ? 'Model hidden from catalog' : 'Model visible in catalog')
        await load()
      } finally {
        target.disabled = false
      }
    }
    if (action === 'create-topup') {
      const methods = state.wallet?.paymentMethods || []
      const options = methods.map(method => `<option value="${e(method.id)}">${e(method.asset)} · ${e(method.network)}</option>`).join('')
      openDialog('Top up with crypto', 'Choose 1 to 500 credits and a coin and network. Lave Pay quotes the exact crypto amount when it creates the invoice.',
        formMarkup('create-topup', formField('Amount in credits (USD)', 'amount', 'class="topup-control" required type="number" min="1" max="500" step="0.01" placeholder="10.00"') +
          `<label>Coin and network<span class="payment-select">
            <select class="topup-control" name="method" required>${options}</select>
            <span class="payment-icons" data-payment-icons aria-hidden="true">${paymentIcons(methods[0])}</span>
            <span class="payment-chevron" aria-hidden="true">${icon('chevron')}</span>
          </span></label>` +
          `<input type="hidden" name="id" value="${crypto.randomUUID()}">`, 'Create invoice'))
    }
    if (action === 'view-topup' || action === 'check-topup') {
      const order = state.wallet?.topups.find(invoice => invoice.id === id)
      if (action === 'view-topup' && order?.payment?.address) {
        paymentDialog(order)
      } else {
        target.disabled = true
        try {
          const result = await api('topups/' + encodeURIComponent(id.slice(6)) + '/check', 'POST')
          paymentDialog(result.topup)
          await load()
        } finally {
          target.disabled = false
        }
      }
    }
    if (action === 'probe-model') {
      target.disabled = true
      try {
        const { tps } = await api('probe', 'POST', { id })
        flash(tps ? `Probe measured ${speedFormat.format(tps)} tokens per second` : 'No speed sample received. The stream may lack usage data.')
        if (tps != null) await load()
      } finally {
        target.disabled = false
      }
    }
    if (action === 'edit-selected' && state.selected.size) bulkModelDialog()
    if (action === 'clear-selection') {
      state.selected.clear()
      updateModelRows()
    }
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

dialog.addEventListener('change', event => {
  const select = event.target
  if (select.matches('select[name="access"]')) {
    dialog.querySelector('#request-price-field').hidden = select.value !== 'paid'
    dialog.querySelector('#token-price-hint').hidden = select.value !== 'metered'
  }
  if (!select.matches('.payment-select select')) return
  const method = state.wallet?.paymentMethods.find(option => option.id === select.value)
  dialog.querySelector('[data-payment-icons]').innerHTML = paymentIcons(method)
})

function updateModelRows() {
  document.querySelector('#model-rows').innerHTML = modelRows()
  document.querySelector('#model-count').textContent = modelCount()
  updateSelection()
}

function updateSelection() {
  const all = document.querySelector('#select-visible')
  if (!all) return
  const visible = [...document.querySelectorAll('[data-select-model]')]
  const selected = visible.filter(input => state.selected.has(input.dataset.selectModel)).length
  all.disabled = !visible.length
  all.checked = visible.length > 0 && selected === visible.length
  all.indeterminate = selected > 0 && !all.checked
  document.querySelector('#bulk-toolbar').hidden = !state.selected.size
  document.querySelector('#selection-count').textContent = `${numberFormat.format(state.selected.size)} selected`
}

app.addEventListener('change', event => {
  const { target } = event
  if (target.id === 'select-visible') {
    for (const input of document.querySelectorAll('[data-select-model]')) {
      input.checked = target.checked
      if (input.checked) state.selected.add(input.dataset.selectModel)
      else state.selected.delete(input.dataset.selectModel)
    }
  } else if (target.dataset.selectModel) {
    if (target.checked) state.selected.add(target.dataset.selectModel)
    else state.selected.delete(target.dataset.selectModel)
  } else return
  updateSelection()
})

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
  const centerX = width * (compact ? .84 : .78)
  const centerY = height * .52
  const size = Math.min(height * .61, width * .27)
  const gradient = ctx.createLinearGradient(0, 0, width, height * .7)
  gradient.addColorStop(0, '#30172c')
  gradient.addColorStop(.46, '#46213f')
  gradient.addColorStop(1, '#743051')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, width, height)
  const halo = ctx.createRadialGradient(centerX, centerY, 2, centerX, centerY, size * 1.9)
  halo.addColorStop(0, 'rgba(213,96,154,.56)')
  halo.addColorStop(.54, 'rgba(174,73,130,.19)')
  halo.addColorStop(1, 'rgba(104,47,89,0)')
  ctx.fillStyle = halo
  ctx.fillRect(0, 0, width, height)
  ctx.globalAlpha = compact ? .47 : 1

  function circle(x, y, radius) {
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, Math.PI * 2)
  }

  for (let i = 0; i < 73; i++) {
    const x = width * .44 + ((i * 67.73) % (width * .56))
    const y = 8 + ((i * 39.97) % (height - 16))
    ctx.fillStyle = i % 11 === 0 ? '#ceeeea' : i % 5 === 0 ? '#d88db2' : '#f7bae344'
    circle(x, y, i % 11 === 0 ? 1.35 : .65)
    ctx.fill()
  }

  ctx.save()
  ctx.translate(centerX, centerY)
  ctx.rotate(-.36)
  for (let i = 0; i < 6; i++) {
    const rx = size * (.57 + i * .17)
    const ry = size * (.24 + i * .08)
    ctx.strokeStyle = i % 2 === 0 ? '#f0a8d052' : '#9debd550'
    ctx.lineWidth = i === 5 ? 1 : .7
    ctx.beginPath()
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.restore()

  const satellites = [
    [-1.13, -.41, .065, '#d4fff2', '#55a996'],
    [-.96, .38, .090, '#ffe1eb', '#aa527f'],
    [.89, -.48, .090, '#ffd7e6', '#bd5785'],
    [1.08, .27, .067, '#c6fff6', '#479b9a']
  ]
  for (const [x, y, , light] of satellites) {
    const sx = centerX + x * size
    const sy = centerY + y * size
    const trail = ctx.createLinearGradient(sx, sy, centerX, centerY)
    trail.addColorStop(0, light + 'a8')
    trail.addColorStop(1, '#fca6ce28')
    ctx.strokeStyle = trail
    ctx.lineWidth = 1.25
    ctx.beginPath()
    ctx.moveTo(sx, sy)
    ctx.quadraticCurveTo(centerX + x * size * .5, centerY + (y + Math.sign(x) * .37) * size, centerX, centerY)
    ctx.stroke()
  }

  function planet(x, y, radius, light, edge, main = false) {
    const sphere = ctx.createRadialGradient(x - radius * .47, y - radius * .51, 1, x, y, radius)
    sphere.addColorStop(0, light)
    sphere.addColorStop(.45, main ? '#d979ae' : edge)
    sphere.addColorStop(.82, main ? '#793467' : '#794265')
    sphere.addColorStop(.97, main ? '#4b3757' : '#523956')
    sphere.addColorStop(1, main ? '#a3e4d5' : edge)
    ctx.fillStyle = sphere
    ctx.shadowBlur = main ? 29 : 13
    ctx.shadowColor = edge
    circle(x, y, radius)
    ctx.fill()
    ctx.shadowBlur = 0
  }

  for (const [x, y, radius, light, edge] of satellites) {
    planet(centerX + x * size, centerY + y * size, radius * size, light, edge)
  }
  const radius = size * .38
  planet(centerX, centerY, radius, '#ffe6f0', '#f3a0cb', true)

  ctx.save()
  circle(centerX, centerY, radius - 1)
  ctx.clip()
  ctx.translate(centerX, centerY)
  ctx.rotate(-.36)
  for (let i = 0; i < 7; i++) {
    const y = radius * (-.61 + i * .2)
    ctx.strokeStyle = i % 2 === 0 ? '#fcd1e546' : '#ffddf024'
    ctx.lineWidth = i % 3 === 0 ? 2 : 1
    ctx.beginPath()
    ctx.moveTo(-radius * 1.2, y - 5)
    ctx.bezierCurveTo(-radius * .3, y + 12, radius * .28, y - 8, radius * 1.2, y + 6)
    ctx.stroke()
  }
  ctx.restore()

  ctx.save()
  ctx.translate(centerX, centerY)
  ctx.strokeStyle = '#f1fff9'
  ctx.shadowColor = '#a4f9ed'
  ctx.shadowBlur = 10
  ctx.lineWidth = Math.max(1.2, radius * .046)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  const unit = radius * .13
  ctx.beginPath()
  ctx.moveTo(-unit * 2, -unit)
  ctx.lineTo(-unit * 3.6, 0)
  ctx.lineTo(-unit * 2, unit)
  ctx.moveTo(unit * 2, -unit)
  ctx.lineTo(unit * 3.6, 0)
  ctx.lineTo(unit * 2, unit)
  ctx.moveTo(unit * .67, -unit * 1.45)
  ctx.lineTo(-unit * .67, unit * 1.45)
  ctx.stroke()
  ctx.restore()

  for (const [x, y, length, color] of [[.57, -.62, 6, '#b7f8ed'], [-.7, .61, 5, '#ffbae0'], [1.27, -.21, 4, '#f6b2d1']]) {
    const sx = centerX + x * size
    const sy = centerY + y * size
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.moveTo(sx, sy - length)
    ctx.quadraticCurveTo(sx + 1, sy - 1, sx + length, sy)
    ctx.quadraticCurveTo(sx + 1, sy + 1, sx, sy + length)
    ctx.quadraticCurveTo(sx - 1, sy + 1, sx - length, sy)
    ctx.quadraticCurveTo(sx - 1, sy - 1, sx, sy - length)
    ctx.fill()
  }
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
