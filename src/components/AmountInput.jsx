import { digitsOnly, formatThousands } from '../lib/format'

/**
 * Input nominal Rupiah.
 * - type="text" + inputMode="numeric" → keypad angka iOS, tetap bisa diformat "1.250.000"
 *   (sengaja TANPA atribut pattern: titik ribuan akan ditolak validasi Safari)
 * - font-size ≥ 16px (lihat CSS .amount-field input) → Safari iOS tidak auto-zoom
 */
export default function AmountInput({ value, onChange, size = 'lg', id, placeholder = '0', ariaLabel }) {
  return (
    <label className={`amount-field amount-${size}`} htmlFor={id}>
      <span className="amount-prefix">Rp</span>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        enterKeyHint="done"
        aria-label={ariaLabel}
        placeholder={placeholder}
        value={formatThousands(value)}
        onChange={(e) => onChange(digitsOnly(e.target.value))}
      />
    </label>
  )
}
