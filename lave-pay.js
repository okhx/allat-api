import { createHmac, timingSafeEqual } from 'node:crypto'
import { HttpError } from './http-error.js'
import { addEntry, creditUnits, walletBalance } from './wallet.js'

const merchantUrl = 'https://laveshka.io/merchant/v1'
const apiKey = process.env.LAVE_PAY_API_KEY
const webhookSecret = process.env.LAVE_PAY_WEBHOOK_SECRET
const merchant = apiKey?.match(/^LAVE-(\d+)-[^\s]+$/)?.[1]
export const paymentsEnabled = Boolean(merchant && webhookSecret)
const statuses = new Set(['active', 'paid', 'expired', 'cancelled', 'refunded'])
const invoiceId = /^inv_[a-zA-Z0-9_-]{8,100}$/
const networks = {
  TRX: { name: 'TRON (TRC-20)', codes: ['TRX', 'TRON', 'TRC20', 'TRC-20'], address: /^T[1-9A-HJ-NP-Za-km-z]{33}$/ },
  BSC: { name: 'BNB Smart Chain (BEP-20)', codes: ['BSC', 'BNB', 'BEP20', 'BEP-20'], address: /^0x[a-fA-F0-9]{40}$/ },
  ETH: { name: 'Ethereum', codes: ['ETH', 'ETHEREUM', 'ERC20', 'ERC-20'], address: /^0x[a-fA-F0-9]{40}$/ },
  GRAM: { name: 'TON', codes: ['GRAM', 'TON'], address: /^(?:[a-zA-Z0-9_-]{48}|(?:-1|0):[a-fA-F0-9]{64})$/ },
  SOL: { name: 'Solana', codes: ['SOL', 'SOLANA'], address: /^[1-9A-HJ-NP-Za-km-z]{32,44}$/ },
  LTC: { name: 'Litecoin', codes: ['LTC', 'LITECOIN'], address: /^(?:ltc1[023456789acdefghjklmnpqrstuvwxyz]{11,87}|[LM][1-9A-HJ-NP-Za-km-z]{25,34})$/i }
}
const methods = new Map([
  ['USDT', 'TRX'], ['USDT', 'BSC'], ['USDT', 'ETH'], ['USDT', 'GRAM'], ['USDT', 'SOL'],
  ['GRAM', 'GRAM'], ['TRX', 'TRX'], ['SOL', 'SOL'], ['BNB', 'BSC'], ['ETH', 'ETH'], ['LTC', 'LTC']
].map(([asset, network]) => [asset + ':' + network, { asset, network, ...networks[network] }]))
const legacyMethod = methods.get('USDT:TRX')
const validCoinAmount = value => typeof value === 'string' && /^\d{1,18}(?:\.\d{1,18})?$/.test(value) && /[1-9]/.test(value)

function orderMethod(row) {
  const code = JSON.parse(row.payment).methodCode
  return code ? { code, currency: 'USD', ...methods.get(code) } : { code: null, currency: 'USDT', ...legacyMethod }
}

function requirePayments() {
  if (!paymentsEnabled) throw new HttpError(503, 'Crypto top-ups are unavailable.')
}

async function requestInvoice(path, body) {
  requirePayments()
  let response
  let result
  try {
    response = await fetch(merchantUrl + path, {
      method: body ? 'POST' : 'GET',
      headers: { 'X-Api-Key': apiKey, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      redirect: 'error',
      signal: AbortSignal.timeout(12_000)
    })
    result = await response.json()
  } catch {
    // A retry uses the same local order ID.
  }
  if (response?.ok && result?.ok === true && result.data && typeof result.data === 'object') return result.data
  if (body && response?.status === 422) {
    const minimum = result?.error?.details?.minimum
    const amount = typeof minimum === 'number' ? String(minimum) : minimum
    const message = validCoinAmount(amount) ? `Lave Pay requires a minimum transfer of ${amount} ${body.method.asset} on this network.` :
      'Lave Pay rejected this amount or payment method. Try a different amount or network.'
    throw new HttpError(422, message)
  }
  throw new HttpError(502, 'Lave Pay could not confirm the invoice. Retry this top-up from your balance page.')
}

function publicTopup(row) {
  const method = orderMethod(row)
  return {
    id: row.id, amount: row.amount, status: row.status, created: row.created,
    asset: method.asset, network: method.name, networkCode: method.network,
    ...(row.status === 'active' ? { payment: { ...JSON.parse(row.payment), asset: method.asset } } : {})
  }
}

export async function walletPage(db, userId) {
  const [balance, invoices, ledger] = await Promise.all([
    walletBalance(db, userId),
    db.all('SELECT * FROM topups WHERE user_id = ? ORDER BY created DESC LIMIT 30', userId),
    db.all('SELECT amount, label, created FROM wallet_entries WHERE user_id = ? ORDER BY created DESC LIMIT 30', userId)
  ])
  const paymentMethods = paymentsEnabled ? [...methods].map(([id, { asset, name, network }]) => ({
    id, asset, network: name, networkCode: network
  })) : []
  return { balance, topups: invoices.map(publicTopup), ledger, paymentsEnabled, paymentMethods }
}

function validateInvoice(row, invoice) {
  const method = orderMethod(row)
  if (!invoiceId.test(invoice?.id || '') || String(invoice.merchant_id) !== merchant || !statuses.has(invoice.status) ||
    invoice.order_id !== row.id || (row.provider_id && row.provider_id !== invoice.id) ||
    invoice.currency !== method.currency || creditUnits(invoice.face_amount) !== row.amount ||
    invoice.method?.asset !== method.asset || !method.codes.includes(invoice.method?.network)) {
    throw new HttpError(502, 'Lave Pay returned invoice details that do not match this top-up.')
  }
}

async function syncInvoice(db, order, invoice, eventId) {
  validateInvoice(order, invoice)
  const method = orderMethod(order)
  const source = invoice.payment
  const payment = { methodCode: method.code }
  if (invoice.status === 'active') {
    if (source?.asset !== method.asset || !method.codes.includes(source.network) ||
      typeof source.address !== 'string' || !method.address.test(source.address) ||
      !validCoinAmount(source.amount) || !Number.isFinite(Date.parse(source.expires_at || invoice.expires_at))) {
      throw new HttpError(502, 'Lave Pay returned invalid transfer details.')
    }
    Object.assign(payment, { address: source.address, amount: source.amount, network: method.name,
      expires: source.expires_at || invoice.expires_at, status: source.status === 'confirming' ? 'confirming' : 'waiting' })
  }
  return db.transaction('wallet:' + order.user_id, async connection => {
    const current = await connection.get('SELECT * FROM topups WHERE id = ?', order.id)
    validateInvoice(current, invoice)
    if (eventId && !await connection.run('INSERT INTO payment_events VALUES (?) ON CONFLICT DO NOTHING', eventId)) return publicTopup(current)
    const status = invoice.status
    if (current.status === 'refunded' || (current.status === 'paid' && status !== 'refunded') ||
      (['cancelled', 'expired'].includes(current.status) && status === 'active')) return publicTopup(current)
    if (status === 'paid') await addEntry(connection, 'topup:' + order.id, order.user_id, order.amount, 'Crypto top-up')
    if (status === 'refunded' && current.status === 'paid') await addEntry(connection, 'refund:' + order.id, order.user_id, -order.amount, 'Crypto top-up reversed')
    await connection.run('UPDATE topups SET provider_id = ?, status = ?, payment = ? WHERE id = ?', invoice.id, status, JSON.stringify(payment), order.id)
    return publicTopup({ ...current, status, payment: JSON.stringify(payment) })
  })
}

export async function topup(db, userId, id, amountText, methodCode) {
  requirePayments()
  if (typeof id !== 'string' || !/^[a-f0-9-]{36}$/i.test(id)) throw new HttpError(400, 'Invalid top-up reference.')
  const orderId = 'allat-' + id.toLowerCase()
  if (amountText !== undefined) {
    const amount = creditUnits(amountText)
    if (!amount || amount % 10_000 !== 0 || amount < 1_000_000 || amount > 500_000_000) {
      throw new HttpError(400, 'Enter between 1.00 and 500.00 credits with up to two decimal places.')
    }
    if (methodCode !== undefined && !methods.has(methodCode)) throw new HttpError(400, 'Choose a supported coin and network.')
    await db.run('INSERT INTO topups (id, user_id, amount, payment, created) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING',
      orderId, userId, amount, JSON.stringify({ methodCode: methodCode ?? null }), Date.now())
  }
  const order = await db.get('SELECT * FROM topups WHERE id = ? AND user_id = ?', orderId, userId)
  if (!order) throw new HttpError(404, 'Top-up not found.')
  const method = orderMethod(order)
  if (amountText !== undefined && (order.amount !== creditUnits(amountText) || method.code !== (methodCode ?? null))) {
    throw new HttpError(409, 'This top-up already has a different amount or payment method.')
  }
  if (['refunded', 'cancelled', 'expired', 'failed'].includes(order.status)) return publicTopup(order)
  let invoice
  if (order.provider_id) {
    invoice = await requestInvoice('/invoices/' + encodeURIComponent(order.provider_id))
  } else {
    try {
      invoice = await requestInvoice('/invoices', { order_id: order.id, amount: (order.amount / 1_000_000).toFixed(2),
        currency: method.currency, accept: [method.asset], method: { asset: method.asset, network: method.network },
        description: 'Allat API credits', ttl: 1800 })
    } catch (error) {
      if (error.status === 422) await db.run("UPDATE topups SET status = 'failed' WHERE id = ? AND status = 'creating' AND provider_id IS NULL", order.id)
      throw error
    }
  }
  return syncInvoice(db, order, invoice)
}

export async function laveWebhook(db, headers, bytes) {
  requirePayments()
  const timestamp = headers['x-lavepay-timestamp']
  const signature = headers['x-lavepay-signature']
  if (!/^\d{10}$/.test(timestamp) || Math.abs(Date.now() / 1000 - Number(timestamp)) > 300 ||
    typeof signature !== 'string' || !/^v1=[a-f0-9]{64}$/i.test(signature)) {
    throw new HttpError(401, 'Invalid webhook signature.')
  }
  const expected = createHmac('sha256', webhookSecret).update(timestamp + '.').update(bytes).digest()
  if (!timingSafeEqual(expected, Buffer.from(signature.slice(3), 'hex'))) throw new HttpError(401, 'Invalid webhook signature.')
  let event
  try { event = JSON.parse(bytes.toString('utf8')) } catch { throw new HttpError(400, 'Invalid webhook payload.') }
  if (String(event?.merchant_id) !== merchant || typeof event?.id !== 'string' || !/^evt_[a-z0-9_-]{1,100}$/i.test(event.id)) {
    throw new HttpError(400, 'Invalid webhook payload.')
  }
  if (!['invoice.paid', 'invoice.expired', 'invoice.cancelled', 'invoice.refunded'].includes(event.type)) return
  if (!/^allat-[a-f0-9-]{36}$/.test(event.data?.order_id || '')) return
  if (event.type !== 'invoice.' + event.data?.status) throw new HttpError(400, 'Invalid invoice event.')
  const order = await db.get('SELECT * FROM topups WHERE id = ?', event.data.order_id)
  if (order) await syncInvoice(db, order, event.data, event.id)
}
