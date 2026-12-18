export const EXPENSE_CATEGORIES = [
  { code: 'MMP', label: 'Makan Minum Pokok', color: '#f97316', emoji: '🍚' },
  { code: 'Bensin', label: 'Bensin', color: '#ef4444', emoji: '⛽' },
  { code: 'MMS', label: 'Makan Minum Sunnah', color: '#a855f7', emoji: '☕' },
  { code: 'Listrik', label: 'Listrik', color: '#eab308', emoji: '⚡' },
  { code: 'Lainnya', label: 'Lainnya', color: '#64748b', emoji: '📦' },
]

export const INCOME_CATEGORIES = [
  { code: 'Gaji', label: 'Gaji', color: '#16a34a', emoji: '💼' },
  { code: 'Lainnya', label: 'Lainnya', color: '#0ea5e9', emoji: '💰' },
]

export const TRANSFER_CATEGORIES = [
  { code: 'Tarik Tunai', label: 'Tarik Tunai', color: '#0f766e', emoji: '🏧' },
  { code: 'Top Up DANA', label: 'Top Up DANA', color: '#0284c7', emoji: '📲' },
  { code: 'Transfer', label: 'Transfer', color: '#6366f1', emoji: '🔁' },
]

export const TYPE_META = {
  expense: { label: 'Pengeluaran' },
  income: { label: 'Pemasukan' },
  transfer: { label: 'Transfer' },
}

export const TYPE_ORDER = ['expense', 'income', 'transfer']

export function categoryMeta(type, code) {
  const list =
    type === 'income' ? INCOME_CATEGORIES : type === 'transfer' ? TRANSFER_CATEGORIES : EXPENSE_CATEGORIES
  return (
    list.find((c) => c.code === code) || {
      code: code || '-',
      label: code || TYPE_META[type]?.label || '-',
      color: '#64748b',
      emoji: type === 'transfer' ? '🔁' : '•',
    }
  )
}

/** Kategori transfer diturunkan otomatis dari rekening asal/tujuan. */
export function transferCategory(fromAcc, toAcc) {
  if (fromAcc?.code === 'BRI' && toAcc?.code === 'CASH') return 'Tarik Tunai'
  if (fromAcc?.code === 'BRI' && toAcc?.code === 'DANA') return 'Top Up DANA'
  return 'Transfer'
}

export const TZ = (() => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Jakarta'
  } catch {
    return 'Asia/Jakarta'
  }
})()
