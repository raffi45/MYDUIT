const nf = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 })

/** 40029000 → "Rp 40.029.000" ; -5000 → "-Rp 5.000" */
export function rupiah(value, { hidden = false, sign = false } = {}) {
  if (hidden) return 'Rp ••••••'
  const v = Math.round(Number(value) || 0)
  const prefix = v < 0 ? '-' : sign && v > 0 ? '+' : ''
  return `${prefix}Rp ${nf.format(Math.abs(v))}`
}

export function formatThousands(value) {
  const v = Number(value) || 0
  return v ? nf.format(v) : ''
}

/** Ambil angka saja dari input ("1.250.000" → 1250000), maks 15 digit. */
export function digitsOnly(text) {
  const d = String(text || '').replace(/\D/g, '').slice(0, 15)
  return d ? Number(d) : 0
}

export function percent(part, whole) {
  if (!whole) return 0
  return Math.round((part / whole) * 100)
}
