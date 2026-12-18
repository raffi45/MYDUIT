import Money from './Money'
import { useFinance } from '../context/FinanceContext'
import { categoryMeta } from '../lib/constants'
import { fmtDayShort, fmtTime } from '../lib/dates'

export default function TransactionItem({ tx, showDate = false, onClick }) {
  const { accountMap } = useFinance()
  const meta = categoryMeta(tx.type, tx.category)
  const from = accountMap[tx.account_id]
  const to = accountMap[tx.to_account_id]

  const title = tx.type === 'transfer' ? meta.label : meta.code === meta.label ? meta.label : `${meta.code} · ${meta.label}`
  const route = tx.type === 'transfer' ? `${from?.code || '?'} → ${to?.code || '?'}` : from?.name || '-'
  const when = showDate ? `${fmtDayShort(tx.occurred_at)}, ${fmtTime(tx.occurred_at)}` : fmtTime(tx.occurred_at)
  const amount = Number(tx.amount)
  const signed = tx.type === 'expense' ? -amount : amount

  return (
    <button type="button" className="tx-item" onClick={onClick}>
      <span className="tx-icon" style={{ '--c': meta.color }}>
        {meta.emoji}
      </span>
      <span className="tx-main">
        <span className="tx-title">{title}</span>
        <span className="tx-sub">
          {route} · {when}
          {tx.note ? ` · ${tx.note}` : ''}
        </span>
      </span>
      <span className="tx-amount-wrap">
        <Money className={`tx-amount ${tx.type}`} value={signed} sign={tx.type === 'income'} />
        {Number(tx.admin_fee) > 0 && (
          <span className="tx-fee">
            admin <Money value={tx.admin_fee} />
          </span>
        )}
      </span>
    </button>
  )
}
