import { useEffect, useMemo, useState } from 'react'
import Header from '../components/Header'
import Money from '../components/Money'
import DonutChart from '../components/DonutChart'
import { IconChevronLeft, IconChevronRight } from '../components/Icons'
import { useFinance } from '../context/FinanceContext'
import { fetchTransactions } from '../lib/api'
import { addDays, addMonths, dateKey, fmtDayShort, fmtMonth, inRange, startOfMonth, startOfWeek } from '../lib/dates'
import { rupiah } from '../lib/format'
import { expenseByCategory, sumBy } from '../lib/stats'

export default function Stats() {
  const { accounts, settings, version, notify, hidden } = useFinance()
  const [anchor, setAnchor] = useState(() => startOfMonth(new Date()))
  const [txs, setTxs] = useState([])
  const [loading, setLoading] = useState(true)

  const monthStart = anchor
  const monthEnd = addMonths(anchor, 1)
  const fetchFrom = startOfWeek(monthStart)
  const fetchTo = addDays(startOfWeek(addDays(monthEnd, -1)), 7)

  useEffect(() => {
    let alive = true
    setLoading(true)
    fetchTransactions({ from: fetchFrom, to: fetchTo })
      .then((list) => alive && setTxs(list))
      .catch((e) => notify(e.message, 'error'))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anchor, version])

  const data = useMemo(() => {
    const month = txs.filter((t) => inRange(t.occurred_at, monthStart, monthEnd))
    const income = sumBy(month, (t) => t.type === 'income')
    const expense = sumBy(month, (t) => t.type === 'expense')
    const fees = month.reduce((s, t) => s + Number(t.admin_fee || 0), 0)

    const now = new Date()
    const isCurrent = inRange(now, monthStart, monthEnd)
    const daysInMonth = Math.round((monthEnd - monthStart) / 86400000)
    const daysElapsed = isCurrent ? now.getDate() : daysInMonth
    const avgPerDay = daysElapsed ? expense / daysElapsed : 0

    // pengeluaran per minggu (Senin–Minggu) yang beririsan dengan bulan ini
    const limit = Number(settings?.weekly_limit || 0)
    const weeks = []
    for (let ws = startOfWeek(monthStart); ws < monthEnd; ws = addDays(ws, 7)) {
      const we = addDays(ws, 7)
      const spent = sumBy(txs, (t) => t.type === 'expense' && inRange(t.occurred_at, ws, we))
      weeks.push({ start: ws, spent, pct: limit ? (spent / limit) * 100 : 0 })
    }

    // pengeluaran harian
    const daily = []
    for (let d = new Date(monthStart); d < monthEnd; d = addDays(d, 1)) {
      const k = dateKey(d)
      daily.push({ day: d.getDate(), value: sumBy(month, (t) => t.type === 'expense' && dateKey(t.occurred_at) === k) })
    }
    const dailyMax = Math.max(1, ...daily.map((d) => d.value))

    const perAccount = accounts.map((a) => ({
      ...a,
      spent: sumBy(month, (t) => t.type === 'expense' && t.account_id === a.id),
    }))
    const perAccountMax = Math.max(1, ...perAccount.map((a) => a.spent))

    return { income, expense, fees, net: income - expense - fees, avgPerDay, weeks, limit, daily, dailyMax, perAccount, perAccountMax, donut: expenseByCategory(month) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [txs, accounts, settings])

  const isThisMonth = dateKey(anchor) === dateKey(startOfMonth(new Date()))

  return (
    <>
      <Header title="Statistik" subtitle={fmtMonth(anchor)} />
      <div className="page">
        <div className="period-nav">
          <button type="button" className="icon-btn" onClick={() => setAnchor((a) => addMonths(a, -1))} aria-label="Bulan sebelumnya">
            <IconChevronLeft />
          </button>
          <strong>{fmtMonth(anchor)}</strong>
          <button
            type="button"
            className="icon-btn"
            disabled={isThisMonth}
            onClick={() => setAnchor((a) => addMonths(a, 1))}
            aria-label="Bulan berikutnya"
          >
            <IconChevronRight />
          </button>
        </div>

        <div className={`grid-2${loading ? ' is-loading' : ''}`}>
          <div className="card stat">
            <span className="stat-label">Pemasukan</span>
            <Money className="stat-value pos" value={data.income} />
          </div>
          <div className="card stat">
            <span className="stat-label">Pengeluaran</span>
            <Money className="stat-value neg" value={data.expense} />
            {data.fees > 0 && (
              <span className="stat-sub">
                + admin <Money value={data.fees} />
              </span>
            )}
          </div>
          <div className="card stat">
            <span className="stat-label">Selisih bersih</span>
            <Money className={`stat-value ${data.net < 0 ? 'neg' : 'pos'}`} value={data.net} sign />
          </div>
          <div className="card stat">
            <span className="stat-label">Rata-rata / hari</span>
            <Money className="stat-value" value={data.avgPerDay} />
          </div>
        </div>

        <section className="card">
          <div className="card-head">
            <h3>Pengeluaran per kategori</h3>
          </div>
          <DonutChart data={data.donut} centerLabel="Pengeluaran" />
        </section>

        <section className="card">
          <div className="card-head">
            <h3>Per minggu (Senin–Minggu)</h3>
            <span className="muted small">limit {hidden ? '••••' : rupiah(data.limit)}</span>
          </div>
          <div className="week-bars">
            {data.weeks.map((w) => {
              const level = w.pct > 100 ? 'danger' : w.pct > 80 ? 'warn' : 'ok'
              return (
                <div key={dateKey(w.start)} className="week-row">
                  <div className="week-row-top">
                    <span>
                      {fmtDayShort(w.start)} – {fmtDayShort(addDays(w.start, 6))}
                    </span>
                    <Money value={w.spent} />
                  </div>
                  <div className={`progress level-${level}`}>
                    <div className="progress-bar" style={{ width: `${Math.min(100, w.pct)}%` }} />
                  </div>
                </div>
              )
            })}
          </div>
          <p className="muted small">Bar dihitung terhadap limit mingguan (tanpa rollover).</p>
        </section>

        <section className="card">
          <div className="card-head">
            <h3>Pengeluaran harian</h3>
          </div>
          <div className="daily-chart" role="img" aria-label="Grafik pengeluaran harian">
            {data.daily.map((d) => (
              <div key={d.day} className="daily-col" title={`${d.day}: ${rupiah(d.value)}`}>
                <div className="daily-bar" style={{ height: `${(d.value / data.dailyMax) * 100}%` }} />
              </div>
            ))}
          </div>
          <div className="daily-axis">
            <span>1</span>
            <span>15</span>
            <span>{data.daily.length}</span>
          </div>
        </section>

        <section className="card">
          <div className="card-head">
            <h3>Pengeluaran per rekening</h3>
          </div>
          <div className="hbars">
            {data.perAccount.map((a) => (
              <div key={a.id} className="hbar">
                <div className="hbar-top">
                  <span>{a.name}</span>
                  <Money value={a.spent} />
                </div>
                <div className="hbar-track">
                  <div className="hbar-fill" style={{ width: `${(a.spent / data.perAccountMax) * 100}%`, background: a.color }} />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </>
  )
}
