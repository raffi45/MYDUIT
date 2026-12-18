const pad = (n) => String(n).padStart(2, '0')

export function startOfDay(d) {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  return x
}

export function addDays(d, n) {
  const x = new Date(d)
  x.setDate(x.getDate() + n)
  return x
}

/** startDay ISO: 1 = Senin … 7 = Minggu */
export function startOfWeek(d, startDay = 1) {
  const x = startOfDay(d)
  const iso = x.getDay() || 7
  return addDays(x, -((iso - startDay + 7) % 7))
}

export function startOfMonth(d) {
  const x = new Date(d)
  return new Date(x.getFullYear(), x.getMonth(), 1)
}

export function addMonths(d, n) {
  const x = new Date(d)
  return new Date(x.getFullYear(), x.getMonth() + n, 1)
}

export function dateKey(d) {
  const x = new Date(d)
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`
}

/** "2026-12-18" → Date lokal (tanpa geser zona waktu) */
export function parseDateOnly(s) {
  const [y, m, d] = String(s).split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** Nilai untuk <input type="datetime-local"> */
export function toInputValue(d) {
  const x = new Date(d)
  return `${dateKey(x)}T${pad(x.getHours())}:${pad(x.getMinutes())}`
}

/** Parse manual agar konsisten di Safari iOS (selalu waktu lokal). */
export function fromInputValue(s) {
  if (!s) return new Date()
  const [date, time = '00:00'] = s.split('T')
  const [y, m, d] = date.split('-').map(Number)
  const [h, mi] = time.split(':').map(Number)
  return new Date(y, m - 1, d, h || 0, mi || 0)
}

export const fmtDayLong = (d) =>
  new Date(d).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

export const fmtDayShort = (d) => new Date(d).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })

export const fmtTime = (d) => new Date(d).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })

export const fmtMonth = (d) => new Date(d).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })

export function fmtWeekRange(start) {
  const end = addDays(start, 6)
  return `${fmtDayShort(start)} – ${fmtDayShort(end)} ${end.getFullYear()}`
}

export function relativeDayLabel(d) {
  const key = dateKey(d)
  const today = new Date()
  if (key === dateKey(today)) return 'Hari ini'
  if (key === dateKey(addDays(today, -1))) return 'Kemarin'
  return fmtDayLong(d)
}

export function inRange(d, from, to) {
  const t = new Date(d).getTime()
  return t >= from.getTime() && t < to.getTime()
}
