import { randomUUID } from 'node:crypto'
import { HttpError } from './http-error.js'

export function creditUnits(value) {
  const match = typeof value === 'string' && value.trim().match(/^(\d{1,5})(?:\.(\d{1,6}))?$/)
  if (!match) return null
  return Number(match[1]) * 1_000_000 + Number((match[2] || '').padEnd(6, '0'))
}

export async function walletBalance(connection, id) {
  const { balance } = await connection.get(`SELECT
    COALESCE((SELECT SUM(amount) FROM wallet_entries WHERE user_id = ?), 0) -
    COALESCE((SELECT SUM(amount) FROM wallet_holds WHERE user_id = ? AND expires > ?), 0) AS balance`,
  id, id, Date.now())
  return Number(balance)
}

export function holdFunds(db, userId, amount) {
  return db.transaction('wallet:' + userId, async connection => {
    await connection.run('DELETE FROM wallet_holds WHERE user_id = ? AND expires <= ?', userId, Date.now())
    if (await walletBalance(connection, userId) < amount) throw new HttpError(402, 'Insufficient balance. Top up under Balance in Allat.')
    const id = randomUUID()
    await connection.run('INSERT INTO wallet_holds VALUES (?, ?, ?, ?)', id, userId, amount, Date.now() + 360_000)
    return id
  })
}

export function captureFunds(db, userId, hold, model, actualAmount) {
  return db.transaction('wallet:' + userId, async connection => {
    const row = await connection.get('SELECT amount FROM wallet_holds WHERE id = ? AND user_id = ? AND expires > ?', hold, userId, Date.now())
    if (!row) throw new HttpError(503, 'The balance authorization expired.')
    await connection.run('DELETE FROM wallet_holds WHERE id = ?', hold)
    const amount = actualAmount ?? row.amount
    if (amount) await addEntry(connection, 'request:' + hold, userId, -amount, model)
  })
}

export function addEntry(connection, id, userId, amount, label) {
  return connection.run('INSERT INTO wallet_entries VALUES (?, ?, ?, ?, ?)', id, userId, amount, label, Date.now())
}
