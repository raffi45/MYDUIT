import { useFinance } from '../context/FinanceContext'
import { rupiah } from '../lib/format'

/** Menampilkan nominal Rupiah; otomatis disamarkan saat mode "mata tertutup". */
export default function Money({ value, sign = false, className, alwaysShow = false }) {
  const { hidden } = useFinance()
  return <span className={className}>{rupiah(value, { hidden: hidden && !alwaysShow, sign })}</span>
}
