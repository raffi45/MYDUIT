import { supabase } from './supabase'
import { TZ } from './constants'

function check({ data, error }) {
  if (error) throw new Error(error.message || 'Terjadi kesalahan pada server')
  return data
}

export async function fetchAccounts() {
  return check(await supabase.from('accounts').select('*').order('sort_order').order('created_at'))
}

export async function fetchSettings() {
  return check(await supabase.from('weekly_settings').select('*').eq('id', 1).maybeSingle())
}

export async function fetchBudget() {
  const rows = check(await supabase.rpc('get_weekly_budget', { p_tz: TZ, p_ref: new Date().toISOString() }))
  return Array.isArray(rows) ? rows[0] || null : rows
}

/**
 * Ambil transaksi dengan filter. Tanpa `limit`, otomatis paginasi per 1000
 * baris (batas default PostgREST) sehingga semua data terbawa.
 */
export async function fetchTransactions({ from, to, accountId, type, category, limit } = {}) {
  const pageSize = 1000
  let page = 0
  let all = []
  for (;;) {
    let q = supabase
      .from('transactions')
      .select('*')
      .order('occurred_at', { ascending: false })
      .order('created_at', { ascending: false })
    if (from) q = q.gte('occurred_at', from.toISOString())
    if (to) q = q.lt('occurred_at', to.toISOString())
    if (accountId) q = q.or(`account_id.eq.${accountId},to_account_id.eq.${accountId}`)
    if (type) q = q.eq('type', type)
    if (category) q = q.eq('category', category)
    q = limit ? q.limit(limit) : q.range(page * pageSize, page * pageSize + pageSize - 1)

    const data = check(await q)
    all = all.concat(data)
    if (limit || data.length < pageSize) break
    page += 1
  }
  return all
}

/** Insert (id null) atau update transaksi secara atomik lewat RPC. */
export async function saveTransaction(tx) {
  return check(
    await supabase.rpc('save_transaction', {
      p_id: tx.id || null,
      p_type: tx.type,
      p_amount: tx.amount,
      p_account_id: tx.account_id,
      p_to_account_id: tx.type === 'transfer' ? tx.to_account_id : null,
      p_admin_fee: tx.type === 'transfer' ? tx.admin_fee || 0 : 0,
      p_category: tx.category,
      p_note: tx.note || null,
      p_occurred_at: tx.occurred_at,
    }),
  )
}

export async function deleteTransaction(id) {
  return check(await supabase.rpc('delete_transaction', { p_id: id }))
}

export async function updateAccount(id, { name, color, initial_balance }) {
  return check(
    await supabase.rpc('update_account', {
      p_id: id,
      p_name: name,
      p_color: color,
      p_initial_balance: initial_balance,
    }),
  )
}

export async function createAccount({ name, code, color, initial_balance }) {
  return check(
    await supabase.rpc('create_account', {
      p_name: name,
      p_code: code,
      p_color: color,
      p_initial_balance: initial_balance,
    }),
  )
}

export async function deleteAccount(id) {
  return check(await supabase.rpc('delete_account', { p_id: id }))
}

export async function updateWeeklyLimit(limit) {
  return check(await supabase.rpc('update_weekly_limit', { p_limit: limit, p_tz: TZ }))
}

export async function resetRollover() {
  return check(await supabase.rpc('reset_rollover', { p_tz: TZ }))
}

export async function recalculateBalances() {
  return check(await supabase.rpc('recalculate_balances'))
}
