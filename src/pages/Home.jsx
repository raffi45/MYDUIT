import { useEffect, useMemo, useState } from 'react'
import Header from '../components/Header'
import Money from '../components/Money'
import AccountCarousel from '../components/AccountCarousel'
import WeeklyBudgetCard from '../components/WeeklyBudgetCard'
import DonutChart from '../components/DonutChart'
import TransactionItem from '../components/TransactionItem'
import { IconArrowDown, IconArrowUp, IconEye, IconEyeOff, IconMoon, IconSun } from '../components/Icons'
import { useFinance } from '../context/FinanceContext'
import { useTheme } from '../context/ThemeContext'
import { fetchTransactions } from '../lib/api'
import { addDays, addMonths, fmtDayLong, fmtMonth, inRange, startOfMonth, startOfWeek } from '../lib/dates'
import { expenseByCategory, sumBy } from '../lib/stats'

export default function Home({ onNavigate }) {
  const { accounts, total, budget, version, hidden, toggleHidden, openEditor, notify } = useFinance()
  const { theme, toggle } = useTheme()
  const [txs, setTxs] = useState([])
  const [recent, setRecent] = useState([])
  const [loaded, setLoaded] = useState(false)

  const now = new Date()
  const monthStart = startOfMonth(now)
  const monthEnd = addMonths(now, 1)
  const weekStart = startOfWeek(now)
  const weekEnd = addDays(weekStart, 7)

  useEffect(() => {
    let alive = true
    const from = new Date(Math.min(monthStart.getTime(), weekStart.getTime()))
    const to = new Date(Math.max(monthEnd.getTime(), weekEnd.getTime()))
    Promise.all([fetchTransactions({ from, to }), fetchTransactions({ limit: 5 })])
      .then(([list, last]) => {
        if (!alive) return
        setTxs(list)
        setRecent(last)
        setLoaded(true)
      })
      .catch((e) => notify(e.message, 'error'))
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version])

  const summary = useMemo(() => {
    const inMonth = txs.filter((t) => inRange(t.occurred_at, monthStart, monthEnd))
    return {
      monthExpense: sumBy(inMonth, (t) => t.type === 'expense'),
      monthIncome: sumBy(inMonth, (t) => t.type === 'income'),
      weekExpense: sumBy(txs, (t) => t.type === 'expense' && inRange(t.occurred_at, weekStart, weekEnd)),
      donut: expenseByCategory(inMonth),
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [txs])

  return (
    <>
      <Header
        title="DompetKu"
        subtitle={fmtDayLong(now)}
        right={
          <button type="button" className="icon-btn" onClick={toggle} aria-label="Ganti tema">
            {theme === 'dark' ? <IconSun /> : <IconMoon />}
          </button>
        }
      />
      <div className="page">
        <section className="total-card">
          <div className="total-top">
            <span>Total saldo semua rekening</span>
            <button
              type="button"
              className="eye-btn"
              onClick={toggleHidden}
              aria-label={hidden ? 'Tampilkan nominal' : 'Sembunyikan nominal'}
            >
              {hidden ? <IconEyeOff width={20} height={20} /> : <IconEye width={20} height={20} />}
            </button>
          </div>
          <div className="total-value">
            <Money value={total} />
          </div>
          <div className="quick-actions">
            <button type="button" onClick={() => openEditor({ type: 'expense' })}>
              <IconArrowUp width={18} height={18} /> Keluar
            </button>
            <button type="button" onClick={() => openEditor({ type: 'income' })}>
              <IconArrowDown width={18} height={18} /> Masuk
            </button>
            <button type="button" onClick={() => openEditor({ preset: 'tarik' })}>
              🏧 Tarik
            </button>
            <button type="button" onClick={() => openEditor({ preset: 'topup' })}>
              📲 Top Up
            </button>
          </div>
        </section>

        <AccountCarousel accounts={accounts} onSelect={(a) => onNavigate('history', { accountId: a.id })} />

        <WeeklyBudgetCard budget={budget} />

        <div className="grid-2">
          <div className="card stat">
            <span className="stat-label">Pengeluaran bulan ini</span>
            <Money className="stat-value neg" value={summary.monthExpense} />
            <span className="stat-sub">{fmtMonth(now)}</span>
          </div>
          <div className="card stat">
            <span className="stat-label">Pengeluaran minggu ini</span>
            <Money className="stat-value neg" value={summary.weekExpense} />
            <span className="stat-sub">Senin–Minggu</span>
          </div>
          <div className="card stat stat-wide">
            <span className="stat-label">Pemasukan bulan ini</span>
            <Money className="stat-value pos" value={summary.monthIncome} />
          </div>
        </div>

        <section className="card">
          <div className="card-head">
            <h3>Pengeluaran per kategori</h3>
            <span className="muted small">{fmtMonth(now)}</span>
          </div>
          <DonutChart data={summary.donut} centerLabel="Bulan ini" />
        </section>

        <section className="card">
          <div className="card-head">
            <h3>Transaksi terakhir</h3>
            <button type="button" className="link-btn" onClick={() => onNavigate('history')}>
              Lihat semua
            </button>
          </div>
          {!loaded ? (
            <div className="skeleton-list">
              <div className="skeleton" />
              <div className="skeleton" />
              <div className="skeleton" />
            </div>
          ) : recent.length === 0 ? (
            <p className="empty-small">Belum ada transaksi. Ketuk tombol + untuk mencatat.</p>
          ) : (
            <div className="tx-list">
              {recent.map((tx) => (
                <TransactionItem key={tx.id} tx={tx} showDate onClick={() => openEditor({ tx })} />
              ))}
            </div>
          )}
        </section>
      </div>
    </>
  )
}
