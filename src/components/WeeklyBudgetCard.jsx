import Money from './Money'
import { addDays, fmtWeekRange, parseDateOnly, startOfWeek } from '../lib/dates'

export function budgetStatus(budget) {
  if (!budget) return { level: 'ok', pct: 0, label: '' }
  const pool = Number(budget.carry_over) + Number(budget.weekly_limit)
  const spent = Number(budget.spent_this_week)
  const available = Number(budget.available)
  const pct = pool > 0 ? Math.min(100, Math.round((spent / pool) * 100)) : spent > 0 ? 100 : 0
  if (available < 0) return { level: 'danger', pct: 100, label: 'Overbudget' }
  if (pool > 0 && spent / pool > 0.8) return { level: 'warn', pct, label: 'Hampir habis' }
  return { level: 'ok', pct, label: 'Aman' }
}

export default function WeeklyBudgetCard({ budget }) {
  if (!budget) return null
  const st = budgetStatus(budget)
  const start = budget.week_start ? parseDateOnly(budget.week_start) : startOfWeek(new Date())
  const daysLeft = Math.max(1, Math.ceil((addDays(start, 7) - new Date()) / 86400000))
  const perDay = Number(budget.available) > 0 ? Number(budget.available) / daysLeft : 0
  const carry = Number(budget.carry_over)

  return (
    <section className={`card budget-card level-${st.level}`}>
      <div className="budget-head">
        <div>
          <div className="eyebrow">Sisa limit minggu ini</div>
          <div className="budget-value">
            <Money value={budget.available} />
          </div>
        </div>
        <span className={`badge badge-${st.level}`}>{st.label}</span>
      </div>

      <div className="progress" role="progressbar" aria-valuenow={st.pct} aria-valuemin={0} aria-valuemax={100}>
        <div className="progress-bar" style={{ width: `${st.pct}%` }} />
      </div>
      <div className="budget-sub">
        <span>{fmtWeekRange(start)} (Senin–Minggu)</span>
        <span>{st.pct}% terpakai</span>
      </div>

      <dl className="budget-grid">
        <div>
          <dt>Limit minggu ini</dt>
          <dd>
            <Money value={budget.weekly_limit} />
          </dd>
        </div>
        <div>
          <dt>Sisa minggu lalu</dt>
          <dd className={carry < 0 ? 'neg' : carry > 0 ? 'pos' : ''}>
            <Money value={carry} sign />
          </dd>
        </div>
        <div>
          <dt>Terpakai minggu ini</dt>
          <dd>
            <Money value={budget.spent_this_week} />
          </dd>
        </div>
        <div>
          <dt>Aman per hari ({daysLeft} hr)</dt>
          <dd>
            <Money value={perDay} />
          </dd>
        </div>
      </dl>
    </section>
  )
}
