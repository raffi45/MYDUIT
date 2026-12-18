import { TYPE_META, categoryMeta } from './constants'
import { dateKey } from './dates'

function toRows(txs, accountMap) {
  return txs.map((t) => {
    const d = new Date(t.occurred_at)
    return {
      Tanggal: dateKey(d),
      Waktu: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`,
      Tipe: TYPE_META[t.type]?.label || t.type,
      Kategori: t.category || '',
      'Keterangan Kategori': categoryMeta(t.type, t.category).label,
      Rekening: accountMap[t.account_id]?.name || '',
      'Rekening Tujuan': t.to_account_id ? accountMap[t.to_account_id]?.name || '' : '',
      Nominal: Number(t.amount),
      'Biaya Admin': Number(t.admin_fee || 0),
      Catatan: t.note || '',
    }
  })
}

function download(blob, filename) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}

export function exportCSV(txs, accountMap, filename = 'transaksi.csv') {
  const rows = toRows(txs, accountMap)
  const headers = rows.length
    ? Object.keys(rows[0])
    : ['Tanggal', 'Waktu', 'Tipe', 'Kategori', 'Rekening', 'Rekening Tujuan', 'Nominal', 'Biaya Admin', 'Catatan']
  const esc = (v) => {
    const s = String(v ?? '')
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const csv = [headers.join(','), ...rows.map((r) => headers.map((h) => esc(r[h])).join(','))].join('\r\n')
  // BOM agar Excel membaca UTF-8 dengan benar
  download(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }), filename)
}

export async function exportExcel(txs, accountMap, filename = 'transaksi.xlsx') {
  const XLSX = await import('xlsx') // lazy-load, tidak membebani halaman awal
  const rows = toRows(txs, accountMap)
  const ws = XLSX.utils.json_to_sheet(rows)
  ws['!cols'] = [{ wch: 11 }, { wch: 7 }, { wch: 12 }, { wch: 12 }, { wch: 20 }, { wch: 14 }, { wch: 14 }, { wch: 13 }, { wch: 11 }, { wch: 32 }]
  // format ribuan untuk kolom Nominal (H) & Biaya Admin (I)
  const range = XLSX.utils.decode_range(ws['!ref'] || 'A1')
  for (let r = 1; r <= range.e.r; r++) {
    for (const c of [7, 8]) {
      const cell = ws[XLSX.utils.encode_cell({ r, c })]
      if (cell) cell.z = '#,##0'
    }
  }
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Transaksi')
  XLSX.writeFile(wb, filename)
}
