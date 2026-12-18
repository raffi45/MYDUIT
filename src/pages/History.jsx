import { useEffect, useMemo, useState } from 'react'
import Header from '../components/Header'
import Money from '../components/Money'
import TransactionItem from '../components/TransactionItem'
import { IconChevronLeft, IconChevronRight, IconDownload, IconSearch, IconX } from '../components/Icons'
import { useFinance } from '../context/FinanceContext'
import { fetchTransactions } from '../lib/api'
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  TRANSFER_CATEGORIES,
  TYPE_META,
  TYPE_ORDER,
  categoryMeta,
} from '../lib/constants'
import { addDays, addMonths, dateKey, fmtMonth, fmtWeekRange, relativeDayLabel, startOfMonth, startOfWeek } from '../lib/dates'
import { exportCSV, exportExcel } from '../lib/export'
import { sumBy } from '../lib/stats'

function categoryOptions(type) {
  if (type === 'expense') return EXPENSE_CATEGORIES
  if (type === 'income') return INCOME_CATEGORIES
  if (type === 'transfer') return TRANSFER_CATEGORIES
  const seen = new Set()
  return [...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES, ...TRANSFER_CATEGORIES].filter((c) =>
    seen.has(c.code) ? false : seen.add(c.code),
  )
}

export default function History({ params }) {
  const { accounts, accountMap, version, openEditor, notify } = useFinance()
  const [mode, setMode] = useState('month') // month | week | all
  const [anchor, setAnchor] = useState(() => new Date())
  const [accountId, setAccountId] = useState(params?.accountId || '')
  const [type, setType] = useState('')
  const [category, setCategory] = useState('')
  const [search, setSearch] = useState('')
  const [txs, setTxs] = useState([])
  const [loading, setLoading] = useState(true)
  const [exporting, setExporting] = useState(false)

  const range = useMemo(() => {
    if (mode === 'month') return { from: startOfMonth(anchor), to: addMonths(anchor, 1), label: fmtMonth(anchor) }
    if (mode === 'week') {
      const ws = startOfWeek(anchor)
      return { from: ws, to: addDays(ws, 7), label: fmtWeekRange(ws) }
    }
    return { from: null, to: null, label: 'Semua waktu' }
  }, [mode, anchor])

  useEffect(() => {
    let alive = true
    setLoading(true)
    fetchTransactions({ from: range.from, to: range.to, accountId, type, category })
      .then((list) => alive && setTxs(list))
      .catch((e) => notify(e.message, 'error'))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [range, accountId, type, category, version, notify])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return txs
    return txs.filter((t) => {
      const meta = categoryMeta(t.type, t.category)
      const hay = [
        t.note,
        t.category,
        meta.label,
        TYPE_META[t.type]?.label,
        accountMap[t.account_id]?.name,
        accountMap[t.to_account_id]?.name,
        String(t.amount),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      return hay.includes(q)
    })
  }, [txs, search, accountMap])

  const groups = useMemo(() => {
    const map = new Map()
    for (const t of filtered) {
      const k = dateKey(t.occurred_at)
      if (!map.has(k)) map.set(k, { key: k, date: t.occurred_at, items: [] })
      map.get(k).items.push(t)
    }
    return [...map.values()]
  }, [filtered])

  const totals = useMemo(
    () => ({
      income: sumBy(filtered, (t) => t.type === 'income'),
      expense: sumBy(filtered, (t) => t.type === 'expense'),
      fee: filtered.reduce((s, t) => s + Number(t.admin_fee || 0), 0),
    }),
    [filtered],
  )

  const shift = (dir) => setAnchor((a) => (mode === 'month' ? addMonths(a, dir) : addDays(a, 7 * dir)))

  const doExport = async (kind) => {
    if (!filtered.length) return notify('Tidak ada data untuk diekspor', 'error')
    const slug = range.label.replace(/[^\w]+/g, '_').replace(/^_|_$/g, '').toLowerCase()
    setExporting(true)
    try {
      if (kind === 'csv') exportCSV(filtered, accountMap, `transaksi_${slug}.csv`)
      else await exportExcel(filtered, accountMap, `transaksi_${slug}.xlsx`)
    } catch (e) {
      notify(e.message, 'error')
    } finally {
      setExporting(false)
    }
  }

  const hasFilter = accountId || type || category || search

  return (
    <>
      <Header
        title="Riwayat"
        subtitle={`${filtered.length} transaksi`}
        right={
          <>
            <button type="button" className="pill-btn" disabled={exporting} onClick={() => doExport('csv')}>
              <IconDownload width={16} height={16} /> CSV
            </button>
            <button type="button" className="pill-btn" disabled={exporting} onClick={() => doExport('xlsx')}>
              <IconDownload width={16} height={16} /> Excel
            </button>
          </>
        }
      />
      <div className="page">
        <div className="segmented segmented-3">
          {[
            ['month', 'Bulan'],
            ['week', 'Minggu'],
            ['all', 'Semua'],
          ].map(([k, label]) => (
            <button
              key={k}
              type="button"
              className={`seg${mode === k ? ' active' : ''}`}
              onClick={() => {
                setMode(k)
                setAnchor(new Date())
              }}
            >
              {label}
            </button>
          ))}
        </div>

        {mode !== 'all' && (
          <div className="period-nav">
            <button type="button" className="icon-btn" onClick={() => shift(-1)} aria-label="Sebelumnya">
              <IconChevronLeft />
            </button>
            <strong>{range.label}</strong>
            <button type="button" className="icon-btn" onClick={() => shift(1)} aria-label="Berikutnya">
              <IconChevronRight />
            </button>
          </div>
        )}

        <div className="search">
          <IconSearch width={18} height={18} />
          <input
            type="search"
            inputMode="search"
            enterKeyHint="search"
            placeholder="Cari catatan, kategori, nominal…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search && (
            <button type="button" className="icon-btn sm" onClick={() => setSearch('')} aria-label="Hapus pencarian">
              <IconX width={16} height={16} />
            </button>
          )}
        </div>

        <div className="filters">
          <select className="select" value={accountId} onChange={(e) => setAccountId(e.target.value)} aria-label="Rekening">
            <option value="">Semua rekening</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
          <select
            className="select"
            value={type}
            onChange={(e) => {
              setType(e.target.value)
              setCategory('')
            }}
            aria-label="Tipe"
          >
            <option value="">Semua tipe</option>
            {TYPE_ORDER.map((t) => (
              <option key={t} value={t}>
                {TYPE_META[t].label}
              </option>
            ))}
          </select>
          <select className="select" value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Kategori">
            <option value="">Semua kategori</option>
            {categoryOptions(type).map((c) => (
              <option key={c.code} value={c.code}>
                {c.code === c.label ? c.label : `${c.code} – ${c.label}`}
              </option>
            ))}
          </select>
          {hasFilter && (
            <button
              type="button"
              className="link-btn"
              onClick={() => {
                setAccountId('')
                setType('')
                setCategory('')
                setSearch('')
              }}
            >
              Reset
            </button>
          )}
        </div>

        <div className="grid-2">
          <div className="card stat compact">
            <span className="stat-label">Pemasukan</span>
            <Money className="stat-value pos" value={totals.income} />
          </div>
          <div className="card stat compact">
            <span className="stat-label">Pengeluaran</span>
            <Money className="stat-value neg" value={totals.expense} />
            {totals.fee > 0 && (
              <span className="stat-sub">
                + admin <Money value={totals.fee} />
              </span>
            )}
          </div>
        </div>

        {loading ? (
          <div className="skeleton-list">
            <div className="skeleton" />
            <div className="skeleton" />
            <div className="skeleton" />
            <div className="skeleton" />
          </div>
        ) : groups.length === 0 ? (
          <div className="empty">
            <div className="empty-emoji">🗂️</div>
            <p>Tidak ada transaksi untuk filter ini.</p>
          </div>
        ) : (
          groups.map((g) => {
            const dayNet = g.items.reduce(
              (s, t) => s + (t.type === 'income' ? Number(t.amount) : t.type === 'expense' ? -Number(t.amount) : 0),
              0,
            )
            return (
              <section key={g.key} className="day-group">
                <div className="day-head">
                  <span>{relativeDayLabel(g.date)}</span>
                  <Money className={dayNet < 0 ? 'neg' : dayNet > 0 ? 'pos' : 'muted'} value={dayNet} sign />
                </div>
                <div className="card tx-list">
                  {g.items.map((tx) => (
                    <TransactionItem key={tx.id} tx={tx} onClick={() => openEditor({ tx })} />
                  ))}
                </div>
              </section>
            )
          })
        )}
      </div>
    </>
  )
}
