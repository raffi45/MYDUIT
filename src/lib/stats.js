import { EXPENSE_CATEGORIES } from './constants'

export const sumBy = (txs, pred) => txs.reduce((s, t) => (pred(t) ? s + Number(t.amount) : s), 0)

/** Data donut pengeluaran per kategori (urutan tetap sesuai daftar kategori). */
export function expenseByCategory(txs) {
  return EXPENSE_CATEGORIES.map((c) => ({
    key: c.code,
    label: c.code === c.label ? c.label : `${c.code} (${c.label})`,
    color: c.color,
    emoji: c.emoji,
    value: sumBy(txs, (t) => t.type === 'expense' && t.category === c.code),
  }))
}
