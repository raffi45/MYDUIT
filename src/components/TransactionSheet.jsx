import { useEffect, useState } from 'react'
import AmountInput from './AmountInput'
import { IconTrash, IconX } from './Icons'
import { useFinance } from '../context/FinanceContext'
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, TYPE_META, TYPE_ORDER, transferCategory } from '../lib/constants'
import { addDays, fromInputValue, inRange, parseDateOnly, startOfWeek, toInputValue } from '../lib/dates'
import { rupiah } from '../lib/format'
import { deleteTransaction, saveTransaction } from '../lib/api'

const DEFAULT_CATEGORY = { expense: 'MMP', income: 'Gaji', transfer: 'Transfer' }

function buildInitial(initial, ids) {
  const tx = initial?.tx
  if (tx) {
    return {
      type: tx.type,
      amount: Number(tx.amount),
      accountId: tx.account_id,
      toAccountId: tx.to_account_id || (tx.account_id === ids.cash ? ids.bri : ids.cash),
      category: tx.category || DEFAULT_CATEGORY[tx.type],
      fee: Number(tx.admin_fee) || 0,
      note: tx.note || '',
      when: toInputValue(tx.occurred_at),
    }
  }
  const type = initial?.preset ? 'transfer' : initial?.type || 'expense'
  return {
    type,
    amount: 0,
    accountId: ids.bri,
    toAccountId: initial?.preset === 'topup' ? ids.dana : ids.cash,
    category: DEFAULT_CATEGORY[type],
    fee: 0,
    note: '',
    when: toInputValue(new Date()),
  }
}

export default function TransactionSheet({ initial, onClose }) {
  const { accounts, accountMap, accountByCode, budget, notify, reloadAll } = useFinance()
  const tx0 = initial?.tx || null
  const editing = Boolean(tx0)

  const ids = {
    bri: accountByCode.BRI?.id || accounts[0]?.id || '',
    dana: accountByCode.DANA?.id || accounts[1]?.id || '',
    cash: accountByCode.CASH?.id || accounts[2]?.id || '',
  }

  const [form, setForm] = useState(() => buildInitial(initial, ids))
  const [saving, setSaving] = useState(false)
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))

  // Kunci scroll halaman di belakang sheet (iOS Safari).
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [onClose])

  const changeType = (type) => {
    setForm((f) => {
      const keepCat =
        (type === 'expense' && EXPENSE_CATEGORIES.some((c) => c.code === f.category)) ||
        (type === 'income' && INCOME_CATEGORIES.some((c) => c.code === f.category))
      let toAccountId = f.toAccountId
      if (type === 'transfer' && (!toAccountId || toAccountId === f.accountId)) {
        toAccountId = accounts.find((a) => a.id !== f.accountId)?.id || ''
      }
      return { ...f, type, category: keepCat ? f.category : DEFAULT_CATEGORY[type], toAccountId, fee: type === 'transfer' ? f.fee : 0 }
    })
  }

  const applyShortcut = (fromCode, toCode) => {
    set({ accountId: accountByCode[fromCode]?.id || '', toAccountId: accountByCode[toCode]?.id || '' })
  }

  const fromAcc = accountMap[form.accountId]
  const toAcc = accountMap[form.toAccountId]
  const isTarik = fromAcc?.code === 'BRI' && toAcc?.code === 'CASH'
  const isTopUp = fromAcc?.code === 'BRI' && toAcc?.code === 'DANA'

  // --- Petunjuk kontekstual ----------------------------------------------
  const needed = form.type === 'expense' ? form.amount : form.type === 'transfer' ? form.amount + form.fee : 0
  let balanceAfter = fromAcc ? Number(fromAcc.current_balance) - needed : 0
  if (editing && tx0.account_id === form.accountId) {
    // kembalikan efek lama sebelum menghitung
    if (tx0.type === 'expense') balanceAfter += Number(tx0.amount)
    if (tx0.type === 'income') balanceAfter -= Number(tx0.amount)
    if (tx0.type === 'transfer') balanceAfter += Number(tx0.amount) + Number(tx0.admin_fee || 0)
  }
  const showBalanceWarn = needed > 0 && balanceAfter < 0

  let budgetAfter = null
  if (form.type === 'expense' && budget) {
    const ws = budget.week_start ? parseDateOnly(budget.week_start) : startOfWeek(new Date())
    const we = addDays(ws, 7)
    if (inRange(fromInputValue(form.when), ws, we)) {
      budgetAfter = Number(budget.available) - form.amount
      if (editing && tx0.type === 'expense' && inRange(tx0.occurred_at, ws, we)) budgetAfter += Number(tx0.amount)
    }
  }

  // --- Simpan / hapus ------------------------------------------------------
  const submit = async (e) => {
    e.preventDefault()
    if (!form.amount || form.amount <= 0) return notify('Isi nominal terlebih dahulu', 'error')
    if (!form.accountId) return notify('Pilih rekening', 'error')
    if (form.type === 'transfer') {
      if (!form.toAccountId) return notify('Pilih rekening tujuan', 'error')
      if (form.toAccountId === form.accountId) return notify('Rekening asal & tujuan harus berbeda', 'error')
    }
    setSaving(true)
    try {
      await saveTransaction({
        id: tx0?.id,
        type: form.type,
        amount: form.amount,
        account_id: form.accountId,
        to_account_id: form.toAccountId,
        admin_fee: form.fee,
        category: form.type === 'transfer' ? transferCategory(fromAcc, toAcc) : form.category,
        note: form.note.trim(),
        occurred_at: fromInputValue(form.when).toISOString(),
      })
      await reloadAll()
      notify(editing ? 'Transaksi diperbarui' : 'Transaksi tersimpan')
      onClose()
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!window.confirm('Hapus transaksi ini? Saldo rekening akan dikembalikan.')) return
    setSaving(true)
    try {
      await deleteTransaction(tx0.id)
      await reloadAll()
      notify('Transaksi dihapus')
      onClose()
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  const categories = form.type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <form
        className="sheet"
        noValidate
        role="dialog"
        aria-modal="true"
        aria-label={editing ? 'Edit transaksi' : 'Tambah transaksi'}
        onClick={(e) => e.stopPropagation()}
        onSubmit={submit}
      >
        <div className="sheet-handle" aria-hidden />
        <div className="sheet-head">
          <h2>{editing ? 'Edit Transaksi' : 'Tambah Transaksi'}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Tutup">
            <IconX />
          </button>
        </div>

        <div className="segmented segmented-3" role="tablist">
          {TYPE_ORDER.map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={form.type === t}
              className={`seg seg-${t}${form.type === t ? ' active' : ''}`}
              onClick={() => changeType(t)}
            >
              {TYPE_META[t].label}
            </button>
          ))}
        </div>

        <div className="sheet-body">
          <div className="field">
            <span className="field-label">Nominal</span>
            <AmountInput id="tx-amount" value={form.amount} onChange={(v) => set({ amount: v })} ariaLabel="Nominal" />
          </div>

          {form.type === 'transfer' && (
            <div className="field">
              <span className="field-label">Shortcut cepat</span>
              <div className="shortcut-row">
                <button
                  type="button"
                  className={`shortcut${isTarik ? ' active' : ''}`}
                  onClick={() => applyShortcut('BRI', 'CASH')}
                >
                  🏧 Tarik Tunai
                  <small>BRI → Cash</small>
                </button>
                <button
                  type="button"
                  className={`shortcut${isTopUp ? ' active' : ''}`}
                  onClick={() => applyShortcut('BRI', 'DANA')}
                >
                  📲 Top Up DANA
                  <small>BRI → DANA</small>
                </button>
              </div>
            </div>
          )}

          <div className="field">
            <span className="field-label">
              {form.type === 'expense' ? 'Sumber dana' : form.type === 'income' ? 'Masuk ke rekening' : 'Dari rekening'}
            </span>
            <div className="chips">
              {accounts.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  className={`chip acc-chip-btn${form.accountId === a.id ? ' active' : ''}`}
                  style={{ '--acc': a.color }}
                  onClick={() => set({ accountId: a.id })}
                >
                  <span className="chip-dot" />
                  {a.code}
                </button>
              ))}
            </div>
          </div>

          {form.type === 'transfer' && (
            <>
              <div className="field">
                <span className="field-label">Ke rekening</span>
                <div className="chips">
                  {accounts.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      disabled={a.id === form.accountId}
                      className={`chip acc-chip-btn${form.toAccountId === a.id ? ' active' : ''}`}
                      style={{ '--acc': a.color }}
                      onClick={() => set({ toAccountId: a.id })}
                    >
                      <span className="chip-dot" />
                      {a.code}
                    </button>
                  ))}
                </div>
              </div>
              <div className="field">
                <span className="field-label">Biaya admin (opsional)</span>
                <AmountInput id="tx-fee" size="md" value={form.fee} onChange={(v) => set({ fee: v })} ariaLabel="Biaya admin" />
              </div>
            </>
          )}

          {form.type !== 'transfer' && (
            <div className="field">
              <span className="field-label">Kategori</span>
              <div className="chips">
                {categories.map((c) => (
                  <button
                    key={c.code}
                    type="button"
                    className={`chip${form.category === c.code ? ' active' : ''}`}
                    style={{ '--acc': c.color }}
                    onClick={() => set({ category: c.code })}
                    title={c.label}
                  >
                    {c.emoji} {c.code}
                  </button>
                ))}
              </div>
              {form.type === 'expense' && (
                <span className="field-hint">
                  {EXPENSE_CATEGORIES.find((c) => c.code === form.category)?.label}
                </span>
              )}
            </div>
          )}

          <div className="field-row">
            <label className="field">
              <span className="field-label">Tanggal & jam</span>
              <input
                className="input"
                type="datetime-local"
                value={form.when}
                onChange={(e) => set({ when: e.target.value })}
              />
            </label>
          </div>

          <label className="field">
            <span className="field-label">Catatan</span>
            <input
              className="input"
              type="text"
              inputMode="text"
              enterKeyHint="done"
              maxLength={140}
              placeholder="mis. Nasi padang, isi Pertalite…"
              value={form.note}
              onChange={(e) => set({ note: e.target.value })}
            />
          </label>

          {budgetAfter !== null && form.amount > 0 && (
            <div className={`hint ${budgetAfter < 0 ? 'hint-danger' : 'hint-info'}`}>
              Sisa limit minggu ini setelah transaksi: <b>{rupiah(budgetAfter)}</b>
            </div>
          )}
          {form.type === 'transfer' && (
            <div className="hint hint-info">Transfer & biaya admin tidak memotong limit mingguan.</div>
          )}
          {form.type === 'income' && <div className="hint hint-info">Pemasukan tidak memengaruhi limit mingguan.</div>}
          {showBalanceWarn && (
            <div className="hint hint-warn">
              Saldo {fromAcc?.name} akan menjadi <b>{rupiah(balanceAfter)}</b> (minus).
            </div>
          )}
        </div>

        <div className="sheet-foot">
          {editing && (
            <button type="button" className="btn btn-danger-soft" onClick={remove} disabled={saving}>
              <IconTrash width={18} height={18} /> Hapus
            </button>
          )}
          <button type="submit" className="btn btn-primary btn-block" disabled={saving}>
            {saving ? 'Menyimpan…' : editing ? 'Simpan Perubahan' : 'Simpan'}
          </button>
        </div>
      </form>
    </div>
  )
}
